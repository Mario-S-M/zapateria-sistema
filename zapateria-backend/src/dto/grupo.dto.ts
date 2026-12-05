import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class CrearGrupoDto {
  @IsString()
  @Matches(/\S/, { message: 'Escribe el nombre del grupo' })
  @MaxLength(120)
  nombre: string;

  @Matches(/^https:\/\/(www\.|m\.)?facebook\.com\/groups\/[\w.-]+\/?$/, {
    message: 'Pega el enlace del grupo: https://www.facebook.com/groups/…',
  })
  url: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  nota?: string;
}
