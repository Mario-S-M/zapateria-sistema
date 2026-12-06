/* eslint-disable @next/next/no-img-element -- las imágenes ya vienen optimizadas en WebP */
import Efectos from "@/components/Efectos";
import Pedido from "@/components/Pedido";
import type { CSSProperties } from "react";
import { COLORES, img } from "@/lib/config";

const COLOR_IMG = ["bota-cafe.webp", "bota-miel.webp", "bota-negro.webp"];
const COLOR_TEX = ["tex-cafe.webp", "tex-miel.webp", "tex-negro.webp"];
const COLOR_ALT = [
  "Karemboo 090 café y beige con detalles naranja",
  "Karemboo 090 miel y caqui con detalles amarillos",
  "Karemboo 090 negro y gris con detalles naranja",
];

export default function Pagina() {
  return (
    <>
      <header className="barra">
        <a className="marca" href="#portada">
          La Prodigiosa
        </a>
        <a className="barra-wa" href="#pedido">
          Pedir
        </a>
      </header>

      <main>
        {/* 1. Portada */}
        <section className="escena portada" id="portada">
          <img className="fondo" src={img("sendero-lejos.webp")} alt="" decoding="async" />
          <h1 className="titulo-gigante" aria-label="Karemboo">
            <span className="tg base" aria-hidden="true">KAREMBOO</span>
            <span className="tg relleno r1" aria-hidden="true" style={{ backgroundImage: `url(${img("sendero-lejos.webp")})` }}>KAREMBOO</span>
            <span className="tg relleno r2" aria-hidden="true" style={{ backgroundImage: `url(${img("tex-cafe.webp")})` }}>KAREMBOO</span>
            <span className="tg relleno r3" aria-hidden="true" style={{ backgroundImage: `url(${img("macro-suela.webp")})` }}>KAREMBOO</span>
          </h1>
          <img
            className="bota"
            src={img("bota-cafe.webp")}
            alt="Bota infantil Karemboo 090 en color café con detalles naranja"
            width={1100}
            height={933}
            fetchPriority="high"
          />
          <p className="subtitulo">
            Botas infantiles para el camino <b>· 090</b>
          </p>
          <div className="pista" aria-hidden="true">
            SCROLL<span></span>
          </div>
          <div className="puerta izq" aria-hidden="true" />
          <div className="puerta der" aria-hidden="true" />
        </section>

        {/* 2. Anatomía */}
        <section className="escena anatomia" id="anatomia">
          <h2 className="encabezado">Por dentro de la bota</h2>
          <div className="armado">
            <div className="halo" />
            <div className="onda o1" />
            <div className="onda o2" />
            <img className="completa" src={img("bota-cafe.webp")} alt="Bota Karemboo 090 completa" loading="lazy" decoding="async" />
            <div className="pieza suela">
              <img src={img("capa-suela.webp")} alt="Suela con tacos" loading="lazy" decoding="async" />
            </div>
            <div className="pieza cuerpo">
              <div className="doble solido">
                <img src={img("capa-cuerpo.webp")} alt="Cuerpo de la bota con malla y costuras" loading="lazy" decoding="async" />
              </div>
              <div className="doble fantasma" aria-hidden="true">
                <img src={img("capa-cuerpo.webp")} alt="" loading="lazy" decoding="async" />
              </div>
              <i className="escaner" />
            </div>
            <div className="pieza agujetas">
              <img src={img("capa-agujetas.webp")} alt="Agujetas" loading="lazy" decoding="async" />
            </div>
            {Array.from({ length: 30 }, (_, i) => (
              <span className="chispa" key={i} />
            ))}
          </div>
          <ul className="etiquetas">
            <li className="et-cuerpo">
              <i className="linea" />
              <em>01</em>
              <b>Cuerpo</b> con costuras reforzadas y ventanas de malla
            </li>
            <li className="et-agujetas">
              <i className="linea" />
              <em>02</em>
              <b>Agujetas</b> con ojillos y tirador trasero para calzarla fácil
            </li>
            <li className="et-suela">
              <i className="linea" />
              <em>03</em>
              <b>Suela</b> gruesa con relieve
            </li>
          </ul>
          <p className="rx-etiqueta" aria-hidden="true">Vista de rayos X</p>
          <p className="cierre-anatomia">Cada detalle, en su lugar.</p>
          <div className="destello" aria-hidden="true" />
        </section>

        {/* 3. Suela y agarre */}
        <section className="escena agarre" id="agarre">
          <img className="macro" src={img("macro-suela.webp")} alt="Detalle de la suela con tacos profundos" loading="lazy" decoding="async" />
          <div className="velo" />
          <div className="frases">
            <p className="frase">
              <span>Suela gruesa</span> con relieve profundo.
            </p>
            <p className="frase">
              <span>Para correr,</span> subir y brincar.
            </p>
            <p className="frase">
              <span>Tallas 13 a 21.5</span> para los más pequeños.
            </p>
          </div>
        </section>

        {/* 4. Tres colores */}
        <section className="escena colores" id="colores">
          <div className="tinte" />
          <h2 className="encabezado">Tres colores</h2>
          <div className="fila">
            {COLORES.map((color, i) => {
              const [principal, resto] = color.split("/");
              return (
                <article className="color-panel" key={color}>
                  <h3 style={{ "--tex": `url(${img(COLOR_TEX[i])})` } as CSSProperties}>
                    {principal}
                    <small>/{resto}</small>
                  </h3>
                  <img src={img(COLOR_IMG[i])} alt={COLOR_ALT[i]} loading="lazy" decoding="async" />
                  <h3 className="frente" aria-hidden="true" style={{ "--tex": `url(${img(COLOR_TEX[i])})` } as CSSProperties}>
                    {principal}
                    <small>/{resto}</small>
                  </h3>
                </article>
              );
            })}
          </div>
          <div className="puntos" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
        </section>

        {/* 5. Sendero */}
        <section className="escena sendero" id="sendero">
          <img className="p-lejos" src={img("sendero-lejos.webp")} alt="" loading="lazy" decoding="async" />
          <img className="p-medio" src={img("sendero-medio.webp")} alt="" loading="lazy" decoding="async" />
          <img className="p-bota" src={img("bota-cafe.webp")} alt="" loading="lazy" decoding="async" />
          <img className="p-cerca" src={img("sendero-cerca.webp")} alt="" loading="lazy" decoding="async" />
          <div className="texto-sendero">
            <h2>Hecha para el camino</h2>
            <p>Tierra, piedras y mucho brinco.</p>
          </div>
        </section>

        {/* 6. Pedido */}
        <Pedido />
      </main>

      <footer className="pie">
        <b>Zapatería La Prodigiosa</b>
        <span>Plan de Ayala 700, Centro histórico de Morelia</span>
      </footer>

      <Efectos />
    </>
  );
}
