import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  Max,
  Min,
} from 'class-validator';

export class GuardarProgramacionDto {
  @IsBoolean()
  activa: boolean;

  @IsArray()
  @ArrayMinSize(1, { message: 'Elige al menos una hora' })
  @ArrayMaxSize(6, { message: 'Máximo 6 publicaciones al día' })
  @IsInt({ each: true })
  @Min(8, { each: true })
  @Max(21, { each: true })
  horas: number[];

  @IsBoolean()
  incluirSinRevisar: boolean;
}
