import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

const VENTANA_MS = 15 * 60 * 1000;

/** Frena adivinar claves: tras demasiados fallos, bloquea 15 minutos. En memoria. */
@Injectable()
export class Intentos {
  private readonly fallos = new Map<string, { n: number; desde: number }>();

  revisar(llave: string, maximo = 5, ahora = Date.now()): void {
    const f = this.fallos.get(llave);
    if (!f) return;
    if (ahora - f.desde >= VENTANA_MS) {
      this.fallos.delete(llave);
      return;
    }
    if (f.n >= maximo) {
      const min = Math.ceil((VENTANA_MS - (ahora - f.desde)) / 60000);
      throw new HttpException(
        `Demasiados intentos. Espera ${min} min.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** Devuelve cuántos fallos van en la ventana. */
  fallo(llave: string, ahora = Date.now()): number {
    const f = this.fallos.get(llave);
    if (!f || ahora - f.desde >= VENTANA_MS) {
      this.fallos.set(llave, { n: 1, desde: ahora });
      return 1;
    }
    return ++f.n;
  }

  exito(llave: string): void {
    this.fallos.delete(llave);
  }
}
