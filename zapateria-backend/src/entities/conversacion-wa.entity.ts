import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Quién está contestando la conversación en este momento. */
export type ModoChat = 'bot' | 'operador';

/**
 * Un cliente de WhatsApp. Se guarda para que el personal vea los chats en la app y pueda
 * contestar; los mensajes se borran solos pasados los días de retención.
 */
@Entity('conversaciones_wa')
export class ConversacionWa {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** «whatsapp:+52…» tal como lo manda Twilio; hace falta para poder contestarle. */
  @Index({ unique: true })
  @Column()
  telefono: string;

  /** Nombre del perfil de WhatsApp del cliente, si lo trae. */
  @Column({ type: 'varchar', nullable: true })
  nombre: string | null;

  /** Nuestro número de WhatsApp («whatsapp:+1978…»): desde ahí se le contesta. */
  @Column({ type: 'varchar', nullable: true })
  miNumero: string | null;

  /** Cuenta de Twilio que recibió el mensaje (no es secreto; se usa para enviar). */
  @Column({ type: 'varchar', nullable: true })
  accountSid: string | null;

  @Column({ type: 'varchar', default: 'bot' })
  modo: ModoChat;

  /** Persona que tomó la conversación mientras `modo` es «operador». */
  @Column({ type: 'varchar', nullable: true })
  operador: string | null;

  /** Última vez que el operador escribió o tomó el chat: con ella se devuelve al bot solo. */
  @Column({ type: 'timestamptz', nullable: true })
  operadorActivoEn: Date | null;

  @Column({ type: 'int', default: 0 })
  noLeidos: number;

  /** Último mensaje del cliente: WhatsApp solo deja contestar libremente 24 h después. */
  @Column({ type: 'timestamptz', nullable: true })
  ultimoEntranteEn: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  ultimoMensajeEn: Date | null;

  @Column({ type: 'text', nullable: true })
  ultimoTexto: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
