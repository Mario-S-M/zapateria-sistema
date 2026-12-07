/* eslint-disable @typescript-eslint/no-unsafe-assignment */
// Prueba contra una Postgres real. Se omite si no hay PG_PEDIDOS_URL (host:puerto), por ejemplo:
//   docker run -d --rm --name pg-pedidos -e POSTGRES_PASSWORD=test -e POSTGRES_DB=zapateria -p 55433:5432 postgres:16-alpine
//   PG_PEDIDOS_URL=localhost:55433 npx jest src/pedido/pedido.integracion
import { DataSource } from 'typeorm';
import { Abono } from '../entities/abono.entity';
import { ApartadoItem } from '../entities/apartado-item.entity';
import { Apartado } from '../entities/apartado.entity';
import { Categoria } from '../entities/categoria.entity';
import { CodigoAcceso } from '../entities/codigo-acceso.entity';
import { Color } from '../entities/color.entity';
import { ConversacionWa } from '../entities/conversacion-wa.entity';
import { Cuenta } from '../entities/cuenta.entity';
import { Dispositivo } from '../entities/dispositivo.entity';
import { FotoWa } from '../entities/foto-wa.entity';
import { Grupo } from '../entities/grupo.entity';
import { Inventario } from '../entities/inventario.entity';
import { Inversionista } from '../entities/inversionista.entity';
import { MensajeWa } from '../entities/mensaje-wa.entity';
import { Movimiento } from '../entities/movimiento.entity';
import { PedidoItem } from '../entities/pedido-item.entity';
import { Pedido } from '../entities/pedido.entity';
import { PrecioRango } from '../entities/precio-rango.entity';
import { Programacion } from '../entities/programacion.entity';
import { UsoIa } from '../entities/uso-ia.entity';
import { Usuario } from '../entities/usuario.entity';
import { VentaItem } from '../entities/venta-item.entity';
import { Venta } from '../entities/venta.entity';
import { ZapatoColor } from '../entities/zapato-color.entity';
import { EstadoPedido, TipoEntrega } from '../entities/pedido.entity';
import { Marca } from '../entities/marca.entity';
import { Publicacion } from '../entities/publicacion.entity';
import { Zapato } from '../entities/zapato.entity';
import { PedidoService } from './pedido.service';

const url = process.env.PG_PEDIDOS_URL;
const d = url ? describe : describe.skip;

d('pedidos contra Postgres real', () => {
  let ds: DataSource;
  let svc: PedidoService;
  let zapatoId: string;
  let colorId: string;

  const stock = async () =>
    (await ds.getRepository(Inventario).findOneByOrFail({ zapatoId, colorId }))
      .cantidad;
  const pedirUno = (nombre = 'Cliente') =>
    svc.crear({
      clienteNombre: nombre,
      clienteTelefono: '+524430000000',
      tipoEntrega: TipoEntrega.TIENDA,
      items: [
        {
          zapatoId,
          colorId,
          nombre: 'Karemboo 090',
          color: 'Negro',
          talla: 18,
          cantidad: 1,
          precioUnitario: 378,
        },
      ],
    });

  beforeAll(async () => {
    const [host, port] = (url as string).split(':');
    ds = await new DataSource({
      type: 'postgres',
      host,
      port: Number(port),
      username: 'postgres',
      password: 'test',
      database: 'zapateria',
      synchronize: true,
      dropSchema: true,
      entities: [
        Marca,
        Publicacion,
        Zapato,
        Abono,
        ApartadoItem,
        Apartado,
        Categoria,
        CodigoAcceso,
        Color,
        ConversacionWa,
        Cuenta,
        Dispositivo,
        FotoWa,
        Grupo,
        Inventario,
        Inversionista,
        MensajeWa,
        Movimiento,
        PedidoItem,
        Pedido,
        PrecioRango,
        Programacion,
        UsoIa,
        Usuario,
        VentaItem,
        Venta,
        ZapatoColor,
      ],
    }).initialize();
    svc = new PedidoService(ds);
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  beforeEach(async () => {
    await ds.query(
      'TRUNCATE pedido_items, pedidos, inventario, zapatos, colores CASCADE',
    );
    const color = await ds.getRepository(Color).save({ nombre: 'Negro' });
    const zapato = await ds.getRepository(Zapato).save({
      codigoBarras: `cb-${Date.now()}`,
      nombre: 'Karemboo',
      modelo: '090',
      foto: 'x.jpg',
      precioCompra: 100,
      precioPublico: 378,
      medidaInicio: 15,
      medidaFin: 21,
    });
    zapatoId = zapato.id;
    colorId = color.id;
    await ds
      .getRepository(Inventario)
      .save({ zapatoId, colorId, talla: 18, cantidad: 1 });
  });

  it('crea el pedido, aparta el par y calcula el total', async () => {
    const p = await pedirUno('María');
    expect(p.folio).toMatch(/^PED-[A-Z0-9]{6}$/);
    expect(p.estado).toBe(EstadoPedido.PENDIENTE_PAGO);
    expect(p.total).toBe(378);
    expect(p.items).toHaveLength(1);
    expect(p.expiraEn!.getTime()).toBeGreaterThan(Date.now());
    expect(await stock()).toBe(0);
  });

  it('si ya no hay, responde 409 y no guarda ningún pedido', async () => {
    await pedirUno();
    await expect(pedirUno()).rejects.toMatchObject({ status: 409 });
    expect(await ds.getRepository(Pedido).count()).toBe(1);
    expect(await stock()).toBe(0);
  });

  it('dos clientes por el último par a la vez: solo uno se lo queda', async () => {
    const r = await Promise.allSettled([pedirUno('A'), pedirUno('B')]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(r.filter((x) => x.status === 'rejected')).toHaveLength(1);
    expect(await ds.getRepository(Pedido).count()).toBe(1);
    expect(await stock()).toBe(0);
  });

  it('cancelar devuelve el par y no se puede liberar dos veces', async () => {
    const p = await pedirUno();
    expect(await svc.liberar(p.id, EstadoPedido.CANCELADO)).toBe(true);
    expect(await stock()).toBe(1);
    expect(await svc.liberar(p.id, EstadoPedido.CANCELADO)).toBe(false);
    expect(await stock()).toBe(1);
    const otra = await pedirUno();
    expect(otra.estado).toBe(EstadoPedido.PENDIENTE_PAGO);
  });

  it('los pedidos vencidos sin pagar se liberan solos; los pagados no', async () => {
    const vencido = await pedirUno('Vencido');
    await ds.getRepository(Pedido).update(vencido.id, {
      expiraEn: new Date(Date.now() - 60000),
    });
    expect(await svc.expirarVencidos()).toBe(1);
    expect(await stock()).toBe(1);
    const estado = (
      await ds.getRepository(Pedido).findOneByOrFail({ id: vencido.id })
    ).estado;
    expect(estado).toBe(EstadoPedido.EXPIRADO);

    const pagado = await pedirUno('Pagado');
    await ds.getRepository(Pedido).update(pagado.id, {
      estado: EstadoPedido.PAGADO,
      expiraEn: new Date(Date.now() - 60000),
    });
    expect(await svc.expirarVencidos()).toBe(0);
    expect(await stock()).toBe(0);
  });
});
