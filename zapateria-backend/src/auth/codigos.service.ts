import { Injectable, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomInt, timingSafeEqual } from 'crypto';
import { LessThan, Repository } from 'typeorm';
import { CorreoService } from '../correo/correo.service';
import { escapar, marco } from '../correo/plantillas';
import { CodigoAcceso } from '../entities/codigo-acceso.entity';
import { hashToken } from './cripto';
import { Intentos } from './intentos';

export const VIGENCIA_CODIGO_MS = 10 * 60 * 1000;
const MAX_INTENTOS = 5;

type Proposito = 'acceso' | 'recuperar';

const huellaCodigo = (id: string, codigo: string) =>
  hashToken(`${id}:${codigo}`);

@Injectable()
export class CodigosService {
  constructor(
    @InjectRepository(CodigoAcceso) private codigos: Repository<CodigoAcceso>,
    private readonly correo: CorreoService,
    private readonly intentos: Intentos,
  ) {}

  activo(): boolean {
    return this.correo.configurado();
  }

  /** Genera un código, lo manda al dueño y devuelve el identificador del desafío. */
  /** Genera un código, lo manda al dueño y devuelve el identificador del desafío. */
  async enviar(
    nombre: string,
    plataforma: string,
    ip: string,
    proposito: Proposito = 'acceso',
    persona?: { cuentaId: string; correo: string },
  ) {
    // Tope de correos: nadie puede llenar el buzón ni gastar el plan.
    this.intentos.revisar(`envio:${ip}`);
    this.intentos.revisar('envio:*', 20);
    this.intentos.fallo(`envio:${ip}`);
    this.intentos.fallo('envio:*');

    await this.codigos.delete({ expira: LessThan(new Date()) });
    const codigo = String(randomInt(0, 1000000)).padStart(6, '0');
    const fila = await this.codigos.save(
      this.codigos.create({
        codigoHash: '',
        proposito,
        cuentaId: persona?.cuentaId ?? null,
        nombre,
        plataforma,
        expira: new Date(Date.now() + VIGENCIA_CODIGO_MS),
      }),
    );
    await this.codigos.update(fila.id, {
      codigoHash: huellaCodigo(fila.id, codigo),
    });
    const [asunto, motivo] =
      proposito === 'acceso'
        ? [
            `Código para entrar: ${codigo}`,
            `Un equipo quiere entrar a la zapatería: <b>${escapar(nombre)}</b> (${escapar(plataforma)}).`,
          ]
        : [
            `Código para cambiar una clave: ${codigo}`,
            `Alguien pidió cambiar <b>${nombre === 'dueno' ? 'la clave del dueño' : 'la contraseña de la tienda'}</b>.`,
          ];
    const para = persona?.correo ?? process.env.CORREO_DUENO ?? '';
    await this.correo.enviar(
      para,
      asunto,
      marco(
        'Código de verificación',
        `<p>${motivo}</p>
<p style="font-size:32px;letter-spacing:6px"><b>${codigo}</b></p>
<p>Vence en 10 minutos. Si no fuiste tú, no compartas el código.</p>`,
      ),
    );
    return {
      requiereCodigo: true,
      desafio: fila.id,
      correo: this.correo.destinoOculto(para),
    };
  }

  async verificar(
    desafio: string,
    codigo: string,
    proposito: Proposito = 'acceso',
  ) {
    const fila = await this.codigos.findOne({ where: { id: desafio } });
    if (
      !fila ||
      fila.proposito !== proposito ||
      fila.usado ||
      fila.expira <= new Date()
    ) {
      throw new ForbiddenException(
        'El código venció. Vuelve a escribir tu contraseña.',
      );
    }
    // El intento se cuenta en la base antes de comparar: pedir en paralelo no ayuda.
    const contado = await this.codigos
      .createQueryBuilder()
      .update()
      .set({ intentos: () => 'intentos + 1' })
      .where('id = :id AND intentos < :max', { id: fila.id, max: MAX_INTENTOS })
      .execute();
    if (!contado.affected) {
      throw new ForbiddenException(
        'Demasiados intentos. Pide un código nuevo.',
      );
    }
    const a = Buffer.from(huellaCodigo(fila.id, codigo));
    const b = Buffer.from(fila.codigoHash);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new ForbiddenException('Código incorrecto');
    }
    const gastado = await this.codigos.update(
      { id: fila.id, usado: false },
      { usado: true },
    );
    if (!gastado.affected) throw new ForbiddenException('Ese código ya se usó');
    return {
      nombre: fila.nombre,
      plataforma: fila.plataforma,
      cuentaId: fila.cuentaId,
    };
  }
}
