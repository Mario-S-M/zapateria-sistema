import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Zapato } from './zapato.entity';

export enum CanalPublicacion {
  MARKETPLACE = 'marketplace',
}

export enum EstadoPublicacion {
  BORRADOR = 'borrador',
  REVISADA = 'revisada',
  PUBLICADA = 'publicada',
  PAUSADA = 'pausada',
}

export type Destino = 'facebook' | 'instagram';

export type Redes = Partial<
  Record<Destino, { id: string; url: string; fecha: string }>
>;

@Entity('publicaciones')
@Index('idx_publicacion_zapato_canal', ['zapatoId', 'canal'], { unique: true })
export class Publicacion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  zapatoId: string;

  @ManyToOne(() => Zapato, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'zapatoId' })
  zapato?: Zapato;

  @Column({
    type: 'enum',
    enum: CanalPublicacion,
    default: CanalPublicacion.MARKETPLACE,
  })
  canal: CanalPublicacion;

  @Column({
    type: 'enum',
    enum: EstadoPublicacion,
    default: EstadoPublicacion.BORRADOR,
  })
  estado: EstadoPublicacion;

  @Column()
  titulo: string;

  @Column('text')
  descripcion: string;

  @Column('decimal', {
    precision: 10,
    scale: 2,
    transformer: { to: (v: number) => v, from: (v: string) => parseFloat(v) },
  })
  precio: number;

  @Column({ type: 'varchar', nullable: true })
  url: string | null;

  /** Dudas que dejó la IA para que una persona las confirme antes de publicar. */
  @Column({ type: 'simple-json', nullable: true })
  porVerificar: string[] | null;

  @Column({ type: 'timestamp', nullable: true })
  publicadaEn: Date | null;

  /** Dónde se publicó automáticamente (Página de Facebook, Instagram). */
  @Column({ type: 'simple-json', nullable: true })
  redes: Redes | null;

  /** Grupos de Facebook donde se compartió: id del grupo → fecha. */
  @Column({ type: 'simple-json', nullable: true })
  grupos: Record<string, string> | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
