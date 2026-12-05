import {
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
