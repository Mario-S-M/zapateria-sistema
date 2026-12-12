import {
  IsString,
  IsNumber,
  IsArray,
  IsOptional,
  IsDefined,
  IsEnum,
  IsNotEmpty,
  Matches,
  Min,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { TipoPrecio } from '../entities/venta.entity';
import { MetodoAbono } from '../entities/abono.entity';
import { VentaItemDto } from './venta.dto';

export class CreateAbonoDto {
  @IsNumber()
  @Min(0.01, { message: 'El monto debe ser mayor a 0' })
  monto: number;

  @IsEnum(MetodoAbono)
  metodoPago: MetodoAbono;
}

export class CreateApartadoDto {
  @IsString()
  @IsNotEmpty({ message: 'El folio es requerido' })
  folio: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'El nombre del cliente es requerido' })
  clienteNombre: string;

  // WhatsApp del cliente: obligatorio, es a donde llegan los avisos de vencimiento.
  // Se guarda solo con dígitos: cualquier guion o espacio se descarta.
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    return value.replace(/\D/g, '');
  })
  @IsString({ message: 'El WhatsApp del cliente es requerido' })
  @IsNotEmpty({ message: 'El WhatsApp del cliente es requerido' })
  @Matches(/^\d{10}$/, { message: 'El WhatsApp debe tener 10 dígitos' })
  clienteTelefono: string;

  @IsEnum(TipoPrecio)
  tipoPrecio: TipoPrecio;

  @IsOptional()
  @IsString()
  inversionistaId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VentaItemDto)
  @ArrayMinSize(1, { message: 'Debe haber al menos un item en el apartado' })
  items: VentaItemDto[];

  @IsDefined({ message: 'El abono inicial es obligatorio' })
  @ValidateNested()
  @Type(() => CreateAbonoDto)
  abonoInicial: CreateAbonoDto;
}
