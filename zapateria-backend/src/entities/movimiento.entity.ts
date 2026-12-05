import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Historial de la tienda. Solo se agrega: no existe ruta para editar ni borrar.
 * Sin llaves foráneas para que el registro sobreviva a lo que describe.
 */
@Entity('movimientos')
export class Movimiento {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @CreateDateColumn({ type: 'timestamptz' })
  fecha: Date;

  @Column({ type: 'varchar', nullable: true })
  dispositivoId: string | null;

  @Column()
  dispositivoNombre: string;

  @Column()
  accion: string;

  @Index()
  @Column()
  recurso: string;

  @Column({ type: 'varchar', nullable: true })
  recursoId: string | null;

  @Column('text')
  resumen: string;

  @Column({ type: 'jsonb', nullable: true })
  antes: unknown;

  @Column({ type: 'jsonb', nullable: true })
  despues: unknown;

  @Column({ type: 'jsonb', nullable: true })
  datos: unknown;

  @Column()
  ok: boolean;

  @Column()
  codigo: number;

  @Column({ type: 'varchar', nullable: true })
  ip: string | null;
}
