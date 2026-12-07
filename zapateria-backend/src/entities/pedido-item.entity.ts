import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Pedido } from './pedido.entity';

const numeric = {
  to: (v?: number) => v,
  from: (v: string | null) => (v == null ? v : parseFloat(v)),
};

@Entity('pedido_items')
export class PedidoItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  pedidoId: string;

  @Column({ type: 'varchar', nullable: true })
  zapatoId: string | null;

  @Column({ type: 'varchar', nullable: true })
  colorId: string | null;

  /** Nombre y color tal como se le dijeron al cliente (el catálogo puede cambiar después). */
  @Column()
  nombre: string;

  @Column({ type: 'varchar', nullable: true })
  color: string | null;

  @Column('decimal', { precision: 5, scale: 1, transformer: numeric })
  talla: number;

  @Column({ default: 1 })
  cantidad: number;

  @Column('decimal', { precision: 10, scale: 2, transformer: numeric })
  precioUnitario: number;

  @Column('decimal', { precision: 10, scale: 2, transformer: numeric })
  subtotal: number;

  @ManyToOne(() => Pedido, (p) => p.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'pedidoId' })
  pedido: Pedido;
}
