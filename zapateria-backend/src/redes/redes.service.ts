import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Destino,
  EstadoPublicacion,
  Publicacion,
} from '../entities/publicacion.entity';
import { Inventario } from '../entities/inventario.entity';
import { Zapato } from '../entities/zapato.entity';
import { graph } from './graph';
import { copiaCuadrada, nombreFoto } from './imagenes';
import { armarFicha } from '../publicacion/ficha';

const MAX_FOTOS = 10;
const MAX_TEXTO = 2200;

export function redesDisponibles(env: NodeJS.ProcessEnv = process.env) {
  const base = !!(env.META_PAGE_ID && env.META_PAGE_TOKEN && env.PUBLIC_URL);
  return { facebook: base, instagram: base && !!env.META_IG_USER_ID };
}

/** Número al que escriben los clientes: el público, o el del bot de Twilio. Solo dígitos; null si no hay. */
export const numeroWhatsApp = (env: NodeJS.ProcessEnv = process.env) => {
  const d = (env.WHATSAPP_PUBLICO || env.TWILIO_WHATSAPP_FROM || '').replace(
    /\D/g,
    '',
  );
  return d.length >= 10 ? d : null;
};

/** Línea final para que pregunten por WhatsApp. En Instagram el enlace no se toca: va el número. */
export const lineaWhatsApp = (
  modelo: string | undefined,
  destino: Destino,
  numero = numeroWhatsApp(),
) => {
  if (!numero) return '';
  const m = modelo?.trim();
  if (destino === 'instagram') {
    return `\n\n💬 Pregunta por WhatsApp: +${numero}${m ? ` (escribe el modelo ${m})` : ''}`;
  }
  const texto = encodeURIComponent(
    m ? `Hola, me interesa el modelo ${m}` : 'Hola, me interesa un modelo',
  );
  return `\n\n💬 Pregunta por WhatsApp 👉 https://wa.me/${numero}?text=${texto}`;
};

export const textoAnuncio = (
  p: Pick<Publicacion, 'titulo' | 'precio' | 'descripcion'>,
  variosPrecios = false,
  whatsapp = '',
) =>
  `${p.titulo}\n${variosPrecios ? 'Desde ' : ''}$${p.precio}\n\n${p.descripcion}`.slice(
    0,
    MAX_TEXTO - whatsapp.length,
  ) + whatsapp;

/** "Desde $X" cuando las tallas disponibles tienen precios distintos. */
const hayVariosPrecios = (zapato: Zapato | null, filas: Inventario[]) =>
  !!zapato &&
  armarFicha(
    filas.map((f) => ({ talla: f.talla, cantidad: f.cantidad })),
    zapato.precioRangos ?? [],
    Number(zapato.precioPublico),
  ).precios.length > 1;

const urlPublica = (archivo: string) =>
  `${(process.env.PUBLIC_URL ?? '').replace(/\/+$/, '')}/uploads/zapatos/${archivo}`;

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface ResultadoRed {
  destino: Destino;
  ok: boolean;
  url?: string;
  error?: string;
}

/** Publica un anuncio revisado en la Página de Facebook y el Instagram de la zapatería. */
@Injectable()
export class RedesService {
  private readonly enCurso = new Set<string>();

  constructor(
    @InjectRepository(Publicacion)
    private publicaciones: Repository<Publicacion>,
    @InjectRepository(Zapato) private zapatos: Repository<Zapato>,
    @InjectRepository(Inventario) private inventario: Repository<Inventario>,
  ) {}

  async publicar(
    id: string,
    destinos: Destino[],
    repetir = false,
    { programada = false } = {},
  ) {
    const p = await this.publicaciones.findOne({ where: { id } });
    if (!p) throw new NotFoundException('Publicación no encontrada');
    // La publicación programada decide aparte qué borradores pueden salir.
    if (p.estado === EstadoPublicacion.BORRADOR && !programada) {
      throw new BadRequestException(
        'Primero revisa el anuncio y marca "Ya lo revisé"',
      );
    }
    const disponibles = redesDisponibles();
    if (destinos.some((d) => !disponibles[d])) {
      throw new ServiceUnavailableException(
        'Facebook e Instagram no están configurados en el servidor',
      );
    }
    const { zapato, filas } = await this.datosZapato(p.zapatoId);
    if (!zapato) throw new NotFoundException('Zapato no encontrado');
    const varios = hayVariosPrecios(zapato, filas);
    if (!filas.some((f) => f.cantidad > 0)) {
      throw new BadRequestException('Este calzado no tiene existencias');
    }
    const fotos = [
      ...new Set([zapato.foto, ...(zapato.fotos ?? [])].filter(Boolean)),
    ].slice(0, MAX_FOTOS);
    if (!fotos.length)
      throw new BadRequestException('El calzado no tiene fotos');

    // Un doble toque no debe publicar dos veces.
    if (this.enCurso.has(id))
      throw new ConflictException('Ya se está publicando este anuncio');
    this.enCurso.add(id);
    try {
      const resultados: ResultadoRed[] = [];
      for (const destino of [...new Set(destinos)]) {
        if (p.redes?.[destino] && !repetir) {
          resultados.push({
            destino,
            ok: false,
            error: 'Ya estaba publicado ahí',
          });
          continue;
        }
        try {
          const r =
            destino === 'facebook'
              ? await this.enFacebook(
                  fotos,
                  this.texto(p, varios, zapato, 'facebook'),
                )
              : await this.enInstagram(
                  fotos,
                  this.texto(p, varios, zapato, 'instagram'),
                );
          p.redes = {
            ...p.redes,
            [destino]: { ...r, fecha: new Date().toISOString() },
          };
          // Se guarda enseguida: si la otra red falla, esta no se repite.
          await this.publicaciones.update(id, { redes: p.redes });
          resultados.push({ destino, ok: true, url: r.url });
        } catch (e) {
          resultados.push({ destino, ok: false, error: (e as Error).message });
        }
      }
      return { resultados, redes: p.redes ?? {} };
    } finally {
      this.enCurso.delete(id);
    }
  }

  /**
   * Lleva el texto actual del anuncio a lo ya publicado. Instagram no permite editar el
   * texto por la API: ahí hay que bajar y volver a publicar.
   */
  async actualizarTexto(id: string) {
    const p = await this.buscar(id);
    const facebook = p.redes?.facebook;
    if (!facebook) {
      throw new BadRequestException(
        'Solo Facebook permite editar. En Instagram hay que bajar la publicación y volver a publicar.',
      );
    }
    const { zapato, filas } = await this.datosZapato(p.zapatoId);
    await graph(facebook.id, {
      message: this.texto(
        p,
        hayVariosPrecios(zapato, filas),
        zapato,
        'facebook',
      ),
    });
    return { ok: true, redes: p.redes };
  }

  /** Borra la publicación de la red. Sirve aunque el anuncio haya cambiado de estado. */
  async bajar(id: string, destino: Destino) {
    const p = await this.buscar(id);
    const publicado = p.redes?.[destino];
    if (!publicado) throw new BadRequestException('No está publicado ahí');
    try {
      await graph(publicado.id, {}, 'DELETE');
    } catch (e) {
      // Si ya la habían borrado desde la red, solo queda quitar la marca.
      if (!/does not exist|no existe/i.test((e as Error).message)) throw e;
    }
    const redes = { ...p.redes };
    delete redes[destino];
    await this.publicaciones.update(id, { redes });
    return { ok: true, redes };
  }

  private async datosZapato(zapatoId: string) {
    const zapato = await this.zapatos.findOne({
      where: { id: zapatoId },
      relations: ['precioRangos'],
    });
    const filas = await this.inventario.find({ where: { zapatoId } });
    return { zapato, filas };
  }

  private texto(
    p: Pick<Publicacion, 'titulo' | 'precio' | 'descripcion'>,
    varios: boolean,
    zapato: Zapato | null,
    destino: Destino,
  ) {
    return textoAnuncio(p, varios, lineaWhatsApp(zapato?.modelo, destino));
  }

  private async buscar(id: string) {
    const p = await this.publicaciones.findOne({ where: { id } });
    if (!p) throw new NotFoundException('Publicación no encontrada');
    return p;
  }

  private async enFacebook(fotos: string[], texto: string) {
    const pagina = process.env.META_PAGE_ID!;
    const adjuntos: Record<string, string> = {};
    for (const [i, foto] of fotos.entries()) {
      const subida = await graph(`${pagina}/photos`, {
        url: urlPublica(nombreFoto(foto)),
        published: 'false',
      });
      adjuntos[`attached_media[${i}]`] = JSON.stringify({
        media_fbid: subida.id,
      });
    }
    const post = await graph(`${pagina}/feed`, { message: texto, ...adjuntos });
    return { id: post.id, url: await this.enlace(post.id, 'permalink_url') };
  }

  private async enInstagram(fotos: string[], texto: string) {
    const ig = process.env.META_IG_USER_ID!;
    const urls: string[] = [];
    for (const f of fotos) urls.push(urlPublica(await copiaCuadrada(f)));

    let contenedor: string;
    if (urls.length === 1) {
      contenedor = (
        await graph(`${ig}/media`, { image_url: urls[0], caption: texto })
      ).id;
    } else {
      const hijos: string[] = [];
      for (const u of urls) {
        hijos.push(
          (
            await graph(`${ig}/media`, {
              image_url: u,
              is_carousel_item: 'true',
            })
          ).id,
        );
      }
      contenedor = (
        await graph(`${ig}/media`, {
          media_type: 'CAROUSEL',
          children: hijos.join(','),
          caption: texto,
        })
      ).id;
    }
    await this.esperarListo(contenedor);
    const media = await graph(`${ig}/media_publish`, {
      creation_id: contenedor,
    });
    return { id: media.id, url: await this.enlace(media.id, 'permalink') };
  }

  private async esperarListo(contenedor: string) {
    for (let i = 0; i < 20; i++) {
      const e = await graph<{ status_code?: string }>(
        contenedor,
        { fields: 'status_code' },
        'GET',
      );
      if (e.status_code === 'FINISHED') return;
      if (e.status_code === 'ERROR') break;
      await esperar(2000);
    }
    throw new BadRequestException(
      'Instagram no terminó de procesar las fotos. Intenta de nuevo.',
    );
  }

  /** Si no se obtiene el enlace, la publicación ya está hecha: no es un fallo. */
  private async enlace(id: string, campo: 'permalink' | 'permalink_url') {
    try {
      const r = await graph<Record<string, string>>(
        id,
        { fields: campo },
        'GET',
      );
      return r[campo] ?? '';
    } catch {
      return '';
    }
  }
}
