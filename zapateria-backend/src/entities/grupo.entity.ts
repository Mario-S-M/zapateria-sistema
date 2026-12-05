import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Grupo de compraventa de Facebook donde la Página comparte sus publicaciones. */
@Entity('grupos_facebook')
export class Grupo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  nombre: string;

  @Column({ unique: true })
  url: string;

  /** Reglas del grupo que conviene recordar al compartir. */
  @Column({ type: 'varchar', nullable: true })
  nota: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
