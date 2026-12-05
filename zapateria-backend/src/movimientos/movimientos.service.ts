import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityTarget,
  In,
  ObjectLiteral,
  Repository,
} from 'typeorm';
import { Movimiento } from '../entities/movimiento.entity';
import { Zapato } from '../entities/zapato.entity';
import { Venta } from '../entities/venta.entity';
import { Apartado } from '../entities/apartado.entity';
import { Categoria } from '../entities/categoria.entity';
import { Color } from '../entities/color.entity';
import { Marca } from '../entities/marca.entity';
import { Inversionista } from '../entities/inversionista.entity';
import { Publicacion } from '../entities/publicacion.entity';
import { Grupo } from '../entities/grupo.entity';
import { Inventario } from '../entities/inventario.entity';
import { Dispositivo } from '../entities/dispositivo.entity';
import { Cuenta } from '../entities/cuenta.entity';
import { ConsultaMovimientosDto } from '../dto/movimiento.dto';

/** Qué entidad hay detrás de cada recurso, para fotografiarla antes del cambio. */
const ENTIDADES: Record<
  string,
  { entidad: EntityTarget<ObjectLiteral>; relaciones?: string[] }
> = {
  zapato: {
    entidad: Zapato,
    relaciones: ['colores', 'colores.color', 'precioRangos'],
  },
  venta: { entidad: Venta, relaciones: ['items'] },
  apartado: { entidad: Apartado, relaciones: ['items', 'abonos'] },
  categoría: { entidad: Categoria },
  color: { entidad: Color },
  marca: { entidad: Marca },
  inversionista: { entidad: Inversionista },
  publicación: { entidad: Publicacion },
  grupo: { entidad: Grupo },
  dispositivo: { entidad: Dispositivo },
  cuenta: { entidad: Cuenta },
};

@Injectable()
export class MovimientosService {
  private readonly logger = new Logger(MovimientosService.name);

  constructor(
    @InjectRepository(Movimiento) private repo: Repository<Movimiento>,
    @InjectDataSource() private datos: DataSource,
  ) {}

  /** Estado previo de lo que la petición va a tocar. Nunca interrumpe la operación. */
  async fotoPrevia(
    recurso: string,
    recursoId: string | null,
    cuerpo: unknown,
    ruta: string,
  ): Promise<unknown> {
    try {
      if (recurso === 'inventario') return await this.fotoInventario(cuerpo);
      const e = ENTIDADES[recurso];
      if (!e || !recursoId) return null;
      const repo = this.datos.getRepository(e.entidad);
      const foto = await repo.findOne({
        where: { id: recursoId },
        relations: e.relaciones,
        withDeleted: true,
      });
      const duplicado = /\/merge\/([0-9a-f-]{36})/i.exec(ruta)?.[1];
      if (!duplicado) return foto;
      return {
        original: foto,
        duplicado: await repo.findOne({
          where: { id: duplicado },
          relations: e.relaciones,
        }),
        inventarioDuplicado: await this.datos
          .getRepository(Inventario)
          .find({ where: { zapatoId: duplicado } }),
      };
    } catch (err) {
      this.logger.warn(
        `Sin foto previa de ${recurso}: ${(err as Error).message}`,
      );
      return null;
    }
  }

  private async fotoInventario(cuerpo: unknown) {
    const c = (cuerpo ?? {}) as {
      zapatoId?: string;
      items?: { zapatoId?: string }[];
    };
    const ids = [
      ...new Set([c.zapatoId, ...(c.items ?? []).map((i) => i.zapatoId)]),
    ].filter((x): x is string => !!x);
    if (!ids.length) return null;
    const filas = await this.datos
      .getRepository(Inventario)
      .find({ where: { zapatoId: In(ids) } });
    return filas.map((f) => ({
      zapatoId: f.zapatoId,
      colorId: f.colorId,
      talla: f.talla,
      cantidad: f.cantidad,
    }));
  }

  /** Si no se puede guardar, queda en el log y la operación sigue. */
  async registrar(m: Partial<Movimiento>): Promise<void> {
    try {
      await this.repo.save(this.repo.create(m));
    } catch (err) {
      this.logger.error(
        `No se registró el movimiento "${m.resumen}": ${(err as Error).message}`,
      );
    }
  }

  async consultar(q: ConsultaMovimientosDto) {
    const pagina = q.pagina ?? 1;
    const limite = q.limite ?? 30;
    const consulta = this.repo
      .createQueryBuilder('m')
      .orderBy('m.fecha', 'DESC');
    if (q.desde) consulta.andWhere('m.fecha >= :desde', { desde: q.desde });
    if (q.hasta) consulta.andWhere('m.fecha < :hasta', { hasta: q.hasta });
    if (q.dispositivoId) {
      consulta.andWhere('m.dispositivoId = :d', { d: q.dispositivoId });
    }
    if (q.recurso) consulta.andWhere('m.recurso = :r', { r: q.recurso });
    const [items, total] = await consulta
      .skip((pagina - 1) * limite)
      .take(limite)
      .getManyAndCount();
    return { items, total, pagina, limite };
  }
}
