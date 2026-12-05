import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const recortar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;

/** Misma regla para cualquier contraseña nueva. */
export const CLAVE_NUEVA = /^(?=\S)(?=.*\p{L})(?=.*\d)[\s\S]*\S$/u;
const MENSAJE_CLAVE = 'La contraseña debe tener mínimo 8, con letras y números';

export class CrearCuentaDto {
  @Transform(recortar)
  @Matches(/^\p{L}[\p{L} .'-]{1,39}$/u, {
    message: 'El nombre va solo con letras',
  })
  nombre: string;

  @Transform(recortar)
  @IsEmail({}, { message: 'Escribe un correo válido' })
  @MaxLength(200)
  correo: string;

  @IsString()
  @MinLength(8, { message: MENSAJE_CLAVE })
  @MaxLength(200)
  @Matches(CLAVE_NUEVA, { message: MENSAJE_CLAVE })
  contrasena: string;

  @IsOptional()
  @IsBoolean()
  debeCambiar?: boolean;
}

export class ActualizarCuentaDto {
  @IsOptional()
  @Transform(recortar)
  @IsEmail({}, { message: 'Escribe un correo válido' })
  @MaxLength(200)
  correo?: string;

  @IsOptional()
  @IsString()
  @MinLength(8, { message: MENSAJE_CLAVE })
  @MaxLength(200)
  @Matches(CLAVE_NUEVA, { message: MENSAJE_CLAVE })
  contrasena?: string;

  @IsOptional()
  @IsBoolean()
  debeCambiar?: boolean;

  @IsOptional()
  @IsBoolean()
  activa?: boolean;
}

export class CompartidaDto {
  @IsBoolean()
  permitir: boolean;
}

export class CambiarClaveDto {
  @IsString()
  @MaxLength(200)
  actual: string;

  @IsString()
  @MinLength(8, { message: MENSAJE_CLAVE })
  @MaxLength(200)
  @Matches(CLAVE_NUEVA, { message: MENSAJE_CLAVE })
  nueva: string;
}
