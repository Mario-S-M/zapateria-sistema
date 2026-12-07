import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { PedidoItem } from './pedido-item.entity';

export enum TipoEntrega {
  TIENDA = 'TIENDA',
  DOMICILIO = 'DOMICILIO',
}

/** Dónde se entrega un pedido a domicilio: en Morelia (mensajería local) o fuera (paquetería). */
export enum ZonaEntrega {
  LOCAL = 'LOCAL',
  NACIONAL = 'NACIONAL',
}

export enum EstadoPedido {
  PENDIENTE_PAGO = 'PENDIENTE_PAGO',
  PAGADO = 'PAGADO',
  PREPARANDO = 'PREPARANDO',
  LISTO_PARA_RECOGER = 'LISTO_PARA_RECOGER',
  ENVIADO = 'ENVIADO',
  ENTREGADO = 'ENTREGADO',
  CANCELADO = 'CANCELADO',
  EXPIRADO = 'EXPIRADO',
}

const numeric = {
  to: (v?: number) => v,
  from: (v: string | null) => (v == null ? v : parseFloat(v)),
};

/** Un pedido hecho por el cliente en el chat de WhatsApp. Reserva el stock hasta pagarse. */
@Entity('pedidos')
export class Pedido {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  folio: string;

  @Column()
  clienteNombre: string;

  /** Número de WhatsApp del cliente (solo aquí; no se guarda en registros ni historial). */
  @Column({ type: 'varchar', nullable: true })
  clienteTelefono: string | null;

  @Column({ type: 'enum', enum: TipoEntrega })
  tipoEntrega: TipoEntrega;

  @Column({ type: 'enum', enum: ZonaEntrega, nullable: true })
  zona: ZonaEntrega | null;

  @Column({ type: 'varchar', nullable: true })
  calle: string | null;

  @Column({ type: 'varchar', nullable: true })
  colonia: string | null;

  @Column({ type: 'varchar', length: 5, nullable: true })
  codigoPostal: string | null;

  @Column({
    type: 'enum',
    enum: EstadoPedido,
    default: EstadoPedido.PENDIENTE_PAGO,
  })
  estado: EstadoPedido;

  @Column('decimal', { precision: 10, scale: 2, transformer: numeric })
  total: number;

  @Column('decimal', {
    precision: 10,
    scale: 2,
    default: 0,
    transformer: numeric,
  })
  costoEnvio: number;

  /** Hasta cuándo se aparta el stock sin pago; después se libera solo. */
  @Column({ type: 'timestamp', nullable: true })
  expiraEn: Date | null;

  @OneToMany(() => PedidoItem, (item) => item.pedido, { cascade: true })
  items: PedidoItem[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
