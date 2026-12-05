import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { MoreThan, Repository } from 'typeorm';
import { CorreoService } from '../correo/correo.service';
import { Aviso } from '../entities/aviso.entity';
import { Grupo } from '../entities/grupo.entity';
import { Inventario } from '../entities/inventario.entity';
import { Publicacion } from '../entities/publicacion.entity';
import { Zapato } from '../entities/zapato.entity';
import { armarFicha } from '../publicacion/ficha';
import { GruposService } from './grupos.service';
import { correoAviso, DatosAviso, paginaAviso, paginaMensaje } from './paginas';
import { Compartido, elegir, tocaAvisar } from './ritmo';

const CADA_MS = 5 * 60 * 1000;
const VIGENCIA_MS = 48 * 60 * 60 * 1000;

/**
 * Avisa por correo cuándo toca compartir y en qué grupo. Compartir lo hace una persona.
 * Se activa con AVISOS_GRUPOS=true.
 */
@Injectable()
export class AvisosService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AvisosService.name);
  private reloj?: NodeJS.Timeout;
  private trabajando = false;

  constructor(
    @InjectRepository(Aviso) private avisos: Repository<Aviso>,
    @InjectRepository(Grupo) private grupos: Repository<Grupo>,
    @InjectRepository(Publicacion)
    private publicaciones: Repository<Publicacion>,
    @InjectRepository(Zapato) private zapatos: Repository<Zapato>,
    @InjectRepository(Inventario) private inventario: Repository<Inventario>,
    private readonly compartir: GruposService,
    private readonly correo: CorreoService,
  ) {}

  onModuleInit() {
    this.reloj = setInterval(() => void this.revisar(), CADA_MS);
    this.reloj.unref();
  }

  onModuleDestroy() {
    clearInterval(this.reloj);
  }

  async revisar(ahora = new Date()): Promise<boolean> {
    if (this.trabajando || process.env.AVISOS_GRUPOS !== 'true') return false;
    if (!this.correo.configurado() || !process.env.PUBLIC_URL) return false;
    this.trabajando = true;
    try {
      const [grupos, publicaciones, avisos, conStock] = await Promise.all([
        this.grupos.find(),
        this.publicaciones.find(),
        this.avisos.find({
          where: {
            createdAt: MoreThan(new Date(ahora.getTime() - VIGENCIA_MS)),
          },
        }),
        this.inventario.find(),
      ]);
      const compartidos: Compartido[] = publicaciones.flatMap((p) =>
        Object.entries(p.grupos ?? {}).map(([grupoId, fecha]) => ({
          publicacionId: p.id,
          grupoId,
          fecha: new Date(fecha),
        })),
      );
      if (!tocaAvisar(compartidos, avisos, ahora)) return false;
      const hay = new Set(
        conStock.filter((i) => i.cantidad > 0).map((i) => i.zapatoId),
      );
      const publicados = publicaciones
        .filter((p) => p.redes?.facebook?.url && hay.has(p.zapatoId))
        .map((p) => ({ id: p.id, fecha: p.redes!.facebook!.fecha }));
      const toca = elegir(grupos, publicados, compartidos, avisos, ahora);
      if (!toca) return false;
      for (const a of avisos.filter((x) => x.estado === 'pendiente')) {
        await this.avisos.update(a.id, { estado: 'vencido' });
      }
      const token = randomBytes(24).toString('base64url');
      const datos = await this.datos(toca.publicacionId, toca.grupoId, token);
      if (!datos) return false;
      await this.correo.enviar(
        process.env.CORREO_AVISOS || process.env.CORREO_DUENO!,
        `Toca compartir en ${datos.grupo}`,
        correoAviso(datos),
      );
      await this.avisos.save(this.avisos.create({ ...toca, token }));
      return true;
    } catch (e) {
      this.logger.error(`Aviso de grupos: ${(e as Error).message}`);
      return false;
    } finally {
      this.trabajando = false;
    }
  }

  private async datos(
    publicacionId: string,
    grupoId: string,
    token: string,
  ): Promise<DatosAviso | null> {
    const [p, grupo] = await Promise.all([
      this.publicaciones.findOne({ where: { id: publicacionId } }),
      this.grupos.findOne({ where: { id: grupoId } }),
    ]);
    const enlace = p?.redes?.facebook?.url;
    if (!p || !grupo || !enlace) return null;
    const zapato = await this.zapatos.findOne({
      where: { id: p.zapatoId },
      relations: ['precioRangos'],
    });
    const filas = await this.inventario.find({
      where: { zapatoId: p.zapatoId },
    });
    const varios =
      !!zapato &&
      armarFicha(
        filas.map((x) => ({ talla: x.talla, cantidad: x.cantidad })),
        zapato.precioRangos ?? [],
        Number(zapato.precioPublico),
      ).precios.length > 1;
    const base = process.env.PUBLIC_URL!.replace(/\/+$/, '');
    return {
      titulo: p.titulo,
      grupo: grupo.nombre,
      grupoUrl: grupo.url,
      publicacionUrl: enlace,
      texto: `${p.titulo}\n${varios ? 'Desde ' : ''}$${p.precio}\n\n${p.descripcion}\n\n${enlace}`,
      responderUrl: `${base}/api/avisos/${token}`,
    };
  }

  private async vigente(token: string, ahora = new Date()) {
    const a = await this.avisos.findOne({ where: { token } });
    const sirve =
      a &&
      (a.estado === 'pendiente' || a.estado === 'vencido') &&
      ahora.getTime() - a.createdAt.getTime() < VIGENCIA_MS;
    return sirve ? a : null;
  }

  async pagina(token: string) {
    const a = await this.vigente(token);
    const datos = a && (await this.datos(a.publicacionId, a.grupoId, token));
    return datos
      ? paginaAviso(datos, token)
      : paginaMensaje('Este aviso ya se respondió o caducó');
  }

  async responder(token: string, compartido: boolean) {
    const a = await this.vigente(token);
    if (!a) return paginaMensaje('Este aviso ya se respondió o caducó');
    if (compartido) {
      await this.compartir.marcar(a.publicacionId, a.grupoId, true);
    }
    await this.avisos.update(a.id, {
      estado: compartido ? 'compartido' : 'saltado',
    });
    return paginaMensaje(
      compartido ? '¡Listo! Quedó anotado' : 'Grupo saltado por hoy',
    );
  }
}
