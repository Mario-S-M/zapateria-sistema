import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export type AutorMensaje = 'cliente' | 'bot' | 'operador';

/** Un mensaje de una conversación de WhatsApp. */
@Entity('mensajes_wa')
export class MensajeWa {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  conversacionId: string;

  @Column({ type: 'varchar' })
  autor: AutorMensaje;

  /** Nombre de la persona cuando `autor` es «operador». */
  @Column({ type: 'varchar', nullable: true })
  operador: string | null;

  @Column({ type: 'text' })
  texto: string;

  /** SID del mensaje en Twilio (el entrante o el que se mandó). */
  @Column({ type: 'varchar', nullable: true })
  sid: string | null;

  /** Foto del mensaje: la del cliente (en Twilio) o la del calzado que mandó el bot. */
  @Column({ type: 'varchar', nullable: true })
  mediaUrl: string | null;

  @Column({ type: 'varchar', nullable: true })
  mediaTipo: string | null;

  @Index()
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
