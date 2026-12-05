import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Grupo } from '../entities/grupo.entity';
import { Publicacion } from '../entities/publicacion.entity';
import { CrearGrupoDto } from '../dto/grupo.dto';

/**
 * Meta no permite publicar en grupos desde una aplicación: aquí solo se guarda la lista
 * y se lleva el control de lo que una persona compartió.
 */
@Injectable()
export class GruposService {
  constructor(
    @InjectRepository(Grupo) private grupos: Repository<Grupo>,
    @InjectRepository(Publicacion)
    private publicaciones: Repository<Publicacion>,
  ) {}

  /** Cada grupo con la última vez que se compartió algo en él. */
  async listar() {
    const [grupos, publicaciones] = await Promise.all([
      this.grupos.find({ order: { createdAt: 'ASC' } }),
      this.publicaciones.find(),
    ]);
    return grupos.map((g) => {
      const fechas = publicaciones
        .map((p) => p.grupos?.[g.id])
        .filter((f): f is string => !!f)
        .sort();
      return { ...g, ultimaVez: fechas[fechas.length - 1] ?? null };
    });
  }

  async crear(dto: CrearGrupoDto) {
    const url = dto.url.replace(/\/+$/, '');
    if (await this.grupos.findOne({ where: { url } })) {
      throw new ConflictException('Ese grupo ya está en la lista');
    }
    return this.grupos.save(
      this.grupos.create({
        nombre: dto.nombre.trim(),
        url,
        nota: dto.nota?.trim() || null,
      }),
    );
  }

  async eliminar(id: string) {
    const grupo = await this.grupos.findOne({ where: { id } });
    if (!grupo) throw new NotFoundException('Grupo no encontrado');
    await this.grupos.remove(grupo);
  }

  async marcar(publicacionId: string, grupoId: string, compartido: boolean) {
    const p = await this.publicaciones.findOne({
      where: { id: publicacionId },
    });
    if (!p) throw new NotFoundException('Publicación no encontrada');
    if (compartido) {
      if (!p.redes?.facebook) {
        throw new BadRequestException('Primero publícalo en Facebook');
      }
      if (!(await this.grupos.findOne({ where: { id: grupoId } }))) {
        throw new NotFoundException('Grupo no encontrado');
      }
    }
    const grupos = { ...p.grupos };
    if (compartido) grupos[grupoId] = new Date().toISOString();
    else delete grupos[grupoId];
    await this.publicaciones.update(publicacionId, { grupos });
    return { grupos };
  }
}
