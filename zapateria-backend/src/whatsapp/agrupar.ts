/**
 * Junta los mensajes que un mismo cliente manda casi a la vez, para contestarlos una sola vez.
 *
 * Twilio llama al webhook una vez por mensaje. Cada llamada espera `esperaMs`; si en ese lapso
 * llegó otro mensaje del mismo cliente, esa llamada devuelve `null` (no contesta) y la última
 * responde con todos los textos juntos. Todo vive en memoria y se borra al contestar.
 */
export class AgrupadorMensajes {
  private readonly pendientes = new Map<
    string,
    { textos: string[]; version: number }
  >();

  constructor(private readonly esperaMs: number) {}

  async juntar(clave: string, texto: string): Promise<string | null> {
    const pendiente = this.pendientes.get(clave) ?? { textos: [], version: 0 };
    pendiente.textos.push(texto);
    const mia = ++pendiente.version;
    this.pendientes.set(clave, pendiente);

    if (this.esperaMs > 0) {
      await new Promise((r) => setTimeout(r, this.esperaMs));
    }
    // Llegó otro mensaje después del mío: él contestará por los dos.
    if (pendiente.version !== mia) return null;

    this.pendientes.delete(clave);
    return pendiente.textos.join('\n');
  }
}
