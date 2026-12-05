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
  ) {}

  /** Dispositivo del token, o null si no existe, se revocó o venció. Renueva la vigencia. */
  async sesionDe(token: string): Promise<Dispositivo | null> {
    const d = await this.dispositivos.findOne({
      where: { tokenHash: hashToken(token), activo: true },
    });
    const ahora = new Date();
    if (!d || d.expira <= ahora) return null;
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
    const claveBien = await verificarClave(dto.contrasena, usuario.claveHash);
    if (!claveBien) {
      this.anotarFallo(`login:${ip}`, 'inicio de sesión');
      this.intentos.fallo('login:*');
      throw new UnauthorizedException('Contraseña incorrecta');
    }
    this.intentos.exito(`login:${ip}`);
    // En el historial se ve quién y desde qué equipo.
    const nombre = `${dto.nombre} · ${dto.dispositivo}`;
    const plataforma = dto.plataforma ?? 'desconocida';
    const conocido = dto.confianza
      ? await this.equipoDeConfianza(dto.confianza)
      : null;
    if (conocido) return this.reabrir(conocido, nombre, plataforma);
    // Equipo nuevo: con correo configurado pide código.
    if (this.codigos.activo())
      return this.codigos.enviar(nombre, plataforma, ip);
    return this.abrirSesion(nombre, plataforma);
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
    return this.abrirSesion(d.nombre, d.plataforma, true);
  }

  /** Envía un código al correo del dueño para cambiar una de las dos claves. */
  async recuperar(cual: 'contrasena' | 'dueno', ip: string) {
    await this.usuario();
    if (!this.codigos.activo()) {
      throw new ServiceUnavailableException(
        'El correo no está configurado en el servidor',
      );
    }
    return this.codigos.enviar(cual, '', ip, 'recuperar');
  }

  async restablecer(desafio: string, codigo: string, claveNueva: string) {
    const { nombre: cual } = await this.codigos.verificar(
      desafio,
      codigo,
      'recuperar',
    );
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
      cual === 'dueno' ? { claveDuenoHash: hash } : { claveHash: hash },
    );
    if (cual === 'dueno') {
      // La clave del dueño no abre sesiones: basta cerrar su área.
      await this.dispositivos.update({ activo: true }, { duenoHasta: null });
    } else {
      // Quien tuviera la contraseña vieja pierde sesiones y equipos recordados.
      await this.dispositivos.update(
        { id: Not(IsNull()) },
        {
          activo: false,
          duenoHasta: null,
          confianzaHash: null,
          confianzaExpira: null,
        },
      );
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

  async abrirSesion(nombre: string, plataforma: string, confiar = false) {
    const token = nuevoToken();
    const ahora = new Date();
    const confianza = confiar ? nuevoToken() : undefined;
    const d = await this.dispositivos.save(
      this.dispositivos.create({
        nombre,
        plataforma,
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
    await this.exigir(contrasena, (u) => u.claveHash, `confirmar:${d.id}`);
    return { ok: true };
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
