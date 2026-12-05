import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { ActualizarCuentaDto, CrearCuentaDto } from '../dto/cuenta.dto';
import { Cuenta } from '../entities/cuenta.entity';
import { Dispositivo } from '../entities/dispositivo.entity';
import { Usuario } from '../entities/usuario.entity';
import { hashClave } from './cripto';

export const claveDeNombre = (nombre: string) =>
  nombre
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');

/** Cerrar sesión y olvidar equipos: tras desactivar o cambiar una contraseña. */
export const SIN_ACCESO = {
  activo: false,
  duenoHasta: null,
  confianzaHash: null,
  confianzaExpira: null,
};

@Injectable()
export class CuentasService {
  constructor(
    @InjectRepository(Cuenta) private cuentas: Repository<Cuenta>,
    @InjectRepository(Dispositivo)
    private dispositivos: Repository<Dispositivo>,
    @InjectRepository(Usuario) private usuarios: Repository<Usuario>,
  ) {}

  porNombre(nombre: string) {
    return this.cuentas.findOne({ where: { clave: claveDeNombre(nombre) } });
  }

  porId(id: string) {
    return this.cuentas.findOne({ where: { id } });
  }

  async listar() {
    const [lista, [tienda]] = await Promise.all([
      this.cuentas.find({ order: { nombre: 'ASC' } }),
      this.usuarios.find({ take: 1 }),
    ]);
    return {
      permiteCompartida: tienda?.permiteCompartida ?? true,
      cuentas: lista.map((c) => this.vista(c)),
    };
  }

  async crear(dto: CrearCuentaDto) {
    if (await this.porNombre(dto.nombre)) {
      throw new ConflictException(`Ya existe una cuenta "${dto.nombre}"`);
    }
    const c = await this.cuentas.save(
      this.cuentas.create({
        nombre: dto.nombre,
        clave: claveDeNombre(dto.nombre),
        correo: dto.correo.trim().toLowerCase(),
        contrasenaHash: await hashClave(dto.contrasena),
        debeCambiar: dto.debeCambiar ?? false,
        activa: true,
      }),
    );
    return this.vista(c);
  }

  async actualizar(id: string, dto: ActualizarCuentaDto) {
    const c = await this.porId(id);
    if (!c) throw new NotFoundException('Cuenta no encontrada');
    if (dto.correo !== undefined) c.correo = dto.correo.trim().toLowerCase();
    if (dto.activa !== undefined) c.activa = dto.activa;
    if (dto.contrasena !== undefined) {
      c.contrasenaHash = await hashClave(dto.contrasena);
      c.debeCambiar = dto.debeCambiar ?? false;
    }
    await this.cuentas.save(c);
    if (dto.contrasena !== undefined || dto.activa === false) {
      await this.dispositivos.update({ cuentaId: id }, SIN_ACCESO);
    }
    return this.vista(c);
  }

  async fijarContrasena(id: string, contrasena: string) {
    await this.cuentas.update(id, {
      contrasenaHash: await hashClave(contrasena),
      debeCambiar: false,
    });
  }

  /** Apaga la contraseña compartida: desde ahí cada quien entra con la suya. */
  async compartida(permitir: boolean) {
    if (!permitir && !(await this.cuentas.count({ where: { activa: true } }))) {
      throw new BadRequestException('Primero crea al menos una cuenta activa');
    }
    await this.usuarios.update(
      { id: Not(IsNull()) },
      { permiteCompartida: permitir },
    );
    if (!permitir) {
      await this.dispositivos.update(
        { cuentaId: IsNull(), plataforma: Not('conector') },
        { confianzaHash: null, confianzaExpira: null },
      );
    }
    return { permiteCompartida: permitir };
  }

  vista(c: Cuenta) {
    return {
      id: c.id,
      nombre: c.nombre,
      correo: c.correo,
      activa: c.activa,
      debeCambiar: c.debeCambiar,
    };
  }
}
