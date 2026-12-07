import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Copia propia de la foto que mandó un cliente: así el historial se conserva completo para
 * revisarlo o auditarlo aunque Twilio ya no tenga el archivo.
 */
@Entity('fotos_wa')
export class FotoWa {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column()
  mensajeId: string;

  @Column({ type: 'varchar' })
  mime: string;

  @Column({ type: 'bytea' })
  datos: Buffer;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
