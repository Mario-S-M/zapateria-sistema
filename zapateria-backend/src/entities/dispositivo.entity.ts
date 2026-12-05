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

  /** Cuenta personal con la que se entró; null = contraseña compartida. */
  @Column({ type: 'varchar', nullable: true })
  cuentaId: string | null;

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

  /** Equipo ya validado con código: con la contraseña entra sin pedirlo otra vez. */
  @Column({ type: 'varchar', nullable: true })
  confianzaHash: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  confianzaExpira: Date | null;

  /** Hasta cuándo está abierta el área del dueño en este dispositivo. */
  @Column({ type: 'timestamptz', nullable: true })
  duenoHasta: Date | null;

  /** No se guarda: la cuenta aún tiene la contraseña que le asignaron. */
  debeCambiar?: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
