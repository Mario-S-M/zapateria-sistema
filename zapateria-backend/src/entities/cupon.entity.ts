import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

export type EstadoCupon = 'ACTIVO' | 'USADO' | 'REEMPLAZADO' | 'VENCIDO';

/** Saldo a favor de un cliente (p. ej. lo abonado a un apartado que venció). Se canjea con su código/QR. */
@Entity('cupones')
export class Cupon {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  codigo: string;

  @Column()
  clienteNombre: string;

  @Column()
  clienteTelefono: string;

  @Column('decimal', {
    precision: 10,
    scale: 2,
    transformer: { to: (v: number) => v, from: (v: string) => parseFloat(v) },
  })
  montoInicial: number;

  @Column('decimal', {
    precision: 10,
    scale: 2,
    transformer: { to: (v: number) => v, from: (v: string) => parseFloat(v) },
  })
  saldo: number;

  @Column({ type: 'varchar', default: 'ACTIVO' })
  estado: EstadoCupon;

  @Column({ type: 'varchar', nullable: true })
  apartadoId: string | null;

  @Column({ type: 'varchar', nullable: true })
  cuponOrigenId: string | null;

  @Column({ type: 'timestamp' })
  vence: Date;

  @Column({ type: 'timestamp', nullable: true })
  notificadoEn: Date | null;

  @CreateDateColumn()
  createdAt: Date;
}
