import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Venta } from '../entities/venta.entity';
import { VentaItem } from '../entities/venta-item.entity';
import { Inversionista } from '../entities/inversionista.entity';
import { Inventario } from '../entities/inventario.entity';
import { CreateVentaDto, UpdateVentaDto } from '../dto/venta.dto';
import { reservarStock } from '../inventario/stock.helper';
import { CuponesService } from '../cupones/cupones.service';
import { CuponNotificador } from '../cupones/cupon-notificador.service';
import { Cupon } from '../entities/cupon.entity';

@Injectable()
export class VentaService {
  private readonly logger = new Logger(VentaService.name);

  constructor(
    @InjectRepository(Venta)
    private ventaRepository: Repository<Venta>,
    @InjectRepository(VentaItem)
    private ventaItemRepository: Repository<VentaItem>,
    @InjectRepository(Inversionista)
    private inversionistaRepository: Repository<Inversionista>,
    @InjectRepository(Inventario)
    private inventarioRepository: Repository<Inventario>,
    private dataSource: DataSource,
    private cupones: CuponesService,
    private notificador: CuponNotificador,
  ) {}

  async findAll(
    page = 1,
    limit = 12,
  ): Promise<{ data: Venta[]; total: number; page: number; totalPages: number }> {
    const [data, total] = await this.ventaRepository.findAndCount({
      relations: [
        'inversionista',
        'items',
        'items.zapato',
        'items.zapato.colores',
        'items.zapato.colores.color',
      ],
      order: { fecha: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, total, page, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  async findOne(id: string): Promise<Venta | null> {
    return this.ventaRepository.findOne({
      where: { id },
      relations: [
        'inversionista',
        'items',
        'items.zapato',
        'items.zapato.colores',
        'items.zapato.colores.color',
      ],
    });
  }

  /**
   * Registra la venta y descuenta el inventario en UNA transacción: o pasa todo o no pasa nada.
   * El stock se bloquea y se valida (ver reservarStock), así que dos vendedores no pueden vender
   * el mismo par: el segundo recibe un 409 con lo que ya no alcanza y la venta no se guarda.
   */
  async create(createVentaDto: CreateVentaDto): Promise<Venta | null> {
    const total = createVentaDto.items.reduce(
      (sum, item) => sum + item.precioUnitario * item.cantidad,
      0,
    );

    const cupon = createVentaDto.cupon;
    if (cupon && Math.round(cupon.monto * 100) > Math.round(total * 100)) {
      throw new BadRequestException(
        'El monto del cupón no puede ser mayor al total de la venta',
      );
    }
    let restante: Cupon | null = null;

    const id = await this.dataSource.transaction(async (em) => {
      // Primero el stock: si no alcanza, se corta antes de guardar nada.
      await reservarStock(em, createVentaDto.items);

      // El cupón se canjea en la misma transacción: si falla, no se guarda la venta.
      if (cupon) {
        const r = await this.cupones.canjear(em, cupon.codigo, cupon.monto);
        restante = r.restante;
      }

      const venta = await em.save(
        em.create(Venta, {
          folio: createVentaDto.folio,
          tipoPrecio: createVentaDto.tipoPrecio,
          inversionistaId: createVentaDto.inversionistaId,
          metodoPago: createVentaDto.metodoPago,
          montoTarjeta: createVentaDto.montoTarjeta ?? 0,
          montoCupon: cupon ? cupon.monto : 0,
          cuponCodigo: cupon ? cupon.codigo.trim().toUpperCase() : null,
          total,
        }),
      );

      await em.save(
        createVentaDto.items.map((item) =>
          em.create(VentaItem, {
            ventaId: venta.id,
            zapatoId: item.zapatoId,
            cantidad: item.cantidad,
            precioUnitario: item.precioUnitario,
            subtotal: item.precioUnitario * item.cantidad,
            inversionistaId: item.inversionistaId,
            colorId: item.colorId ?? undefined,
            talla: item.talla ?? undefined,
          }),
        ),
      );

      return venta.id;
    });

    // Saldo que sobró del cupón: se avisa por WhatsApp sin esperar ni tumbar la venta.
    const sobrante: Cupon | null = restante;
    if (sobrante) {
      void Promise.resolve()
        .then(() => this.notificador.enviarCupon(sobrante, 'saldo_restante'))
        .catch((e: Error) =>
          this.logger.warn(`No se pudo avisar el cupón restante: ${e.message}`),
        );
    }

    return this.findOne(id);
  }

  async update(id: string, updateVentaDto: UpdateVentaDto): Promise<Venta | null> {
    const existingVenta = await this.findOne(id);
    if (!existingVenta) {
      throw new NotFoundException(`Venta con ID ${id} no encontrada`);
    }

    let total = existingVenta.total;
    if (updateVentaDto.items) {
      total = updateVentaDto.items.reduce(
        (sum, item) => sum + item.precioUnitario * item.cantidad,
        0,
      );
    }

    await this.ventaRepository.update(id, {
      folio: updateVentaDto.folio ?? existingVenta.folio,
      tipoPrecio: updateVentaDto.tipoPrecio ?? existingVenta.tipoPrecio,
      inversionistaId: updateVentaDto.inversionistaId ?? existingVenta.inversionistaId,
      metodoPago: updateVentaDto.metodoPago ?? existingVenta.metodoPago,
      montoTarjeta: updateVentaDto.montoTarjeta ?? existingVenta.montoTarjeta,
      total,
    });

    if (updateVentaDto.items) {
      await this.ventaItemRepository.delete({ ventaId: id });

      const ventaItems = updateVentaDto.items.map((item) =>
        this.ventaItemRepository.create({
          ventaId: id,
          zapatoId: item.zapatoId,
          cantidad: item.cantidad,
          precioUnitario: item.precioUnitario,
          subtotal: item.precioUnitario * item.cantidad,
          inversionistaId: item.inversionistaId,
        }),
      );

      await this.ventaItemRepository.save(ventaItems);
    }

    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    const existingVenta = await this.findOne(id);
    if (!existingVenta) {
      throw new NotFoundException(`Venta con ID ${id} no encontrada`);
    }

    await this.ventaRepository.delete(id);
  }

  async getCierreCaja(fechaInicio?: string, fechaFin?: string) {
    try {
      let query = this.ventaItemRepository
        .createQueryBuilder('vi')
        .innerJoin('vi.venta', 'v')
        .leftJoin('vi.zapato', 'z')
        .leftJoin('z.inversionista', 'i')
        .select('TO_CHAR(v.fecha, \'YYYY-MM-DD\')', 'fecha')
        .addSelect('COALESCE(i.id, z."inversionistaId")', 'inversionistaId')
        .addSelect('COALESCE(i.nombre, \'Sin Inversionista\')', 'inversionistaNombre')
        .addSelect('vi.id', 'itemId')
        .addSelect('vi.cantidad', 'cantidad')
        .addSelect('vi.precioUnitario', 'precioUnitario')
        .addSelect('vi.subtotal', 'subtotal')
        .addSelect('z.id', 'zapatoId')
        .addSelect('z.nombre', 'zapatoNombre')
        .addSelect('z.modelo', 'zapatoModelo')
        .addSelect('z.foto', 'zapatoFoto')
        .addSelect('TO_CHAR(v.fecha AT TIME ZONE \'UTC\', \'YYYY-MM-DD"T"HH24:MI:SS"Z"\')', 'ventaFecha')
        .addSelect('v.id', 'ventaId')
        .addSelect('v.montoTarjeta', 'montoTarjeta')
        .addSelect('v.montoCupon', 'montoCupon');

      if (fechaInicio) {
        query = query.andWhere(`DATE(v.fecha) >= :fechaInicio`, { fechaInicio });
      }
      if (fechaFin) {
        query = query.andWhere(`DATE(v.fecha) <= :fechaFin`, { fechaFin });
      }

      const rows = await query
        .orderBy('TO_CHAR(v.fecha, \'YYYY-MM-DD\')', 'DESC')
        .addOrderBy('COALESCE(i.nombre, \'Sin Inversionista\')', 'ASC')
        .getRawMany();

      const terminal = await this.inversionistaRepository.findOne({
        where: { tieneTerminal: true },
      });
      const terminalId = terminal?.id ?? null;
      const terminalNombre = terminal?.nombre ?? null;

      const byFecha: Record<string, any> = {};

      for (const row of rows) {
        const fecha = row.fecha;
        if (!byFecha[fecha]) {
          byFecha[fecha] = { fecha, inversionistas: {}, ventasCard: {}, totalDia: 0 };
        }

        const invKey = row.inversionistaId ?? `_${row.inversionistaNombre}`;
        if (!byFecha[fecha].inversionistas[invKey]) {
          byFecha[fecha].inversionistas[invKey] = {
            inversionistaId: row.inversionistaId ?? null,
            nombre: row.inversionistaNombre || 'Sin Inversionista',
            totalItems: 0,
            total: 0,
            articulos: [],
          };
        }

        const inv = byFecha[fecha].inversionistas[invKey];
        const subtotal = parseFloat(row.subtotal) || 0;
        const cantidad = parseInt(row.cantidad) || 1;

        inv.totalItems += cantidad;
        inv.total += subtotal;
        inv.articulos.push({
          zapatoId: row.zapatoId ?? null,
          nombre: row.zapatoNombre || 'Artículo',
          modelo: row.zapatoModelo ?? null,
          foto: row.zapatoFoto ?? null,
          cantidad,
          precioUnitario: parseFloat(row.precioUnitario) || 0,
          subtotal,
          hora: row.ventaFecha ?? null,
        });

        byFecha[fecha].totalDia += subtotal;

        // Track per-venta card data
        if (!byFecha[fecha].ventasCard[row.ventaId]) {
          byFecha[fecha].ventasCard[row.ventaId] = {
            montoTarjeta: parseFloat(row.montoTarjeta) || 0,
            montoCupon: parseFloat(row.montoCupon) || 0,
            items: [],
          };
        }
        byFecha[fecha].ventasCard[row.ventaId].items.push({
          invId: row.inversionistaId ?? null,
          invNombre: row.inversionistaNombre || 'Sin Inversionista',
          subtotal,
        });
      }

      // Compute card debts per day
      for (const fechaData of Object.values(byFecha) as any[]) {
        const deudasMap: Record<string, { nombre: string; monto: number }> = {};

        for (const ventaCard of Object.values(fechaData.ventasCard) as any[]) {
          if (ventaCard.montoTarjeta <= 0) continue;

          const eduItems = terminalId
            ? ventaCard.items.filter((i: any) => i.invId === terminalId)
            : [];
          const otherItems = terminalId
            ? ventaCard.items.filter((i: any) => i.invId !== terminalId)
            : [];

          let cardLeft = ventaCard.montoTarjeta;

          for (const item of eduItems) {
            const absorbed = Math.min(cardLeft, item.subtotal);
            cardLeft -= absorbed;
            if (cardLeft <= 0) break;
          }

          for (const item of otherItems) {
            if (cardLeft <= 0) break;
            const covered = Math.min(cardLeft, item.subtotal);
            cardLeft -= covered;

            if (covered > 0 && item.invId) {
              if (!deudasMap[item.invId]) {
                deudasMap[item.invId] = { nombre: item.invNombre, monto: 0 };
              }
              deudasMap[item.invId].monto += covered;
            }
          }
        }

        const deudasArr = Object.entries(deudasMap).map(([id, d]) => ({
          acreedorId: id,
          acreedorNombre: d.nombre,
          monto: d.monto,
        }));

        const totalDeuda = deudasArr.reduce((s, d) => s + d.monto, 0);
        if (terminalId && fechaData.inversionistas[terminalId] && totalDeuda > 0) {
          fechaData.inversionistas[terminalId].total -= totalDeuda;
        }

        // Compute payment method totals for the day
        let totalEfectivo = 0;
        let totalTarjeta = 0;
        let totalCupon = 0;
        for (const ventaCard of Object.values(fechaData.ventasCard) as any[]) {
          const ventaTotal = ventaCard.items.reduce(
            (s: number, i: any) => s + i.subtotal,
            0,
          );
          totalTarjeta += ventaCard.montoTarjeta;
          totalCupon += ventaCard.montoCupon;
          totalEfectivo +=
            ventaTotal - ventaCard.montoTarjeta - ventaCard.montoCupon;
        }

        fechaData.deudasTarjeta = deudasArr;
        fechaData.terminalNombre = terminalNombre;
        fechaData.totalEfectivo = totalEfectivo;
        fechaData.totalTarjeta = totalTarjeta;
        fechaData.totalCupon = totalCupon;
      }

      return Object.values(byFecha).map((d: any) => ({
        fecha: d.fecha,
        totalDia: d.totalDia,
        totalEfectivo: d.totalEfectivo ?? d.totalDia,
        totalTarjeta: d.totalTarjeta ?? 0,
        totalCupon: d.totalCupon ?? 0,
        inversionistas: Object.values(d.inversionistas),
        deudasTarjeta: d.deudasTarjeta ?? [],
        terminalNombre: d.terminalNombre ?? null,
      }));
    } catch (error) {
      console.error('❌ Error in getCierreCaja:', error);
      return [];
    }
  }
}
