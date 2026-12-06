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
      gsap
        .timeline({ defaults: { ease: "none" }, scrollTrigger: pin(".portada", "150%") })
        .fromTo(".portada .bota", { y: "34vh", scale: 0.5, rotate: -10, opacity: 0 }, { y: 0, scale: 1, rotate: 0, opacity: 1, duration: 1 }, 0)
        .fromTo(".portada .fondo", { scale: 1.3 }, { scale: 1, duration: 1.4 }, 0)
        .fromTo(".titulo-gigante", { scale: 1.3, opacity: 0.2 }, { scale: 1, opacity: 1, duration: 1 }, 0)
        .to(".puerta.izq", { xPercent: -102, duration: 0.8 }, 0.1)
        .to(".puerta.der", { xPercent: 102, duration: 0.8 }, 0.1)
        .to(".pista", { opacity: 0, duration: 0.2 }, 0)
        .fromTo(".subtitulo", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.4 }, 0.9);

      /* 2. Anatomía: la bota se carga de energía, estalla en piezas, se inspecciona y se arma de nuevo */
      const ancho = window.innerWidth;
      const lado = ancho < 640 ? 21 : 30; // vw que se aleja el cordón
      const armada = { cuerpo: "-3vh", suela: "14vh", agujetas: "-6vh" };
      const chispas = gsap.utils.toArray<HTMLElement>(".chispa");
      const piezas = ".pieza.cuerpo, .pieza.suela, .pieza.agujetas";
      gsap.set(".pieza.cuerpo", { y: armada.cuerpo });
      gsap.set(".pieza.suela", { y: armada.suela });
      gsap.set(".pieza.agujetas", { y: armada.agujetas, x: 0 });

      const ana = gsap.timeline({ defaults: { ease: "power2.inOut" }, scrollTrigger: pin(".anatomia", "460%") });
      // Entrada: la bota completa gira hacia la cámara
      ana
        .fromTo(".anatomia .encabezado", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.5 }, 0)
        .fromTo(".completa", { opacity: 0, scale: 1.3, rotationY: -40, transformPerspective: 1200 }, { opacity: 1, scale: 1, rotationY: 0, duration: 0.7, ease: "power3.out" }, 0.1)
        .to(".halo", { opacity: 0.9, duration: 0.9 }, 0.4)
        // La energía se acumula
        .to(".completa", { rotationY: -22, scale: 1.1, duration: 0.8, ease: "none" }, 0.9)
        .to(".halo", { scale: 1.35, opacity: 1, duration: 0.8 }, 0.9)
        .to(".completa", { keyframes: { x: [0, -6, 6, -5, 5, -3, 3, 0] }, duration: 0.45, ease: "none" }, 1.5)
        // Destello: se oculta la bota entera y aparecen las piezas
        .to(".destello", { opacity: 1, duration: 0.12, ease: "power1.in" }, 1.85)
        .set(".completa", { opacity: 0 }, 1.97)
        .set(piezas, { opacity: 1 }, 1.97)
        .to(".destello", { opacity: 0, duration: 0.5, ease: "power2.out" }, 1.97)
        .fromTo(".onda.o1", { scale: 0.2, opacity: 1 }, { scale: 3.2, opacity: 0, duration: 1.1, ease: "power2.out" }, 1.97)
        .fromTo(".onda.o2", { scale: 0.2, opacity: 0.8 }, { scale: 2.2, opacity: 0, duration: 1.3, ease: "power2.out" }, 2.12)
        // Las piezas salen disparadas con giros en 3D
        .to(".pieza.cuerpo", { y: "-15vh", x: "-3vw", rotation: -7, rotationY: 22, scale: 1.12, duration: 1.2, ease: "power3.out", transformPerspective: 1200 }, 1.97)
        .to(".pieza.suela", { y: "19vh", x: "5vw", rotation: 5, rotationY: -18, scale: 1.1, duration: 1.2, ease: "power3.out", transformPerspective: 1200 }, 1.97)
        .to(".pieza.agujetas", { x: lado + "vw", y: "2vh", rotation: 32, rotationY: 35, scale: 1.2, duration: 1.3, ease: "power3.out", transformPerspective: 1200 }, 1.97)
        .to(".halo", { scale: 1.7, opacity: 0.55, duration: 1.2 }, 1.97);
      // Chispas que salen en todas direcciones
      chispas.forEach((c, i) => {
        const ang = (i / chispas.length) * Math.PI * 2 + gsap.utils.random(-0.25, 0.25);
        const radio = gsap.utils.random(ancho < 640 ? 90 : 160, ancho < 640 ? 230 : 420);
        ana
          .fromTo(c, { x: 0, y: 0, scale: gsap.utils.random(0.8, 1.8), opacity: 1 }, { x: Math.cos(ang) * radio, y: Math.sin(ang) * radio, scale: 0.1, opacity: 0, duration: gsap.utils.random(0.9, 1.5), ease: "power2.out" }, 1.97)
          .set(c, { x: 0, y: 0 }, 2.0 + 1.6);
      });
      // Etiquetas con línea que se dibuja
      [".et-cuerpo", ".et-agujetas", ".et-suela"].forEach((et, i) => {
        const t0 = 3.0 + i * 0.35;
        ana
          .fromTo(et, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.4 }, t0)
          .fromTo(et + " .linea", { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: "power3.out" }, t0);
      });
      // Inspección: una pieza a la vez toma el protagonismo
      const foco = (pieza: string, otras: string, t: number) => {
        ana
          .to(pieza, { scale: "+=0.14", opacity: 1, duration: 0.45 }, t)
          .to(otras, { opacity: 0.3, duration: 0.45 }, t)
          .to(pieza, { scale: "-=0.14", duration: 0.45 }, t + 0.5)
          .to(otras, { opacity: 1, duration: 0.45 }, t + 0.5);
      };
      foco(".pieza.cuerpo", ".pieza.suela, .pieza.agujetas", 4.25);
      foco(".pieza.agujetas", ".pieza.suela, .pieza.cuerpo", 5.35);
      foco(".pieza.suela", ".pieza.cuerpo, .pieza.agujetas", 6.45);
      ana.to(".halo", { scale: 1.3, duration: 3 }, 4.2);
      // Todo vuelve: las piezas giran y se encajan
      ana
        .to(".etiquetas li", { opacity: 0, duration: 0.4 }, 7.6)
        .to(".pieza.cuerpo", { y: armada.cuerpo, x: 0, rotation: 0, rotationY: 0, scale: 1, duration: 0.9, ease: "power3.in" }, 7.7)
        .to(".pieza.suela", { y: armada.suela, x: 0, rotation: 0, rotationY: 0, scale: 1, duration: 0.9, ease: "power3.in" }, 7.7)
        .to(".pieza.agujetas", { x: 0, y: armada.agujetas, rotation: -360 + 0, rotationY: 0, scale: 1, duration: 0.9, ease: "power3.in" }, 7.7)
        .to(".halo", { scale: 1.1, opacity: 1, duration: 0.9 }, 7.7)
        .to(".destello", { opacity: 1, duration: 0.12, ease: "power1.in" }, 8.55)
        .set(piezas, { opacity: 0 }, 8.67)
        .fromTo(".completa", { opacity: 0, scale: 1.16, rotationY: 18 }, { opacity: 1, scale: 1, rotationY: 0, duration: 0.6, ease: "back.out(1.6)" }, 8.67)
        .to(".destello", { opacity: 0, duration: 0.5, ease: "power2.out" }, 8.67)
        .fromTo(".onda.o1", { scale: 0.2, opacity: 1 }, { scale: 3, opacity: 0, duration: 1, ease: "power2.out" }, 8.67)
        .fromTo(".cierre-anatomia", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.5 }, 9.0)
        .to({}, { duration: 0.6 }, 9.5);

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
