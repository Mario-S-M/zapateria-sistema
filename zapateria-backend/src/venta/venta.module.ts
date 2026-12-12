import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Venta } from '../entities/venta.entity';
import { VentaItem } from '../entities/venta-item.entity';
import { Inversionista } from '../entities/inversionista.entity';
import { Inventario } from '../entities/inventario.entity';
import { CuponesModule } from '../cupones/cupones.module';
import { VentaController } from './venta.controller';
import { VentaService } from './venta.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Venta, VentaItem, Inversionista, Inventario]),
    CuponesModule,
  ],
  controllers: [VentaController],
  providers: [VentaService],
  exports: [VentaService],
})
export class VentaModule {}
