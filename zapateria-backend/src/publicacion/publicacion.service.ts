import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import {
  CanalPublicacion,
  EstadoPublicacion,
  Publicacion,
} from '../entities/publicacion.entity';
import { Zapato } from '../entities/zapato.entity';
import { Inventario } from '../entities/inventario.entity';
import { UpdatePublicacionDto } from '../dto/publicacion.dto';
import { armarFicha, coloresAjenos, Ficha, textoFicha } from './ficha';
import { RedactorService } from './redactor.service';
import { redesDisponibles } from '../redes/redes.service';
import { leerFotos } from './fotos';
import { historial, proximoReinicio } from './cuota';
import { UsoIa } from '../entities/uso-ia.entity';

const ZAPATO_RELATIONS = [
  'colores',
  'colores.color',
  'categoria',
  'marca',
  'precioRangos',
];

@Injectable()
export class PublicacionService {
  constructor(
    @InjectRepository(Publicacion)
    private publicaciones: Repository<Publicacion>,
    @InjectRepository(Zapato)
    private zapatos: Repository<Zapato>,
    @InjectRepository(Inventario)
    private inventario: Repository<Inventario>,
    private redactor: RedactorService,
    @InjectRepository(UsoIa)
    private usos: Repository<UsoIa>,
  ) {}

  /** Todo el catálogo con su publicación (o null): alimenta el módulo de la app. */
  async resumen() {
    const [zapatos, inventario, publicaciones] = await Promise.all([
      this.zapatos.find({
        relations: ZAPATO_RELATIONS,
        order: { createdAt: 'DESC' },
      }),
      this.inventario.find({ relations: ['color'] }),
      this.publicaciones.find({
        where: { canal: CanalPublicacion.MARKETPLACE },
      }),
    ]);
    return zapatos.map((z) => {
      const ficha = this.ficha(
        z,
        inventario.filter((i) => i.zapatoId === z.id),
      );
      const publicacion =
        publicaciones.find((p) => p.zapatoId === z.id) ?? null;
      return {
        zapatoId: z.id,
        nombre: z.nombre,
        modelo: z.modelo,
        marca: z.marca?.nombre ?? null,
        fotos: [...new Set([z.foto, ...(z.fotos ?? [])].filter(Boolean))],
        ...ficha,
        publicacion,
        alertas: this.alertas(publicacion, ficha),
      };
    });
  }

  /** Cuota gratuita de hoy y lo generado desde la app en los últimos 7 días. */
  async cuota() {
    const ahora = new Date();
    const desde = new Date(ahora.getTime() - 8 * 24 * 60 * 60 * 1000);
    const [cuota, respaldo, usos] = await Promise.all([
      this.redactor.cuota(),
      this.redactor.estadoRespaldo(),
      this.usos.find({ where: { createdAt: MoreThan(desde) } }),
    ]);
    return {
      ...cuota,
      respaldo,
      reinicia: proximoReinicio(ahora).toISOString(),
      historial: historial(usos, ahora),
    };
  }

  async detalle(id: string) {
    const publicacion = await this.buscar(id);
    const { zapato, inventario } = await this.datosZapato(publicacion.zapatoId);
    const ficha = this.ficha(zapato, inventario);
    return {
      ...publicacion,
      zapatoNombre: zapato.nombre,
      fotos: [
        ...new Set([zapato.foto, ...(zapato.fotos ?? [])].filter(Boolean)),
      ],
      ficha,
      colores: this.coloresConStock(zapato, ficha),
      redesDisponibles: redesDisponibles(),
      alertas: this.alertas(publicacion, ficha),
    };
  }

  /** Crea el borrador sin IA; si el zapato ya tiene publicación, la devuelve. */
  async crear(zapatoId: string) {
    const existente = await this.publicaciones.findOne({
      where: { zapatoId, canal: CanalPublicacion.MARKETPLACE },
    });
    if (existente) return this.detalle(existente.id);

    const { zapato, inventario } = await this.datosZapato(zapatoId);
    const ficha = this.ficha(zapato, inventario);
    const guardada = await this.publicaciones.save(
      this.publicaciones.create({
        zapatoId,
        titulo: [zapato.nombre, zapato.marca?.nombre, zapato.modelo]
          .filter(Boolean)
          .join(' ')
          .slice(0, 100),
        descripcion: textoFicha(ficha, zapato.categoria?.nombre),
        precio: ficha.precio,
      }),
    );
    return this.detalle(guardada.id);
  }

  async generar(id: string, opciones: { soloOpenRouter?: boolean } = {}) {
    const publicacion = await this.buscar(id);
    const { zapato, inventario } = await this.datosZapato(publicacion.zapatoId);
    const ficha = this.ficha(zapato, inventario);
    const fotos = await leerFotos([zapato.foto, ...(zapato.fotos ?? [])]);
    const datos = {
      nombre: zapato.nombre,
      modelo: zapato.modelo,
      marca: zapato.marca?.nombre ?? null,
      categoria: zapato.categoria?.nombre ?? null,
      horma: zapato.horma,
      colores: ficha.colores,
      tallas: ficha.tallas,
      // En México el calzado hasta la talla 21.5 es infantil.
      publico: !ficha.tallas.length
        ? null
        : Math.max(...ficha.tallas) < 22
          ? 'infantil'
          : Math.min(...ficha.tallas) >= 22
            ? 'adulto'
            : 'juvenil y adulto',
    };
    const texto = await this.redactor
      .redactar(datos, fotos, opciones)
      .catch(async (e) => {
        await this.usos.save({ ok: false });
        throw e;
      });
    await this.usos.save({ ok: true, origen: texto.origen });
    publicacion.titulo = texto.titulo;
    publicacion.descripcion = [
      texto.descripcion,
      textoFicha(ficha, zapato.categoria?.nombre),
    ]
      .filter(Boolean)
      .join('\n\n');
    publicacion.precio = ficha.precio;
    // Revisión automática: que el texto no prometa colores que no hay.
    const ajenos = ficha.colores.length
      ? coloresAjenos(`${texto.titulo} ${texto.descripcion}`, ficha.colores)
      : [];
    publicacion.porVerificar = [
      ...(ajenos.length
        ? [`El texto menciona ${ajenos.join(', ')}, que no está en existencia`]
        : []),
      ...texto.porVerificar,
    ];
    // Un texto nuevo hay que volver a revisarlo; lo ya publicado sigue publicado.
    if (publicacion.estado === EstadoPublicacion.REVISADA) {
      publicacion.estado = EstadoPublicacion.BORRADOR;
    }
    await this.publicaciones.save(publicacion);
    return { ...(await this.detalle(id)), generadoPor: texto.origen };
  }

  async actualizar(id: string, dto: UpdatePublicacionDto) {
    const publicacion = await this.buscar(id);
    const { url, ...resto } = dto;
    Object.assign(publicacion, resto);
    if (url !== undefined) publicacion.url = url.trim() || null;
    if (
      dto.estado === EstadoPublicacion.PUBLICADA &&
      !publicacion.publicadaEn
    ) {
      publicacion.publicadaEn = new Date();
    }
    await this.publicaciones.save(publicacion);
    return this.detalle(id);
  }

  async eliminar(id: string) {
    await this.publicaciones.remove(await this.buscar(id));
  }

  private async buscar(id: string) {
    const publicacion = await this.publicaciones.findOne({ where: { id } });
    if (!publicacion) throw new NotFoundException('Publicación no encontrada');
    return publicacion;
  }

  private async datosZapato(zapatoId: string) {
    const zapato = await this.zapatos.findOne({
      where: { id: zapatoId },
      relations: ZAPATO_RELATIONS,
    });
    if (!zapato) throw new NotFoundException('Zapato no encontrado');
    const inventario = await this.inventario.find({
      where: { zapatoId },
      relations: ['color'],
    });
    return { zapato, inventario };
  }

  private ficha(zapato: Zapato, inventario: Inventario[]): Ficha {
    return armarFicha(
      inventario.map((i) => ({
        talla: i.talla,
        cantidad: i.cantidad,
        color: i.color?.nombre,
      })),
      zapato.precioRangos ?? [],
      Number(zapato.precioPublico),
    );
  }

  /** Colores del zapato (también los agotados) con su muestra y tallas disponibles. */
  private coloresConStock(zapato: Zapato, ficha: Ficha) {
    const colores = (zapato.colores ?? []).map((zc) => zc.color);
    const lineas = colores.map((c) => ({
      nombre: c.nombre,
      hexadecimal: c.hexadecimal,
      isCombo: c.isCombo,
      primaryColor: c.primaryColor,
      secondaryColor: c.secondaryColor,
      tallas: ficha.porColor.find((p) => p.color === c.nombre)?.tallas ?? [],
    }));
    const sinColor = ficha.porColor.find((p) => p.color === null);
    if (sinColor) {
      lineas.push({
        nombre: 'Sin color asignado',
        hexadecimal: '#BDBDBD',
        isCombo: false,
        primaryColor: '',
        secondaryColor: '',
        tallas: sinColor.tallas,
      });
    }
    return lineas;
  }

  private alertas(publicacion: Publicacion | null, ficha: Ficha): string[] {
    if (!publicacion) return [];
    const alertas: string[] = [];
    if (
      (publicacion.estado === EstadoPublicacion.PUBLICADA ||
        Object.keys(publicacion.redes ?? {}).length > 0) &&
      ficha.stock === 0
    ) {
      alertas.push('Publicado pero sin existencias: pausa el anuncio');
    }
    if (publicacion.precio !== ficha.precio) {
      alertas.push(
        `El precio del anuncio ($${publicacion.precio}) difiere del de la app ($${ficha.precio})`,
      );
    }
    return alertas;
  }
}
