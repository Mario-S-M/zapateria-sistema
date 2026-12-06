"use client";

import { useEffect, useRef, useState } from "react";
import { COLORES, MODELO, WHATSAPP, enlaceWhatsApp, img } from "@/lib/config";

type Vista = { imagen: string; acento: string };

const VISTAS: Record<string, Vista> = {
  "Café/Beige": { imagen: "bota-cafe.webp", acento: "#ff7a2a" },
  "Miel/Caqui": { imagen: "bota-miel.webp", acento: "#ffc928" },
  "Negro/Gris": { imagen: "bota-negro.webp", acento: "#ff6a13" },
};

/** Se elige la bota por su foto y el pedido sigue por WhatsApp: ahí se contestan tallas y precios. */
export default function Pedido() {
  const [color, setColor] = useState<string>(COLORES[0]);
  const [copiado, setCopiado] = useState(false);
  const [visible, setVisible] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const vista = VISTAS[color];

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const o = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setVisible(true);
          o.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(WHATSAPP.unirse);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      /* sin permiso del portapapeles: el código queda a la vista */
    }
  };

  return (
    <section className="pedido" id="pedido" style={{ "--acento": vista.acento } as React.CSSProperties}>
      <div className={`pedido-contenedor ${visible ? "visible" : ""}`} ref={caja}>
        <p className="pedido-etiqueta">{MODELO}</p>
        <h2>Elige tu bota</h2>
        <p className="pedido-intro">Toca el color que te gusta. Las tallas y los precios te los decimos por WhatsApp.</p>

        <div className="bota-opciones" role="radiogroup" aria-label="Color de la bota">
          {COLORES.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={c === color}
              aria-label={c}
              className="bota-opcion"
              style={{ "--acento": VISTAS[c].acento } as React.CSSProperties}
              onClick={() => setColor(c)}
            >
              <span className="bota-marco">
                {/* eslint-disable-next-line @next/next/no-img-element -- ya viene optimizada en WebP */}
                <img src={img(VISTAS[c].imagen)} alt="" loading="lazy" decoding="async" />
              </span>
              <span className="bota-nombre">{c.split("/")[0]}</span>
              <span className="bota-visto" aria-hidden="true">
                ✓
              </span>
            </button>
          ))}
        </div>

        <div className="pedido-accion">
          <p className="resumen-linea" aria-live="polite">
            {MODELO} · <b>{color}</b>
          </p>
          <a className="boton-wa" href={enlaceWhatsApp(color)} target="_blank" rel="noopener noreferrer">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor">
              <path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.9L2 22l5.25-1.38A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.18-1.14l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 1 1 6.97 3.85Zm4.5-6.15c-.25-.12-1.46-.72-1.69-.8-.23-.09-.39-.13-.56.12-.16.25-.64.8-.78.97-.14.16-.29.18-.54.06a6.7 6.7 0 0 1-3.3-2.88c-.25-.43.25-.4.72-1.34.08-.16.04-.3-.02-.42-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.41-.56-.42h-.47c-.16 0-.43.06-.65.3-.23.25-.86.84-.86 2.05s.88 2.38 1 2.55c.12.16 1.73 2.64 4.2 3.7 1.56.67 2.17.73 2.95.62.48-.07 1.46-.6 1.67-1.17.2-.58.2-1.08.14-1.18-.06-.1-.23-.16-.48-.28Z" />
            </svg>
            Pedir por WhatsApp
          </a>
          <p className="pedido-pie">Te contestamos con tallas, precios y existencias.</p>

          {WHATSAPP.unirse && (
            <div className="nota-union">
              <p>Primera vez en este chat de pruebas: envía antes este código.</p>
              <button type="button" onClick={copiar} aria-label="Copiar el código para unirse">
                <code>{WHATSAPP.unirse}</code>
                <span>{copiado ? "Copiado" : "Copiar"}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
