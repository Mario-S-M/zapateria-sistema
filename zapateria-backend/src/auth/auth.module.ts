import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Dispositivo } from '../entities/dispositivo.entity';
import { Usuario } from '../entities/usuario.entity';
import { MovimientosModule } from '../movimientos/movimientos.module';
import { CorreoModule } from '../correo/correo.module';
import { CodigoAcceso } from '../entities/codigo-acceso.entity';
import { CodigosService } from './codigos.service';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { Intentos } from './intentos';

@Module({
  imports: [
    TypeOrmModule.forFeature([Usuario, Dispositivo, CodigoAcceso]),
    CorreoModule,
    MovimientosModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    CodigosService,
    Intentos,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AuthModule {}
