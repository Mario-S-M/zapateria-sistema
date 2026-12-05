import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export type EstadoAviso = 'pendiente' | 'compartido' | 'saltado' | 'vencido';

/** Correo de «toca compartir». El token permite responder desde el celular sin sesión. */
@Entity('avisos_grupo')
export class Aviso {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column()
  token: string;

  @Column()
  publicacionId: string;

  @Column()
  grupoId: string;

  @Column({ type: 'varchar', default: 'pendiente' })
  estado: EstadoAviso;

  @CreateDateColumn()
  createdAt: Date;
}
