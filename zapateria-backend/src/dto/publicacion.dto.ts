import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { EstadoPublicacion } from '../entities/publicacion.entity';

export class CreatePublicacionDto {
  @IsUUID()
  zapatoId: string;
}

export class UpdatePublicacionDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'El título no puede estar vacío' })
  @MaxLength(100, { message: 'El título admite máximo 100 caracteres' })
  titulo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  descripcion?: string;

  @IsOptional()
  @IsNumber()
  @Min(1, { message: 'El precio debe ser mayor a 0' })
  precio?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  url?: string;

  @IsOptional()
  @IsEnum(EstadoPublicacion)
  estado?: EstadoPublicacion;
}
