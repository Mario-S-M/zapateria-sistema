import { access } from 'fs/promises';
import { basename, join } from 'path';
import sharp from 'sharp';

const CARPETA = () => join(process.cwd(), 'uploads', 'zapatos');
const LADO = 1080;

/** Nombre del archivo guardado; nunca se aceptan rutas fuera de uploads/zapatos. */
export const nombreFoto = (foto: string) => basename(foto.split('?')[0]);

/**
 * Instagram exige JPEG entre 4:5 y 1.91:1. Se hace una copia cuadrada con fondo blanco
 * (sin recortar el calzado) y se deja el original intacto.
 */
export async function copiaCuadrada(
  foto: string,
  carpeta = CARPETA(),
): Promise<string> {
  const original = nombreFoto(foto);
  const copia = `ig-${original.replace(/\.\w+$/, '')}.jpg`;
  try {
    await access(join(carpeta, copia));
  } catch {
    await sharp(join(carpeta, original))
      .rotate()
      .resize(LADO, LADO, { fit: 'contain', background: '#ffffff' })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 85 })
      .toFile(join(carpeta, copia));
  }
  return copia;
}
