"use client";

import { useState } from "react";
import { COLORES, TALLAS, WHATSAPP, enlaceWhatsApp, precioDe } from "@/lib/config";

/** Elige color y talla y arma el mensaje que se manda al bot de WhatsApp. */
export default function Pedido() {
  const [color, setColor] = useState<string>(COLORES[0]);
  const [talla, setTalla] = useState(15);

  return (
    <section className="pedido" id="pedido">
      <div className="pedido-caja">
        <h2>Pide la tuya</h2>
        <p className="pedido-intro">Elige color y talla; te contestamos por WhatsApp con las existencias.</p>

        <fieldset className="opciones">
          <legend>Color</legend>
          <div className="chips">
            {COLORES.map((c) => (
              <button key={c} type="button" className="chip" aria-pressed={c === color} onClick={() => setColor(c)}>
                {c}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="opciones">
          <legend>Talla (MX)</legend>
          <div className="chips tallas">
            {TALLAS.map((t) => (
              <button key={t} type="button" className="chip" aria-pressed={t === talla} onClick={() => setTalla(t)}>
                {t}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="precio" aria-live="polite">
          <span>${precioDe(talla)}</span>
          <small>Precio por par</small>
        </div>

        <table className="tabla-precios">
          <tbody>
            <tr>
              <th>Tallas 13 a 14.5</th>
              <td>$358</td>
            </tr>
            <tr>
              <th>Tallas 15 a 17.5</th>
              <td>$368</td>
            </tr>
            <tr>
              <th>Tallas 18 a 21.5</th>
              <td>$378</td>
            </tr>
          </tbody>
        </table>

        <a className="boton-wa" href={enlaceWhatsApp(color, talla)} target="_blank" rel="noopener noreferrer">
          Pedir por WhatsApp
        </a>
        {WHATSAPP.unirse && (
          <p className="nota-union">
            Primera vez en este chat de pruebas: envía primero «{WHATSAPP.unirse}» y después tu pedido.
          </p>
        )}
      </div>
    </section>
  );
}
