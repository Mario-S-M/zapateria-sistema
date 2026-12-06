"use client";

import { useEffect } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { COLORES } from "@/lib/config";

/** Escenas de scroll. No dibuja nada: anima el HTML que ya llegó renderizado. */
export default function Efectos() {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });
    const raiz = document.documentElement;
    const mm = gsap.matchMedia();

    // Enlaces internos del encabezado (el scroll nativo respeta los pines).
    const enlace = document.querySelector<HTMLAnchorElement>(".barra-wa");
    const alPedir = (e: Event) => {
      e.preventDefault();
      document.getElementById("pedido")?.scrollIntoView({ behavior: "smooth" });
    };
    enlace?.addEventListener("click", alPedir);

    mm.add("(prefers-reduced-motion: reduce)", () => {
      raiz.classList.add("sin-anim");
      return () => raiz.classList.remove("sin-anim");
    });

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const pin = (trigger: string, largo: string, extra: ScrollTrigger.Vars = {}): ScrollTrigger.Vars => ({
        trigger,
        start: "top top",
        end: `+=${largo}`,
        scrub: 0.8,
        pin: true,
        anticipatePin: 1,
        ...extra,
      });

      /* 1. Portada: se abren las puertas y entra la bota */
      gsap.set(".portada .bota", { xPercent: -50, yPercent: -50 });
      gsap
        .timeline({ defaults: { ease: "none" }, scrollTrigger: pin(".portada", "150%") })
        .fromTo(".portada .bota", { y: "34vh", scale: 0.5, rotate: -10, opacity: 0 }, { y: 0, scale: 1, rotate: 0, opacity: 1, duration: 1 }, 0)
        .fromTo(".portada .fondo", { scale: 1.3 }, { scale: 1, duration: 1.4 }, 0)
        .fromTo(".titulo-gigante", { scale: 1.3, opacity: 0.2 }, { scale: 1, opacity: 1, duration: 1 }, 0)
        .to(".puerta.izq", { xPercent: -102, duration: 0.8 }, 0.1)
        .to(".puerta.der", { xPercent: 102, duration: 0.8 }, 0.1)
        .to(".pista", { opacity: 0, duration: 0.2 }, 0)
        .fromTo(".subtitulo", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.4 }, 0.9);

      /* 2. Anatomía: la bota se separa en piezas */
      gsap.set(".armado img", { xPercent: -50, yPercent: -50 });
      const armada = { cuerpo: "-3vh", suela: "14vh", agujetas: "-6vh" };
      gsap
        .timeline({ defaults: { ease: "power1.inOut" }, scrollTrigger: pin(".anatomia", "260%") })
        .fromTo(".anatomia .encabezado", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.4 }, 0)
        .set(".capa.cuerpo", { y: armada.cuerpo }, 0)
        .set(".capa.suela", { y: armada.suela }, 0)
        .set(".capa.agujetas", { y: armada.agujetas, x: 0 }, 0)
        .to(".completa", { opacity: 0, duration: 0.15 }, 0.4)
        .to(".capa.cuerpo, .capa.suela", { opacity: 1, duration: 0.15 }, 0.4)
        .to(".capa.cuerpo", { y: "-15vh", rotate: -3, duration: 0.8 }, 0.6)
        .to(".capa.suela", { y: "26vh", rotate: 2, duration: 0.8 }, 0.6)
        .to(".capa.agujetas", { opacity: 1, x: "30vw", y: "0vh", rotate: 10, duration: 0.8 }, 0.6)
        .to(".et-cuerpo", { opacity: 1, duration: 0.3 }, 1.2)
        .to(".et-agujetas", { opacity: 1, duration: 0.3 }, 1.5)
        .to(".et-suela", { opacity: 1, duration: 0.3 }, 1.8)
        .to(".etiquetas li", { opacity: 0, duration: 0.3 }, 2.6)
        .to(".capa.cuerpo", { y: armada.cuerpo, rotate: 0, duration: 0.7 }, 2.6)
        .to(".capa.suela", { y: armada.suela, rotate: 0, duration: 0.7 }, 2.6)
        .to(".capa.agujetas", { opacity: 0, x: 0, y: armada.agujetas, rotate: 0, duration: 0.7 }, 2.6)
        .to(".completa", { opacity: 1, duration: 0.2 }, 3.2)
        .to(".capa.cuerpo, .capa.suela", { opacity: 0, duration: 0.2 }, 3.2);

      /* 3. Agarre: zoom a la suela y frases una por una */
      const frases = gsap.utils.toArray<HTMLElement>(".frase");
      const agarre = gsap.timeline({ defaults: { ease: "none" }, scrollTrigger: pin(".agarre", "240%") });
      agarre.fromTo(".macro", { scale: 1.05, xPercent: 3 }, { scale: 1.4, xPercent: -5, duration: frases.length * 1.2 }, 0);
      frases.forEach((f, i) => {
        agarre
          .fromTo(f, { opacity: 0, y: 50 }, { opacity: 1, y: 0, duration: 0.5 }, i * 1.2)
          .to(f, { opacity: 0, y: -50, duration: 0.5 }, i * 1.2 + 0.8);
      });

      /* 4. Colores: recorrido horizontal con cambio de tinte */
      const tintes = ["#4a3226", "#6a4d22", "#222833"];
      const puntos = gsap.utils.toArray<HTMLElement>(".puntos i");
      const marcar = (i: number) => puntos.forEach((p, n) => p.classList.toggle("on", n === i));
      marcar(0);
      gsap.set(".colores", { "--tinte": tintes[0] });
      gsap
        .timeline({
          defaults: { ease: "none" },
          scrollTrigger: pin(".colores", "200%", {
            snap: { snapTo: 1 / (COLORES.length - 1), duration: 0.35, ease: "power1.inOut" },
            onUpdate: (s) => marcar(Math.round(s.progress * (COLORES.length - 1))),
          }),
        })
        .to(".fila", { xPercent: -(100 * (COLORES.length - 1)) / COLORES.length, duration: 2 }, 0)
        .to(".colores", { "--tinte": tintes[1], duration: 1 }, 0)
        .to(".colores", { "--tinte": tintes[2], duration: 1 }, 1)
        .fromTo(".color-panel img", { rotate: -6 }, { rotate: 6, duration: 2 }, 0);

      /* 5. Sendero: tres capas de parallax y la bota cruzando */
      gsap.set(".p-bota", { xPercent: -50, yPercent: -50 });
      gsap
        .timeline({ defaults: { ease: "none" }, scrollTrigger: pin(".sendero", "240%") })
        .fromTo(".p-lejos", { xPercent: 0, scale: 1.05 }, { xPercent: -3, scale: 1.18, duration: 2 }, 0)
        .fromTo(".p-medio", { xPercent: 0 }, { xPercent: -8, duration: 2 }, 0)
        .fromTo(".p-cerca", { xPercent: 0 }, { xPercent: -12, duration: 2 }, 0)
        .fromTo(".p-bota", { x: "-75vw", rotate: -4 }, { x: "75vw", rotate: 4, duration: 2 }, 0)
        .to(".p-bota", { y: "-2.5vh", duration: 0.25, repeat: 7, yoyo: true, ease: "sine.inOut" }, 0)
        .fromTo(".texto-sendero", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.5 }, 0)
        .to(".texto-sendero", { opacity: 0, y: -30, duration: 0.4 }, 1.6);

      const refrescar = () => ScrollTrigger.refresh();
      window.addEventListener("load", refrescar);
      return () => window.removeEventListener("load", refrescar);
    });

    return () => {
      enlace?.removeEventListener("click", alPedir);
      mm.revert();
    };
  }, []);

  return null;
}
