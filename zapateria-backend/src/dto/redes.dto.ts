import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
} from 'class-validator';
import type { Destino } from '../entities/publicacion.entity';

export class PublicarRedesDto {
  @IsArray()
  @ArrayNotEmpty({ message: 'Elige Facebook, Instagram o ambos' })
  @IsIn(['facebook', 'instagram'], { each: true })
  destinos: Destino[];

  /** Volver a publicar donde ya se había publicado. */
  @IsOptional()
  @IsBoolean()
  repetir?: boolean;
}
