import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ColorModule } from './color/color.module';
import { ZapatoModule } from './zapato/zapato.module';
import { InversionistaModule } from './inversionista/inversionista.module';
import { VentaModule } from './venta/venta.module';
import { UploadModule } from './upload/upload.module';
import { CategoriaModule } from './categoria/categoria.module';
import { InventarioModule } from './inventario/inventario.module';
import { MarcaModule } from './marca/marca.module';
import { ApartadoModule } from './apartado/apartado.module';
import { AgenteModule } from './agente/agente.module';
import { Color } from './entities/color.entity';
import { Zapato } from './entities/zapato.entity';
import { ZapatoColor } from './entities/zapato-color.entity';
import { Inversionista } from './entities/inversionista.entity';
import { Venta } from './entities/venta.entity';
import { VentaItem } from './entities/venta-item.entity';
import { Categoria } from './entities/categoria.entity';
import { Inventario } from './entities/inventario.entity';
import { PrecioRango } from './entities/precio-rango.entity';
import { Marca } from './entities/marca.entity';
import { Apartado } from './entities/apartado.entity';
import { Pedido } from './entities/pedido.entity';
import { PedidoItem } from './entities/pedido-item.entity';
import { PedidoModule } from './pedido/pedido.module';
import { ApartadoItem } from './entities/apartado-item.entity';
import { Abono } from './entities/abono.entity';
import { Publicacion } from './entities/publicacion.entity';
import { UsoIa } from './entities/uso-ia.entity';
import { Grupo } from './entities/grupo.entity';
import { Programacion } from './entities/programacion.entity';
import { GruposModule } from './grupos/grupos.module';
import { WhatsappModule } from './whatsapp/whatsapp.module';
import { Usuario } from './entities/usuario.entity';
import { Dispositivo } from './entities/dispositivo.entity';
import { Movimiento } from './entities/movimiento.entity';
import { CodigoAcceso } from './entities/codigo-acceso.entity';
import { Cuenta } from './entities/cuenta.entity';
import { ConversacionWa } from './entities/conversacion-wa.entity';
import { MensajeWa } from './entities/mensaje-wa.entity';
import { FotoWa } from './entities/foto-wa.entity';
import { EnviosModule } from './correo/envios.module';
import { AuthModule } from './auth/auth.module';
import { MovimientosModule } from './movimientos/movimientos.module';
import { Cupon } from './entities/cupon.entity';
import { CuponesModule } from './cupones/cupones.module';
import { PublicacionModule } from './publicacion/publicacion.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      username: process.env.DB_USERNAME || 'postgres',
      password: process.env.DB_PASSWORD || 'postgres',
      database: process.env.DB_DATABASE || 'zapateria',
      entities: [
        Color,
        Zapato,
        ZapatoColor,
        Inversionista,
        Venta,
        VentaItem,
        Categoria,
        Inventario,
        PrecioRango,
        Marca,
        Apartado,
        ApartadoItem,
        Pedido,
        PedidoItem,
        Abono,
        Publicacion,
        UsoIa,
        Grupo,
        Programacion,
        Usuario,
        Dispositivo,
        Movimiento,
        CodigoAcceso,
        Cuenta,
        ConversacionWa,
        MensajeWa,
        FotoWa,
        Cupon,
      ],
      synchronize: true,
      retryAttempts: 3,
      retryDelay: 3000,
      connectTimeoutMS: 60000,
      extra: {
        max: 10,
        min: 1,
        idle: 10000,
      },
    }),
    ColorModule,
    ZapatoModule,
    InversionistaModule,
    VentaModule,
    UploadModule,
    CategoriaModule,
    InventarioModule,
    MarcaModule,
    ApartadoModule,
    PedidoModule,
    AgenteModule,
    PublicacionModule,
    GruposModule,
    WhatsappModule,
    MovimientosModule,
    AuthModule,
    EnviosModule,
    CuponesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
