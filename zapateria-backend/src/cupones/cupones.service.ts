import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  ILike,
  In,
  LessThan,
  Repository,
} from 'typeorm';
import { randomInt } from 'crypto';
import { promises as fs } from 'fs';
import { join } from 'path';
import * as QRCode from 'qrcode';
import { Cupon } from '../entities/cupon.entity';
import { Apartado } from '../entities/apartado.entity';
import { Venta } from '../entities/venta.entity';
import { venceCupon } from '../apartado/reglas';

/** Sin 0/O/1/I/L para que nadie los confunda al dictar o teclear el código. */
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const LARGO_CODIGO = 12;
const CADA_MS = 60 * 60 * 1000;
const URL_PUBLICA_POR_DEFECTO = 'https://api.aragorn-system.com';

const centavos = (n: number) => Math.round(Number(n) * 100);

export interface DatosCupon {
  clienteNombre: string;
  clienteTelefono: string;
  monto: number;
  apartadoId?: string | null;
  cuponOrigenId?: string | null;
  vence?: Date;
}

export function generarCodigo(): string {
  let c = '';
  for (let i = 0; i < LARGO_CODIGO; i++)
    c += ALFABETO[randomInt(ALFABETO.length)];
  return `CUP-${c}`;
}

@Injectable()
export class CuponesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CuponesService.name);
  private reloj: NodeJS.Timeout | null = null;

  constructor(
    @InjectRepository(Cupon) private readonly repo: Repository<Cupon>,
    @Optional() private readonly datos?: DataSource,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.reloj = setInterval(() => {
      this.vencerPasados().catch((e: Error) =>
        this.logger.warn(`Vencimiento de cupones falló: ${e.message}`),
      );
    }, CADA_MS);
  }

  onModuleDestroy() {
    if (this.reloj) clearInterval(this.reloj);
  }

  /** Marca VENCIDO todo cupón ACTIVO cuya vigencia ya pasó. */
  async vencerPasados(ahora = new Date()): Promise<number> {
    const r = await this.repo.update(
      { estado: 'ACTIVO', vence: LessThan(ahora) },
      { estado: 'VENCIDO' },
    );
    return r.affected ?? 0;
  }

  async emitir(datos: DatosCupon, em?: EntityManager): Promise<Cupon> {
    if (!(datos.monto > 0)) {
      throw new BadRequestException('El monto del cupón debe ser mayor a 0');
    }
    const repo = em ? em.getRepository(Cupon) : this.repo;
    const monto = centavos(datos.monto) / 100;
    for (let intento = 0; intento < 10; intento++) {
      const codigo = generarCodigo();
      if (await repo.exists({ where: { codigo } })) continue;
      return repo.save(
        repo.create({
          codigo,
          clienteNombre: datos.clienteNombre,
          clienteTelefono: datos.clienteTelefono,
          montoInicial: monto,
          saldo: monto,
          estado: 'ACTIVO',
          apartadoId: datos.apartadoId ?? null,
          cuponOrigenId: datos.cuponOrigenId ?? null,
          vence: datos.vence ?? venceCupon(new Date()),
          notificadoEn: null,
        }),
      );
    }
    throw new ConflictException('No se pudo generar un código único de cupón');
  }

  async buscarPorCodigo(codigo: string): Promise<Cupon> {
    const cupon = await this.repo.findOne({
      where: { codigo: (codigo ?? '').trim().toUpperCase() },
    });
    if (!cupon) throw new NotFoundException('Cupón no encontrado');
    if (cupon.estado === 'ACTIVO' && cupon.vence.getTime() < Date.now()) {
      cupon.estado = 'VENCIDO';
      await this.repo.update(cupon.id, { estado: 'VENCIDO' });
    }
    return cupon;
  }

  /**
   * Usa `monto` del cupón dentro de la transacción de quien llama. Bloquea la fila para que dos
   * cajas no canjeen el mismo cupón a la vez. Si sobra saldo, el cupón queda REEMPLAZADO y se
   * emite otro por lo que sobra (misma vigencia y cliente).
   */
  async canjear(
    em: EntityManager,
    codigo: string,
    monto: number,
  ): Promise<{ usado: Cupon; restante: Cupon | null }> {
    if (!(monto > 0)) {
      throw new BadRequestException('El monto a canjear debe ser mayor a 0');
    }
    const cupon = await em.findOne(Cupon, {
      where: { codigo: (codigo ?? '').trim().toUpperCase() },
      lock: { mode: 'pessimistic_write' },
    });
    if (!cupon) throw new NotFoundException('El cupón no existe');
    if (cupon.estado === 'USADO' || cupon.estado === 'REEMPLAZADO') {
      throw new ConflictException('Este cupón ya fue usado');
    }
    if (cupon.estado === 'VENCIDO' || cupon.vence.getTime() < Date.now()) {
      if (cupon.estado === 'ACTIVO') {
        cupon.estado = 'VENCIDO';
        await em.save(cupon);
      }
      throw new ConflictException('Este cupón ya venció');
    }
    const aUsar = centavos(monto);
    const saldo = centavos(cupon.saldo);
    if (aUsar > saldo) {
      throw new BadRequestException(
        `El cupón solo tiene $${(saldo / 100).toFixed(2)} de saldo`,
      );
    }
    const sobra = saldo - aUsar;
    if (sobra <= 0) {
      cupon.estado = 'USADO';
      cupon.saldo = 0;
      return { usado: await em.save(cupon), restante: null };
    }
    cupon.estado = 'REEMPLAZADO';
    cupon.saldo = 0;
    const usado = await em.save(cupon);
    const restante = await this.emitir(
      {
        clienteNombre: cupon.clienteNombre,
        clienteTelefono: cupon.clienteTelefono,
        monto: sobra / 100,
        apartadoId: cupon.apartadoId,
        cuponOrigenId: cupon.id,
        vence: cupon.vence,
      },
      em,
    );
    return { usado, restante };
  }

  pendientesDeAviso(): Promise<Cupon[]> {
    return this.repo.find({
      where: { estado: 'ACTIVO', notificadoEn: null as unknown as undefined },
      order: { createdAt: 'ASC' },
    });
  }

  async marcarNotificado(id: string): Promise<void> {
    await this.repo.update(id, { notificadoEn: new Date() });
  }

  listarActivosPorTelefono(diezDigitos: string): Promise<Cupon[]> {
    return this.repo.find({
      where: { clienteTelefono: diezDigitos, estado: 'ACTIVO' },
      order: { vence: 'ASC' },
    });
  }

  /** Escribe el PNG del QR (su contenido es el código) y devuelve su URL pública. */
  async generarQr(cupon: Cupon): Promise<string> {
    const carpeta = join(process.cwd(), 'uploads', 'cupones');
    const archivo = join(carpeta, `${cupon.codigo}.png`);
    const existe = await fs
      .access(archivo)
      .then(() => true)
      .catch(() => false);
    if (!existe) {
      await fs.mkdir(carpeta, { recursive: true });
      await QRCode.toFile(archivo, cupon.codigo, {
        width: 600,
        margin: 2,
        errorCorrectionLevel: 'M',
      });
    }
    const base = (process.env.PUBLIC_URL || URL_PUBLICA_POR_DEFECTO).replace(
      /\/+$/,
      '',
    );
    return `${base}/uploads/cupones/${cupon.codigo}.png`;
  }

  /**
   * Lista paginada de cupones para la tienda: de quién es, cuánto queda y si ya se canjeó
   * (con la venta en que se usó). `estado` acepta ACTIVO, USADO, REEMPLAZADO, VENCIDO o
   * CANJEADO (= USADO + REEMPLAZADO); `q` busca por código, nombre o teléfono.
   */
  async listar(filtros: {
    q?: string;
    estado?: string;
    page?: number;
    limit?: number;
  }) {
    await this.vencerPasados();
    const page = Math.max(1, Math.floor(filtros.page ?? 1));
    const limit = Math.min(50, Math.max(1, Math.floor(filtros.limit ?? 12)));
    const estado = (filtros.estado ?? '').toUpperCase();
    const estados =
      estado === 'CANJEADO'
        ? ['USADO', 'REEMPLAZADO']
        : ['ACTIVO', 'USADO', 'REEMPLAZADO', 'VENCIDO'].includes(estado)
          ? [estado]
          : null;
    const base = estados ? { estado: In(estados) } : {};
    const q = (filtros.q ?? '').trim();
    const digitos = q.replace(/\D/g, '');
    const where = q
      ? [
          { ...base, codigo: ILike(`%${q}%`) },
          { ...base, clienteNombre: ILike(`%${q}%`) },
          ...(digitos.length >= 3
            ? [{ ...base, clienteTelefono: ILike(`%${digitos}%`) }]
            : []),
        ]
      : base;
    const [cupones, total] = await this.repo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    // Detalle de cada cupón: venta en que se canjeó, apartado de origen y cupón que lo reemplazó.
    const codigos = cupones.map((c) => c.codigo);
    const apartadoIds = cupones.flatMap((c) =>
      c.apartadoId ? [c.apartadoId] : [],
    );
    const ids = cupones.map((c) => c.id);
    const [ventas, apartados, hijos] = this.datos
      ? await Promise.all([
          codigos.length
            ? this.datos.getRepository(Venta).find({
                where: { cuponCodigo: In(codigos) },
                order: { fecha: 'ASC' },
              })
            : Promise.resolve([] as Venta[]),
          apartadoIds.length
            ? this.datos.getRepository(Apartado).find({
                where: { id: In(apartadoIds) },
                select: { id: true, folio: true },
              })
            : Promise.resolve([] as Apartado[]),
          ids.length
            ? this.repo.find({ where: { cuponOrigenId: In(ids) } })
            : Promise.resolve([] as Cupon[]),
        ])
      : [[] as Venta[], [] as Apartado[], [] as Cupon[]];

    const data = cupones.map((c) => ({
      id: c.id,
      codigo: c.codigo,
      clienteNombre: c.clienteNombre,
      clienteTelefono: c.clienteTelefono,
      montoInicial: Number(c.montoInicial),
      saldo: Number(c.saldo),
      estado: c.estado,
      vence: c.vence,
      createdAt: c.createdAt,
      notificadoEn: c.notificadoEn,
      apartadoFolio:
        apartados.find((a) => a.id === c.apartadoId)?.folio ?? null,
      reemplazadoPor:
        hijos.find((h) => h.cuponOrigenId === c.id)?.codigo ?? null,
      canjes: ventas
        .filter((v) => v.cuponCodigo === c.codigo)
        .map((v) => ({
          ventaFolio: v.folio,
          fecha: v.fecha,
          monto: Number(v.montoCupon),
        })),
    }));

    // Resumen de toda la tienda (no solo de esta página) para los contadores de arriba.
    const filas: { estado: string; n: string; saldo: string }[] =
      await this.repo
        .createQueryBuilder('c')
        .select('c.estado', 'estado')
        .addSelect('COUNT(*)', 'n')
        .addSelect('COALESCE(SUM(c.saldo), 0)', 'saldo')
        .groupBy('c.estado')
        .getRawMany();
    const resumen: Record<string, number> = {};
    let saldoActivo = 0;
    for (const f of filas) {
      resumen[f.estado] = Number(f.n);
      if (f.estado === 'ACTIVO') saldoActivo = Number(f.saldo);
    }

    return {
      data,
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      resumen,
      saldoActivo,
    };
  }
}
