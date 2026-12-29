import { mkdtemp, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import sharp from 'sharp';
import { EstadoPublicacion, Publicacion } from '../entities/publicacion.entity';
import * as graph from './graph';
import { copiaCuadrada, nombreFoto } from './imagenes';
import {
  RedesService,
  lineaWhatsApp,
  numeroWhatsApp,
  redesDisponibles,
  textoAnuncio,
} from './redes.service';

function preparar(extra: Partial<Publicacion> = {}) {
  const p = {
    id: 'p',
    zapatoId: 'z',
    estado: EstadoPublicacion.REVISADA,
    titulo: 'Bota',
    precio: 100,
    descripcion: 'x',
    redes: null,
    ...extra,
  } as Publicacion;
  const update = jest.fn();
  const s = new RedesService(
    { findOne: () => Promise.resolve(p), update } as never,
    {
      findOne: () =>
        Promise.resolve({ id: 'z', foto: 'uploads/zapatos/a.jpg', fotos: [] }),
    } as never,
    { find: () => Promise.resolve([{ cantidad: 1 }]) } as never,
  );
  return { s, p, update };
}

describe('publicar en redes', () => {
  const env = { ...process.env };
  beforeEach(() => {
    Object.assign(process.env, {
      META_PAGE_ID: '1',
      META_PAGE_TOKEN: 'secreto',
      META_IG_USER_ID: '2',
      PUBLIC_URL: 'https://x.com',
    });
  });
  afterEach(() => {
    process.env = { ...env };
    jest.restoreAllMocks();
  });

  it('no publica borradores', async () => {
    const llamada = jest.spyOn(graph, 'graph');
    await expect(
      preparar({ estado: EstadoPublicacion.BORRADOR }).s.publicar('p', [
        'facebook',
      ]),
    ).rejects.toThrow('revisa');
    expect(llamada).not.toHaveBeenCalled();
  });

  it('publica en la Página y guarda el enlace', async () => {
    const llamada = jest
      .spyOn(graph, 'graph')
      .mockImplementation((ruta: string) =>
        Promise.resolve(
          (ruta === '1_9'
            ? { permalink_url: 'https://fb/post' }
            : { id: '1_9' }) as never,
        ),
      );
    const t = preparar();
    const r = await t.s.publicar('p', ['facebook']);
    expect(r.resultados[0]).toEqual({
      destino: 'facebook',
      ok: true,
      url: 'https://fb/post',
    });
    expect(llamada).toHaveBeenCalledWith('1/photos', {
      url: 'https://x.com/uploads/zapatos/a.jpg',
      published: 'false',
    });
    expect(t.update).toHaveBeenCalled();
  });

  it('no repite donde ya está publicado, salvo que se pida', async () => {
    const llamada = jest.spyOn(graph, 'graph');
    const t = preparar({
      redes: { facebook: { id: '1', url: '', fecha: '' } },
    });
    const r = await t.s.publicar('p', ['facebook']);
    expect(r.resultados[0].error).toBe('Ya estaba publicado ahí');
    expect(llamada).not.toHaveBeenCalled();
  });

  it('un error de Meta se informa sin guardar nada', async () => {
    jest
      .spyOn(graph, 'graph')
      .mockRejectedValue(new Error('Meta: sin permiso'));
    const t = preparar();
    const r = await t.s.publicar('p', ['facebook']);
    expect(r.resultados[0]).toMatchObject({
      ok: false,
      error: 'Meta: sin permiso',
    });
    expect(t.update).not.toHaveBeenCalled();
  });

  it('baja la publicación y quita solo esa marca', async () => {
    const llamada = jest.spyOn(graph, 'graph').mockResolvedValue({ id: 'x' });
    const t = preparar({
      redes: {
        facebook: { id: '1_9', url: '', fecha: '' },
        instagram: { id: '77', url: '', fecha: '' },
      },
    });
    const r = await t.s.bajar('p', 'facebook');
    expect(llamada).toHaveBeenCalledWith('1_9', {}, 'DELETE');
    expect(Object.keys(r.redes)).toEqual(['instagram']);
  });

  it('si Meta no deja borrar, la marca se conserva', async () => {
    jest
      .spyOn(graph, 'graph')
      .mockRejectedValue(new Error('Meta: sin permiso'));
    const t = preparar({
      redes: { instagram: { id: '77', url: '', fecha: '' } },
    });
    await expect(t.s.bajar('p', 'instagram')).rejects.toThrow('sin permiso');
    expect(t.update).not.toHaveBeenCalled();
  });

  it('actualiza el texto en Facebook; en Instagram no se puede', async () => {
    const llamada = jest.spyOn(graph, 'graph').mockResolvedValue({ id: 'x' });
    await preparar({
      redes: { facebook: { id: '1_9', url: '', fecha: '' } },
    }).s.actualizarTexto('p');
    expect(llamada).toHaveBeenCalledWith('1_9', { message: 'Bota\n$100\n\nx' });
    await expect(
      preparar({
        redes: { instagram: { id: '7', url: '', fecha: '' } },
      }).s.actualizarTexto('p'),
    ).rejects.toThrow('Instagram');
  });

  it('sin configuración no hay destinos', () => {
    expect(redesDisponibles({})).toEqual({ facebook: false, instagram: false });
  });

  it('hace la copia cuadrada para Instagram sin salirse de la carpeta', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ig-'));
    await writeFile(
      join(dir, 'alta.jpg'),
      await sharp({
        create: { width: 300, height: 800, channels: 3, background: '#000' },
      })
        .jpeg()
        .toBuffer(),
    );
    const copia = await copiaCuadrada('uploads/zapatos/alta.jpg', dir);
    const meta = await sharp(join(dir, copia)).metadata();
    expect([meta.width, meta.height]).toEqual([1080, 1080]);
    expect(nombreFoto('../../etc/passwd')).toBe('passwd');
  });
});

describe('línea de WhatsApp en los anuncios', () => {
  const p = { titulo: 'Bota', precio: 500, descripcion: 'Linda' } as never;

  it('Facebook lleva enlace wa.me con el modelo; Instagram, el número', () => {
    const fb = lineaWhatsApp('1200', 'facebook', '19787881580');
    expect(fb).toContain('https://wa.me/19787881580?text=');
    expect(decodeURIComponent(fb)).toContain('modelo 1200');
    const ig = lineaWhatsApp('1200', 'instagram', '19787881580');
    expect(ig).toContain('+19787881580');
    expect(ig).not.toContain('wa.me');
  });

  it('sin número configurado no agrega nada', () => {
    expect(lineaWhatsApp('1200', 'facebook', null)).toBe('');
    expect(numeroWhatsApp({} as never)).toBeNull();
    expect(
      numeroWhatsApp({ WHATSAPP_PUBLICO: '+1 (978) 788-1580' } as never),
    ).toBe('19787881580');
  });

  it('el límite de largo nunca corta la línea de WhatsApp', () => {
    const largo = { ...(p as object), descripcion: 'x'.repeat(5000) } as never;
    const linea = lineaWhatsApp('1', 'facebook', '19787881580');
    const t = textoAnuncio(largo, false, linea);
    expect(t.length).toBeLessThanOrEqual(2200);
    expect(t.endsWith(linea)).toBe(true);
  });
});
