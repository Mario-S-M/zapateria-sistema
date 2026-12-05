import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Cuenta personal. El nombre es con lo que la persona entra. */
@Entity('cuentas')
export class Cuenta {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  nombre: string;

  /** Sin acentos ni mayúsculas: "María" y "maria" son la misma cuenta. */
  @Column({ unique: true })
  clave: string;

  /** Ahí le llega el código al entrar en un equipo nuevo. */
  @Column()
  correo: string;

  @Column()
  contrasenaHash: string;

  @Column({ default: true })
  activa: boolean;

  @Column({ default: false })
  debeCambiar: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
