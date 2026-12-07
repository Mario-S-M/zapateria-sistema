import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Zapato } from '../entities/zapato.entity';
import {
  Clasificador,
  ClasificadorConRespaldo,
  ClasificadorOpenAi,
  ClasificadorOpenRouter,
  MIN_CARACTERISTICAS,
  SinCreditos,
} from './caracteristicas';

export interface ResultadoClasificacion {
  hechos: number;
  fallidos: number;
  pendientes: number;
  motivo: 'completo' | 'sin_creditos' | 'sin_configurar';
}

/** Pone a cada calzado sus características (formal, trabajo, descanso, baño…) con IA. */
@Injectable()
export class CaracteristicasService {
  private readonly logger = new Logger(CaracteristicasService.name);
  /** Se puede cambiar en pruebas. */
  clasificador: Clasificador | null =
    process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY
      ? new ClasificadorConRespaldo(
          process.env.OPENROUTER_API_KEY
            ? new ClasificadorOpenRouter(process.env.OPENROUTER_API_KEY)
            : null,
          process.env.OPENAI_API_KEY
            ? new ClasificadorOpenAi(
                process.env.OPENAI_API_KEY,
                process.env.OPENAI_MODEL || undefined,
              )
            : null,
        )
      : null;
  private corriendo = false;

  constructor(
    @InjectRepository(Zapato) private readonly zapatos: Repository<Zapato>,
  ) {}

  private async imagen(ruta: string | null | undefined) {
    if (!ruta || /^https?:/.test(ruta)) return null;
    try {
      const bytes = await readFile(
        join(__dirname, '..', '..', ruta.replace(/^\/+/, '')),
      );
      if (!bytes.length || bytes.length > 5 * 1024 * 1024) return null;
      const mime = /\.png$/i.test(ruta)
        ? 'image/png'
        : /\.webp$/i.test(ruta)
          ? 'image/webp'
          : 'image/jpeg';
      return { bytes, mime };
    } catch {
      return null;
    }
  }

  private async una(z: Zapato): Promise<boolean> {
    const marcadas = await this.clasificador!.clasificar({
      nombre: z.nombre,
      modelo: z.modelo,
      categoria: z.categoria?.nombre ?? null,
      imagen: await this.imagen(z.foto || z.fotos?.[0]),
    });
    if (marcadas.length < MIN_CARACTERISTICAS) return false;
    await this.zapatos.update(z.id, { caracteristicas: marcadas });
    return true;
  }

  /** Al dar de alta un calzado: si hay créditos, se clasifica solo; si no, queda para después. */
  async alDarDeAlta(zapatoId: string): Promise<void> {
    if (!this.clasificador) return;
    try {
      if (!(await this.clasificador.hayCreditos())) return;
      const z = await this.zapatos.findOne({
        where: { id: zapatoId },
        relations: ['categoria'],
      });
      if (z) await this.una(z);
    } catch (e) {
      this.logger.warn(
        `Sin clasificar el calzado nuevo: ${(e as Error).message}`,
      );
    }
  }

  /** Clasifica los que aún no tienen (o todos, si se pide). Uno a la vez; se detiene si se acaban los créditos. */
  async clasificar(todos = false): Promise<ResultadoClasificacion> {
    if (!this.clasificador) {
      return {
        hechos: 0,
        fallidos: 0,
        pendientes: 0,
        motivo: 'sin_configurar',
      };
    }
    if (this.corriendo) throw new Error('Ya hay una clasificación en curso');
    this.corriendo = true;
    let hechos = 0;
    let fallidos = 0;
    let motivo: ResultadoClasificacion['motivo'] = 'completo';
    try {
      const lista = await this.zapatos.find({
        where: todos ? {} : { caracteristicas: IsNull() },
        relations: ['categoria'],
      });
      if (!(await this.clasificador.hayCreditos())) {
        return {
          hechos,
          fallidos,
          pendientes: lista.length,
          motivo: 'sin_creditos',
        };
      }
      let i = 0;
      for (; i < lista.length; i++) {
        try {
          if (await this.una(lista[i])) hechos++;
          else fallidos++;
        } catch (e) {
          if (e instanceof SinCreditos) {
            motivo = 'sin_creditos';
            break;
          }
          fallidos++;
          this.logger.warn(
            `Sin clasificar ${lista[i].id}: ${(e as Error).message}`,
          );
        }
      }
      return {
        hechos,
        fallidos,
        pendientes: lista.length - hechos - fallidos,
        motivo,
      };
    } finally {
      this.corriendo = false;
    }
  }
}
