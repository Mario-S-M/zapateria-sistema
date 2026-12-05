import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** El usuario de la tienda. Las claves solo se guardan como hash (scrypt). */
@Entity('usuarios')
export class Usuario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  usuario: string;

  @Column()
  claveHash: string;

  /** Segunda clave, solo para historial y dispositivos. */
  @Column()
  claveDuenoHash: string;

  /** Si se puede entrar con la contraseña compartida (sin cuenta personal). */
  @Column({ default: true })
  permiteCompartida: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
