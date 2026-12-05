import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Código enviado por correo para dar de alta un equipo. Un solo uso. */
@Entity('codigos_acceso')
export class CodigoAcceso {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  codigoHash: string;

  /** 'acceso' (equipo nuevo) o 'recuperar' (cambiar una clave). */
  @Column({ default: 'acceso' })
  proposito: string;

  @Column({ type: 'varchar', nullable: true })
  cuentaId: string | null;

  /** Nombre del equipo, o qué clave se va a cambiar. */
  @Column()
  nombre: string;

  @Column()
  plataforma: string;

  @Column({ type: 'timestamptz' })
  expira: Date;

  @Column({ default: 0 })
  intentos: number;

  @Column({ default: false })
  usado: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
