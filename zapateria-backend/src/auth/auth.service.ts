import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { Dispositivo } from '../entities/dispositivo.entity';
import { Usuario } from '../entities/usuario.entity';
import { LoginDto } from '../dto/auth.dto';
import { CorreoService } from '../correo/correo.service';
import { CodigosService } from './codigos.service';
import { CuentasService, SIN_ACCESO } from './cuentas.service';
import { hashClave, hashToken, nuevoToken, verificarClave } from './cripto';
import { Intentos } from './intentos';

const DIA = 24 * 60 * 60 * 1000;
export const VIGENCIA_MS = 90 * DIA;
export const DUENO_MS = 10 * 60 * 1000;
/** Un equipo validado se recuerda mientras se use al menos cada seis meses. */
export const CONFIANZA_MS = 180 * DIA;
const REFRESCO_MS = 5 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(Usuario) private usuarios: Repository<Usuario>,
    @InjectRepository(Dispositivo)
    private dispositivos: Repository<Dispositivo>,
    private readonly intentos: Intentos,
    private readonly codigos: CodigosService,
    private readonly correo: CorreoService,
    private readonly cuentas: CuentasService,
  ) {}

  /** Dispositivo del token, o null si no existe, se revocó o venció. Renueva la vigencia. */
  async sesionDe(token: string): Promise<Dispositivo | null> {
    const d = await this.dispositivos.findOne({
      where: { tokenHash: hashToken(token), activo: true },
    });
    const ahora = new Date();
    if (!d || d.expira <= ahora) return null;
    if (d.cuentaId) {
      const cuenta = await this.cuentas.porId(d.cuentaId);
      if (!cuenta?.activa) return null;
      d.debeCambiar = cuenta.debeCambiar;
    }
    if (ahora.getTime() - d.ultimoUso.getTime() > REFRESCO_MS) {
      d.ultimoUso = ahora;
      d.expira = new Date(ahora.getTime() + VIGENCIA_MS);
      await this.dispositivos.update(d.id, {
        ultimoUso: d.ultimoUso,
        expira: d.expira,
      });
    }
    return d;
  }

  async login(dto: LoginDto, ip: string) {
    // Por dirección, más un tope global para quien cambie de dirección.
    this.intentos.revisar(`login:${ip}`);
    this.intentos.revisar('login:*', 50);
    const usuario = await this.usuario();
    // Si el nombre tiene cuenta, entra con la suya; si no, con la compartida (si sigue permitida).
    const cuenta = await this.cuentas.porNombre(dto.nombre);
    const hash = cuenta
      ? cuenta.activa && cuenta.contrasenaHash
      : usuario.permiteCompartida && usuario.claveHash;
    if (!hash || !(await verificarClave(dto.contrasena, hash))) {
      this.anotarFallo(`login:${ip}`, `inicio de sesión (${dto.nombre})`);
      this.intentos.fallo('login:*');
      // Mismo mensaje exista o no la cuenta.
      throw new UnauthorizedException('Nombre o contraseña incorrectos');
    }
    this.intentos.exito(`login:${ip}`);
    // En el historial se ve quién y desde qué equipo.
    const nombre = `${cuenta?.nombre ?? dto.nombre} · ${dto.dispositivo}`;
    const plataforma = dto.plataforma ?? 'desconocida';
    const cuentaId = cuenta?.id ?? null;
    const conocido = dto.confianza
      ? await this.equipoDeConfianza(dto.confianza)
      : null;
    // La confianza vale para quien la obtuvo, no para cualquiera que use el equipo.
    if (conocido && (conocido.cuentaId ?? null) === cuentaId) {
      const r = await this.reabrir(conocido, nombre, plataforma);
      return { ...r, debeCambiar: cuenta?.debeCambiar ?? false };
    }
    // Equipo nuevo: con correo configurado pide código, al correo de la cuenta.
    if (this.codigos.activo()) {
      return this.codigos.enviar(
        nombre,
        plataforma,
        ip,
        'acceso',
        cuenta ? { cuentaId: cuenta.id, correo: cuenta.correo } : undefined,
      );
    }
    const r = await this.abrirSesion(nombre, plataforma, false, cuentaId);
    return { ...r, debeCambiar: cuenta?.debeCambiar ?? false };
  }

  private async equipoDeConfianza(confianza: string) {
    const d = await this.dispositivos.findOne({
      where: { confianzaHash: hashToken(confianza) },
    });
    return d?.confianzaExpira && d.confianzaExpira > new Date() ? d : null;
  }

  /** Mismo equipo ya validado: sesión nueva, sin código ni aviso. */
  private async reabrir(d: Dispositivo, nombre: string, plataforma: string) {
    const token = nuevoToken();
    const ahora = new Date();
    Object.assign(d, {
      nombre,
      plataforma,
      tokenHash: hashToken(token),
      activo: true,
      duenoHasta: null,
      ultimoUso: ahora,
      expira: new Date(ahora.getTime() + VIGENCIA_MS),
      confianzaExpira: new Date(ahora.getTime() + CONFIANZA_MS),
    });
    await this.dispositivos.save(d);
    return { token, dispositivo: this.vista(d) };
  }

  async verificarCodigo(desafio: string, codigo: string) {
    const d = await this.codigos.verificar(desafio, codigo);
    const cuenta = d.cuentaId ? await this.cuentas.porId(d.cuentaId) : null;
    if (d.cuentaId && !cuenta?.activa) {
      throw new ForbiddenException('La cuenta está desactivada');
    }
    const r = await this.abrirSesion(d.nombre, d.plataforma, true, d.cuentaId);
    return { ...r, debeCambiar: cuenta?.debeCambiar ?? false };
  }

  /** Envía un código para cambiar una clave: la propia (a su correo) o las de la tienda. */
  async recuperar(
    cual: 'contrasena' | 'dueno' | 'cuenta',
    ip: string,
    nombre?: string,
  ) {
    await this.usuario();
    if (!this.codigos.activo()) {
      throw new ServiceUnavailableException(
        'El correo no está configurado en el servidor',
      );
    }
    if (cual !== 'cuenta')
      return this.codigos.enviar(cual, '', ip, 'recuperar');
    const cuenta = await this.cuentas.porNombre(nombre ?? '');
    if (!cuenta?.activa) {
      throw new NotFoundException('No hay una cuenta activa con ese nombre');
    }
    return this.codigos.enviar(cual, '', ip, 'recuperar', {
      cuentaId: cuenta.id,
      correo: cuenta.correo,
    });
  }

  async restablecer(desafio: string, codigo: string, claveNueva: string) {
    const { nombre: cual, cuentaId } = await this.codigos.verificar(
      desafio,
      codigo,
      'recuperar',
    );
    if (cuentaId) {
      await this.cuentas.fijarContrasena(cuentaId, claveNueva);
      await this.dispositivos.update({ cuentaId }, SIN_ACCESO);
      return { ok: true };
    }
    const u = await this.usuario();
    const otra = cual === 'dueno' ? u.claveHash : u.claveDuenoHash;
    if (await verificarClave(claveNueva, otra)) {
      throw new ForbiddenException(
        'La contraseña y la clave del dueño deben ser distintas. Pide un código nuevo.',
      );
    }
    const hash = await hashClave(claveNueva);
    await this.usuarios.update(
      u.id,
      // Recuperar la compartida también la vuelve a permitir: así nadie queda fuera.
      cual === 'dueno'
        ? { claveDuenoHash: hash }
        : { claveHash: hash, permiteCompartida: true },
    );
    if (cual === 'dueno') {
      // La clave del dueño no abre sesiones: basta cerrar su área.
      await this.dispositivos.update({ activo: true }, { duenoHasta: null });
    } else {
      // Quien tuviera la contraseña vieja pierde sesiones y equipos recordados.
      await this.dispositivos.update({ cuentaId: IsNull() }, SIN_ACCESO);
    }
    void this.correo.aviso(
      cual === 'dueno'
        ? 'Se cambió la clave del dueño'
        : 'Se cambió la contraseña de la tienda',
      cual === 'dueno'
        ? 'El área del dueño se cerró en todos los dispositivos.'
        : 'Todos los dispositivos deben volver a iniciar sesión y pedirán código.',
    );
    return { ok: true };
  }

  private anotarFallo(llave: string, donde: string) {
    if (this.intentos.fallo(llave) === 5) {
      void this.correo.aviso(
        'Acceso bloqueado por intentos fallidos',
        `5 claves equivocadas en: ${donde}. Se bloqueó 15 minutos.`,
      );
    }
  }

  async abrirSesion(
    nombre: string,
    plataforma: string,
    confiar = false,
    cuentaId: string | null = null,
  ) {
    const token = nuevoToken();
    const ahora = new Date();
    const confianza = confiar ? nuevoToken() : undefined;
    const d = await this.dispositivos.save(
      this.dispositivos.create({
        nombre,
        plataforma,
        cuentaId,
        tokenHash: hashToken(token),
        ultimoUso: ahora,
        expira: new Date(ahora.getTime() + VIGENCIA_MS),
        duenoHasta: null,
        confianzaHash: confianza ? hashToken(confianza) : null,
        confianzaExpira: confianza
          ? new Date(ahora.getTime() + CONFIANZA_MS)
          : null,
      }),
    );
    void this.correo.aviso(
      'Dispositivo nuevo en la tienda',
      `Entró "${nombre}" (${plataforma}). Si no lo reconoces, quítalo en Seguridad → Área del dueño.`,
    );
    return { token, confianza, dispositivo: this.vista(d) };
  }

  /** Vuelve a pedir la contraseña antes de algo delicado (equipos sin huella). */
  async confirmar(contrasena: string, d: Dispositivo) {
    await this.exigirPropia(contrasena, d);
    return { ok: true };
  }

  async cambiarClave(actual: string, nueva: string, d: Dispositivo) {
    if (!d.cuentaId) {
      throw new ForbiddenException(
        'La contraseña de la tienda se cambia con "¿Olvidaste una clave?"',
      );
    }
    await this.exigirPropia(actual, d);
    if (actual === nueva) {
      throw new ForbiddenException('La contraseña nueva debe ser distinta');
    }
    await this.cuentas.fijarContrasena(d.cuentaId, nueva);
    // Los demás equipos de la cuenta tienen que entrar con la nueva.
    await this.dispositivos.update(
      { cuentaId: d.cuentaId, id: Not(d.id) },
      SIN_ACCESO,
    );
    return { ok: true };
  }

  /** Contraseña de quien tiene la sesión: la de su cuenta o la compartida. */
  private async exigirPropia(contrasena: string, d: Dispositivo) {
    const cuenta = d.cuentaId ? await this.cuentas.porId(d.cuentaId) : null;
    await this.exigir(
      contrasena,
      (u) => (d.cuentaId ? (cuenta?.contrasenaHash ?? '') : u.claveHash),
      `confirmar:${d.id}`,
    );
  }

  async abrirDueno(claveDueno: string, d: Dispositivo) {
    await this.exigir(claveDueno, (u) => u.claveDuenoHash, `dueno:${d.id}`);
    const hasta = new Date(Date.now() + DUENO_MS);
    await this.dispositivos.update(d.id, { duenoHasta: hasta });
    void this.correo.aviso(
      'Se abrió el área del dueño',
      `Desde el dispositivo "${d.nombre}".`,
    );
    return { hasta };
  }

  async cerrar(d: Dispositivo) {
    await this.dispositivos.update(d.id, { activo: false, duenoHasta: null });
    return { ok: true };
  }

  /** Sesiones abiertas y equipos que aún entrarían sin código. */
  async listar() {
    const lista = await this.dispositivos.find({
      where: [{ activo: true }, { confianzaHash: Not(IsNull()) }],
      order: { ultimoUso: 'DESC' },
    });
    return lista.map((d) => this.vista(d));
  }

  async revocar(id: string) {
    const d = await this.dispositivos.findOne({ where: { id } });
    if (!d) throw new NotFoundException('Dispositivo no encontrado');
    await this.dispositivos.update(id, {
      activo: false,
      duenoHasta: null,
      confianzaHash: null,
      confianzaExpira: null,
    });
    return { ok: true, nombre: d.nombre };
  }

  vista(d: Dispositivo) {
    return {
      id: d.id,
      nombre: d.nombre,
      plataforma: d.plataforma,
      activo: d.activo,
      personal: !!d.cuentaId,
      debeCambiar: d.debeCambiar ?? false,
      ultimoUso: d.ultimoUso,
      expira: d.expira,
    };
  }

  /** 403 (y no 401) para no cerrar la sesión por teclear mal. */
  private async exigir(
    clave: string,
    campo: (u: Usuario) => string,
    llave: string,
  ) {
    this.intentos.revisar(llave);
    if (!(await verificarClave(clave, campo(await this.usuario())))) {
      this.anotarFallo(
        llave,
        llave.startsWith('dueno') ? 'área del dueño' : 'confirmación',
      );
      throw new ForbiddenException('Clave incorrecta');
    }
    this.intentos.exito(llave);
  }

  private async usuario(): Promise<Usuario> {
    const [u] = await this.usuarios.find({ take: 1 });
    if (!u) {
      throw new ServiceUnavailableException(
        'Todavía no se ha creado el usuario de la tienda (auth/crear-usuario)',
      );
    }
    return u;
  }
}
