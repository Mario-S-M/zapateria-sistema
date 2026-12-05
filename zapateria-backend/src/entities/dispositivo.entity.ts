import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Una sesión abierta en un celular, computadora o conector. */
@Entity('dispositivos')
export class Dispositivo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  nombre: string;

  @Column({ default: 'desconocida' })
  plataforma: string;

  /** SHA-256 del token; el token nunca se guarda. */
  @Column({ unique: true })
  tokenHash: string;

  @Column({ default: true })
  activo: boolean;

  @Column({ type: 'timestamptz' })
  ultimoUso: Date;

  @Column({ type: 'timestamptz' })
  expira: Date;

  /** Hasta cuándo está abierta el área del dueño en este dispositivo. */
  @Column({ type: 'timestamptz', nullable: true })
  duenoHasta: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
