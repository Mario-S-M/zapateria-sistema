import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { fechaLarga, whatsappDeTelefonoMx } from '../apartado/reglas';
import type { Cupon } from '../entities/cupon.entity';
import { ConversacionWa } from '../entities/conversacion-wa.entity';
import { credencialesWa } from '../whatsapp/credenciales';
import { enviarContenido } from '../whatsapp/enviar';
import {
  Plantillas,
  PLANTILLA_CUPON,
  PLANTILLA_CUPON_RESTANTE,
} from '../whatsapp/plantillas';
import { CuponesService } from './cupones.service';

export type MotivoCupon = 'apartado_vencido' | 'saldo_restante';

/**
 * Manda por WhatsApp el cupón (imagen del QR + monto + vigencia) con una plantilla aprobada por
 * Meta. Si el envío sale, deja el cupón marcado como notificado. Nunca lanza: devuelve false.
 */
@Injectable()
export class CuponNotificador {
  private readonly logger = new Logger(CuponNotificador.name);
  private readonly plantillas = new Plantillas();

  constructor(
    private readonly cupones: CuponesService,
    private readonly dataSource: DataSource,
  ) {}

  async enviarCupon(cupon: Cupon, motivo: MotivoCupon): Promise<boolean> {
    try {
      const para = whatsappDeTelefonoMx(cupon.clienteTelefono);
      if (!para) return false;
      const cred = await credencialesWa(
        this.dataSource.getRepository(ConversacionWa),
      );
      if (!cred) return false;
      const nombre =
        motivo === 'saldo_restante'
          ? PLANTILLA_CUPON_RESTANTE
          : PLANTILLA_CUPON;
      const sid = await this.plantillas.sidAprobada(
        nombre,
        cred.accountSid,
        cred.token,
      );
      // Genera el QR (PNG) y manda solo el nombre del archivo: la plantilla lleva la base.
      const urlQr = await this.cupones.generarQr(cupon);
      const archivo = decodeURIComponent(
        urlQr.split('?')[0].split('/').pop() ?? '',
      );
      await enviarContenido({
        ...cred,
        para,
        contentSid: sid,
        variables: variablesCupon(cupon, archivo),
      });
      await this.cupones.marcarNotificado(cupon.id);
      this.logger.log(`Cupón ${cupon.codigo} enviado (${motivo})`);
      return true;
    } catch (e) {
      this.logger.warn(
        `Cupón ${cupon.codigo} no se pudo enviar: ${(e as Error).message}`,
      );
      return false;
    }
  }
}

/** Variables de las plantillas de cupón: nombre, monto, vigencia, código y archivo del QR. */
export function variablesCupon(
  cupon: Cupon,
  archivoQr: string,
): Record<string, string> {
  const primer = (cupon.clienteNombre ?? '').trim().split(/\s+/)[0];
  return {
    '1': (primer || 'cliente').slice(0, 40),
    '2': Number(cupon.saldo).toFixed(2),
    '3': fechaLarga(new Date(cupon.vence)),
    '4': cupon.codigo,
    '5': archivoQr,
  };
}
