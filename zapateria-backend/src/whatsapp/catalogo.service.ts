import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { Color } from '../entities/color.entity';
import { Inventario } from '../entities/inventario.entity';
import { Zapato } from '../entities/zapato.entity';
import { FilaCatalogo } from './catalogo';

const VIGENCIA_MS = 60000;

/** Existencias del inventario para buscar opciones. Se guardan un minuto para no repetir la consulta. */
@Injectable()
export class CatalogoService {
  private cache: { filas: FilaCatalogo[]; hasta: number } | null = null;

  constructor(
    @InjectRepository(Zapato) private readonly zapatos: Repository<Zapato>,
    @InjectRepository(Inventario)
    private readonly inventario: Repository<Inventario>,
    @InjectRepository(Color) private readonly coloresRepo: Repository<Color>,
  ) {}

  private nombresDeColores: { nombres: string[]; hasta: number } | null = null;

  /** Olvida lo guardado para que el próximo uso lea los datos nuevos. */
  limpiar() {
    this.cache = null;
  }

  async filas(): Promise<FilaCatalogo[]> {
    if (this.cache && this.cache.hasta > Date.now()) return this.cache.filas;
    const existencias = await this.inventario.find({
      where: { cantidad: MoreThan(0) },
      relations: ['color'],
    });
    const ids = [...new Set(existencias.map((e) => e.zapatoId))];
    const zapatos = ids.length
      ? await this.zapatos
          .createQueryBuilder('z')
          .leftJoinAndSelect('z.categoria', 'c')
          .leftJoinAndSelect('z.precioRangos', 'r')
          .where('z.id IN (:...ids)', { ids })
          .getMany()
      : [];
    const porId = new Map(zapatos.map((z) => [z.id, z]));
    const filas: FilaCatalogo[] = [];
    for (const e of existencias) {
      const z = porId.get(e.zapatoId);
      if (!z) continue;
      filas.push({
        zapatoId: z.id,
        nombre: z.nombre,
        modelo: z.modelo,
        categoria: z.categoria?.nombre ?? null,
        foto: z.foto || z.fotos?.[0] || null,
        precioBase: Number(z.precioPublico),
        rangos: (z.precioRangos ?? []).map((r) => ({
          medidaInicio: Number(r.medidaInicio),
          medidaFin: Number(r.medidaFin),
          precioPublico: Number(r.precioPublico),
        })),
        color: e.color?.nombre ?? null,
        talla: Number(e.talla),
        cantidad: e.cantidad,
        caracteristicas: z.caracteristicas ?? [],
      });
    }
    this.cache = { filas, hasta: Date.now() + VIGENCIA_MS };
    return filas;
  }

  /**
   * Todos los colores del catálogo (no solo los que hoy tienen existencia): así, si el cliente
   * pide uno que se acabó, se le dice «no tengo en ese color» en vez de ignorarlo.
   */
  async colores(): Promise<string[]> {
    if (this.nombresDeColores && this.nombresDeColores.hasta > Date.now()) {
      return this.nombresDeColores.nombres;
    }
    const nombres = (
      await this.coloresRepo.find({ select: { nombre: true } })
    ).map((c) => c.nombre);
    this.nombresDeColores = { nombres, hasta: Date.now() + 5 * 60000 };
    return nombres;
  }

  /** Dirección pública de la foto de un calzado (Twilio la descarga desde ahí). */
  urlFoto(ruta: string): string {
    if (/^https?:\/\//.test(ruta)) return ruta;
    const base = (process.env.PUBLIC_URL ?? '').replace(/\/+$/, '');
    return `${base}/${ruta.replace(/^\/+/, '')}`;
  }
}
