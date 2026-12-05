import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Ajustes de la publicación programada (una sola fila). */
@Entity('programacion')
export class Programacion {
  @PrimaryColumn()
  id: number;

  @Column({ default: false })
  activa: boolean;

  /** Horas de México en que sale un anuncio. */
  @Column({ type: 'simple-json' })
  horas: number[];

  /** También los borradores de la IA que pasan las revisiones automáticas. */
  @Column({ default: true })
  incluirSinRevisar: boolean;

  /** Último turno atendido (fecha y hora), para no repetirlo tras un reinicio. */
  @Column({ type: 'varchar', nullable: true })
  ultimoTurno: string | null;
}
