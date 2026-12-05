import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { MovimientosService } from '../movimientos/movimientos.service';
import { PublicacionService } from './publicacion.service';
import { RedactorService } from './redactor.service';

const CADA_MS = 15 * 60 * 1000;
const ARRANQUE_MS = 60 * 1000;
const PAUSA_MS = 5000;
const MAX_FALLOS_SEGUIDOS = 3;

/**
 * Prepara borradores con IA mientras queden solicitudes gratuitas en OpenRouter.
 * Se activa con BORRADORES_AUTO=true; IA_RESERVA guarda solicitudes para uso manual.
 * Nunca usa el respaldo de la Mac y nunca publica: solo deja borradores.
 */
@Injectable()
export class BorradoresAutoService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BorradoresAutoService.name);
  private relojes: NodeJS.Timeout[] = [];
  private trabajando = false;
  /** Lo que falló hoy no se reintenta hasta mañana, para no gastar la cuota en ello. */
  private fallidos = new Set<string>();
  private dia = '';
  pausaMs = PAUSA_MS;

  constructor(
    private readonly publicaciones: PublicacionService,
    private readonly redactor: RedactorService,
    private readonly movimientos: MovimientosService,
  ) {}

  onModuleInit() {
    if (process.env.BORRADORES_AUTO !== 'true') return;
    this.relojes = [
      setTimeout(() => void this.revisar(), ARRANQUE_MS),
      setInterval(() => void this.revisar(), CADA_MS),
    ];
    this.relojes.forEach((r) => r.unref());
  }

  onModuleDestroy() {
    this.relojes.forEach(clearTimeout);
  }

  async revisar(ahora = new Date()): Promise<number> {
    if (this.trabajando || process.env.BORRADORES_AUTO !== 'true') return 0;
    this.trabajando = true;
    // La cuota de OpenRouter se renueva por día UTC.
    const hoy = ahora.toISOString().slice(0, 10);
    if (hoy !== this.dia) {
      this.dia = hoy;
      this.fallidos.clear();
    }
    const hechos: string[] = [];
    try {
      const reserva = Number(process.env.IA_RESERVA || 0);
      let seguidos = 0;
      while (seguidos < MAX_FALLOS_SEGUIDOS) {
        if ((await this.redactor.cuota()).restantes <= reserva) break;
        const siguiente = await this.siguiente();
        if (!siguiente) break;
        if (await this.preparar(siguiente.zapatoId, siguiente.nombre)) {
          hechos.push(siguiente.nombre);
          seguidos = 0;
        } else {
          this.fallidos.add(siguiente.zapatoId);
          seguidos++;
        }
        await new Promise((r) => setTimeout(r, this.pausaMs));
      }
      if (hechos.length) await this.anotar(hechos);
    } catch (e) {
      this.logger.error(`Borradores automáticos: ${(e as Error).message}`);
    } finally {
      this.trabajando = false;
    }
    return hechos.length;
  }

  /** El calzado sin anuncio, con foto, que más pares tiene. */
  private async siguiente() {
    return (await this.publicaciones.resumen())
      .filter(
        (z) =>
          !z.publicacion &&
          z.stock > 0 &&
          !this.fallidos.has(z.zapatoId) &&
          z.fotos.some((f) => f.startsWith('uploads/')),
      )
      .sort((a, b) => b.stock - a.stock)[0];
  }

  private async preparar(zapatoId: string, nombre: string) {
    let id: string | undefined;
    try {
      id = (await this.publicaciones.crear(zapatoId)).id;
      await this.publicaciones.generar(id, { soloOpenRouter: true });
      return true;
    } catch (e) {
      this.logger.warn(`Sin borrador de ${nombre}: ${(e as Error).message}`);
      // Un borrador sin texto de la IA no sirve.
      if (id) await this.publicaciones.eliminar(id);
      return false;
    }
  }

  private anotar(nombres: string[]) {
    return this.movimientos.registrar({
      dispositivoId: null,
      dispositivoNombre: 'sistema',
      accion: 'borradores automáticos',
      recurso: 'publicación',
      recursoId: null,
      resumen: `${nombres.length} borradores preparados con IA`,
      antes: null,
      despues: { calzado: nombres },
      datos: null,
      ok: true,
      codigo: 200,
      ip: null,
    });
  }
}
