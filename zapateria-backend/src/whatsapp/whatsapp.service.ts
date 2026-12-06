import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Inventario } from '../entities/inventario.entity';
import { Zapato } from '../entities/zapato.entity';
import { armarFicha } from '../publicacion/ficha';
import {
  AYUDA,
  buscarModelos,
  respuestaProducto,
  respuestaVarios,
  SIN_RESULTADO,
} from './consulta';

const MAX_TEXTO = 600;

/** Contesta por WhatsApp con las existencias y precios reales de la tienda. */
@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name);

  constructor(
    @InjectRepository(Zapato) private zapatos: Repository<Zapato>,
    @InjectRepository(Inventario) private inventario: Repository<Inventario>,
  ) {}

  async responder(mensaje: string): Promise<string> {
    const texto = mensaje.trim().slice(0, MAX_TEXTO);
    if (!texto) return AYUDA;
    try {
      const productos = await this.zapatos.find({
        relations: ['precioRangos'],
        select: { id: true, nombre: true, modelo: true, precioPublico: true },
      });
      const encontrados = buscarModelos(texto, productos);
      if (!encontrados.length) {
        return /^(hola|buenas|buenos|info|ayuda|menu)\b/i.test(texto)
          ? AYUDA
          : SIN_RESULTADO;
      }
      if (encontrados.length > 1) return respuestaVarios(encontrados);

      const zapato = productos.find((p) => p.id === encontrados[0].id)!;
      const filas = await this.inventario.find({
        where: { zapatoId: zapato.id },
        relations: ['color'],
      });
      const rangos = zapato.precioRangos ?? [];
      const base = Number(zapato.precioPublico);
      const ficha = armarFicha(
        filas.map((f) => ({
          talla: f.talla,
          cantidad: f.cantidad,
          color: f.color?.nombre,
        })),
        rangos,
        base,
      );
      return respuestaProducto(zapato, ficha, rangos, base, texto);
    } catch (e) {
      // Sin detalles ni mensajes del cliente en el registro.
      this.logger.error(`Consulta de WhatsApp: ${(e as Error).message}`);
      return 'Tuvimos un problema para consultar las existencias. Intenta de nuevo en un momento o visítanos en tienda.';
    }
  }
}
