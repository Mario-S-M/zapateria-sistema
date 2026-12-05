import { IsEmail, IsString, MaxLength } from 'class-validator';

export class EnviarTicketDto {
  @IsString()
  @MaxLength(60)
  folio: string;

  @IsEmail({}, { message: 'Escribe un correo válido' })
  @MaxLength(200)
  correo: string;
}
