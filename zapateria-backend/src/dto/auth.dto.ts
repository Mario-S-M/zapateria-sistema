import {
  IsUUID,
  Matches,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class LoginDto {
  @IsString()
  @MaxLength(60)
  usuario: string;

  @IsString()
  @MaxLength(200)
  contrasena: string;

  @IsString()
  @MinLength(2, { message: 'Ponle un nombre a este dispositivo' })
  @MaxLength(60)
  dispositivo: string;

  @IsOptional()
  @IsIn(['android', 'ios', 'web', 'conector', 'desconocida'])
  plataforma?: string;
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
  @IsIn(['contrasena', 'dueno'])
  cual: 'contrasena' | 'dueno';
}

export class RestablecerDto extends VerificarDto {
  @IsString()
  @MinLength(8, { message: 'Mínimo 8 caracteres' })
  @MaxLength(200)
  claveNueva: string;
}
