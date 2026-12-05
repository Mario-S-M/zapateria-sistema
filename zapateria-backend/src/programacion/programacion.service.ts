import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Inventario } from '../entities/inventario.entity';
import { Programacion } from '../entities/programacion.entity';
import {
  Destino,
  EstadoPublicacion,
  Publicacion,
} from '../entities/publicacion.entity';
import { Zapato } from '../entities/zapato.entity';
import { GuardarProgramacionDto } from '../dto/programacion.dto';
import { MovimientosService } from '../movimientos/movimientos.service';
import { armarFicha, Ficha, textoFicha } from '../publicacion/ficha';
import { redesDisponibles, RedesService } from '../redes/redes.service';
import {
  avisoQueRetiene,
  conFichaAlDia,
  proximoTurno,
  turnoActual,
} from './turnos';

const CADA_MS = 5 * 60 * 1000;

interface Candidato {
  publicacion: Publicacion;
  zapato: Zapato;
  ficha: Ficha;
}

/**
 * Publica solo, un anuncio por turno, en la Página de Facebook y en Instagram por la API
 * oficial. Se enciende desde la app; los grupos no se tocan.
 */
@Injectable()
export class ProgramacionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ProgramacionService.name);
  private reloj?: NodeJS.Timeout;
  private trabajando = false;
  /** Lo que falló no se reintenta hasta reiniciar: que no atore la fila. */
  private fallidos = new Set<string>();

  constructor(
    @InjectRepository(Programacion) private ajustes: Repository<Programacion>,
    @InjectRepository(Publicacion)
    private publicaciones: Repository<Publicacion>,
    @InjectRepository(Zapato) private zapatos: Repository<Zapato>,
    @InjectRepository(Inventario) private inventario: Repository<Inventario>,
    private readonly redes: RedesService,
    private readonly movimientos: MovimientosService,
  ) {}

  onModuleInit() {
    this.reloj = setInterval(() => void this.revisar(), CADA_MS);
    this.reloj.unref();
  }

  onModuleDestroy() {
    clearInterval(this.reloj);
  }

  private async leer() {
    return (
      (await this.ajustes.findOne({ where: { id: 1 } })) ??
      this.ajustes.create({
        id: 1,
        activa: false,
        horas: [10, 14, 19],
        incluirSinRevisar: true,
        ultimoTurno: null,
      })
    );
  }

  async estado(ahora = new Date()) {
    const a = await this.leer();
    const { cola, retenidos } = await this.fila(a);
    return {
      activa: a.activa,
      horas: a.horas,
      incluirSinRevisar: a.incluirSinRevisar,
      enCola: cola.length,
      retenidos,
      siguientes: cola.slice(0, 5).map((c) => c.publicacion.titulo),
      proximo: a.activa
        ? (proximoTurno(a.horas, a.ultimoTurno, ahora)?.toISOString() ?? null)
        : null,
      disponible: redesDisponibles().facebook,
    };
  }

  async guardar(dto: GuardarProgramacionDto) {
    const a = await this.leer();
    a.activa = dto.activa;
    a.horas = [...new Set(dto.horas)].sort((x, y) => x - y);
    a.incluirSinRevisar = dto.incluirSinRevisar;
    await this.ajustes.save(a);
    return this.estado();
  }

  /** Lo que puede salir, en orden: primero lo revisado, luego lo que más pares tiene. */
  private async fila(a: Programacion) {
    const [publicaciones, zapatos, inventario] = await Promise.all([
      this.publicaciones.find(),
      this.zapatos.find({ relations: ['categoria', 'precioRangos'] }),
      this.inventario.find({ relations: ['color'] }),
    ]);
    const cola: Candidato[] = [];
    let retenidos = 0;
    for (const p of publicaciones) {
      if (Object.keys(p.redes ?? {}).length || this.fallidos.has(p.id))
        continue;
      const revisada = p.estado === EstadoPublicacion.REVISADA;
      const borrador = p.estado === EstadoPublicacion.BORRADOR;
      if (!revisada && !(borrador && a.incluirSinRevisar)) continue;
      const zapato = zapatos.find((z) => z.id === p.zapatoId);
      if (!zapato || ![zapato.foto, ...(zapato.fotos ?? [])].some(Boolean))
        continue;
      const ficha = armarFicha(
        inventario
          .filter((i) => i.zapatoId === zapato.id)
          .map((i) => ({
            talla: i.talla,
            cantidad: i.cantidad,
            color: i.color?.nombre,
          })),
        zapato.precioRangos ?? [],
        Number(zapato.precioPublico),
      );
      if (!ficha.stock) continue;
      // Sin lista de dudas no lo redactó la IA ni lo revisó nadie.
      const retenido = revisada
        ? p.precio !== ficha.precio
        : !p.porVerificar || avisoQueRetiene(p.porVerificar);
      if (retenido) retenidos++;
      else cola.push({ publicacion: p, zapato, ficha });
    }
    const orden = (c: Candidato) =>
      c.publicacion.estado === EstadoPublicacion.REVISADA ? 0 : 1;
    cola.sort((x, y) => orden(x) - orden(y) || y.ficha.stock - x.ficha.stock);
    return { cola, retenidos };
  }

  /** Atiende el turno de esta hora, si no se ha atendido. */
  async revisar(ahora = new Date()): Promise<boolean> {
    if (this.trabajando) return false;
    this.trabajando = true;
    try {
      const a = await this.leer();
      if (!a.activa || !redesDisponibles().facebook) return false;
      const turno = turnoActual(a.horas, ahora);
      if (!turno || turno === a.ultimoTurno) return false;
      const siguiente = (await this.fila(a)).cola[0];
      if (!siguiente) return false;
      // Se anota antes de publicar: un reinicio a medias no debe publicar dos veces.
      a.ultimoTurno = turno;
      await this.ajustes.save(a);
      await this.publicar(siguiente);
      return true;
    } catch (e) {
      this.logger.error(`Publicación programada: ${(e as Error).message}`);
      return false;
    } finally {
      this.trabajando = false;
    }
  }

  private async publicar({ publicacion, zapato, ficha }: Candidato) {
    const sinRevisar = publicacion.estado === EstadoPublicacion.BORRADOR;
    if (sinRevisar) {
      // Desde que se redactó pudieron venderse tallas.
      await this.publicaciones.update(publicacion.id, {
        precio: ficha.precio,
        descripcion: conFichaAlDia(
          publicacion.descripcion,
          textoFicha(ficha, zapato.categoria?.nombre),
        ),
      });
    }
    const disponibles = redesDisponibles();
    const destinos = (['facebook', 'instagram'] as Destino[]).filter(
      (d) => disponibles[d],
    );
    const { resultados } = await this.redes.publicar(
      publicacion.id,
      destinos,
      false,
      { programada: true },
    );
    const ok = resultados.every((r) => r.ok);
    if (!ok) this.fallidos.add(publicacion.id);
    await this.movimientos.registrar({
      dispositivoId: null,
      dispositivoNombre: 'sistema',
      accion: 'publicación programada',
      recurso: 'publicación',
      recursoId: publicacion.id,
      resumen: `publicación programada: ${publicacion.titulo}`,
      antes: null,
      despues: { sinRevisar, resultados },
      datos: null,
      ok,
      codigo: ok ? 200 : 502,
      ip: null,
    });
  }
}
