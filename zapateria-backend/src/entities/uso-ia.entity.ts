import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Cada intento de redacción con IA hecho desde la app (alimenta la gráfica). */
@Entity('usos_ia')
export class UsoIa {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  ok: boolean;

  /** 'openrouter' o 'local' (respaldo en la Mac). */
  @Column({ default: 'openrouter' })
  origen: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
