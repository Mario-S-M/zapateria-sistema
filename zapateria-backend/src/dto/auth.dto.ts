import { Transform } from 'class-transformer';
import {
  IsUUID,
  Matches,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

const recortar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;

export class LoginDto {
  /** Nombre de la persona; el usuario de la tienda es uno solo. */
  @Transform(recortar)
  @Matches(/^\p{L}[\p{L} .'-]{1,39}$/u, {
    message: 'Escribe tu nombre (solo letras)',
  })
  nombre: string;

  @IsString()
  @MaxLength(200)
  contrasena: string;

  @IsString()
  @Transform(recortar)
  @MinLength(2)
  @MaxLength(60)
  dispositivo: string;

  @IsOptional()
  @IsIn(['android', 'ios', 'web', 'conector', 'desconocida'])
  plataforma?: string;

  /** Lo recibe un equipo al validarse con código. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  confianza?: string;
}

export class ConfirmarDto {
  @IsString()
  @MaxLength(200)
  contrasena: string;
}

export class ClaveDuenoDto {
  @IsString()
  @MaxLength(200)
  claveDueno: string;
}

export class ConectorDto {
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  nombre: string;
}

export class VerificarDto {
  @IsUUID()
  desafio: string;

  @Matches(/^\d{6}$/, { message: 'El código son 6 dígitos' })
  codigo: string;
}

export class RecuperarDto {
  @IsIn(['contrasena', 'dueno', 'cuenta'])
  cual: 'contrasena' | 'dueno' | 'cuenta';

  /** Solo para recuperar la contraseña de una cuenta. */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  nombre?: string;
}

export class RestablecerDto extends VerificarDto {
  @IsString()
  @MinLength(8, { message: 'Mínimo 8 caracteres' })
  @MaxLength(200)
  @Matches(/^(?=\S)(?=.*\p{L})(?=.*\d)[\s\S]*\S$/u, {
    message: 'La clave nueva debe combinar letras y números',
  })
  claveNueva: string;
}
