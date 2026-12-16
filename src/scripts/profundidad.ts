// Depth Text de React Bits (David Haz, reactbits.dev/text-animations/depth-text), portado a TypeScript
// sin React: el texto se apila en capas a distinta profundidad (la extrusión) y todo el bloque se inclina
// hacia el puntero. Se quitaron `float`, `outline` y `gradientDepth`, que el Inicio no usa.
// Cambios respecto al original: el bucle y el resorte del empuje usan Motion (`frame`, `animate`;
// el resorte tiene la misma rigidez y amortiguación que el original: 260 y 17), y las capas se clonan de
// la cara, así llevan las mismas letras y no se desalinean.
import { animate, cancelFrame, frame, motionValue } from "motion";

export type OpcionesProfundidad = {
  capas?: number; // copias apiladas que forman la extrusión (2–64)
  paso?: number; // píxeles entre capa y capa (0–12)
  colorFondo?: string; // color al que se apaga la extrusión hacia atrás
  colorCara?: string;
  inclinacion?: number; // grados: reposo y máximo al seguir el puntero (0–12)
  suavizado?: number; // 0,02–0,35: qué tan rápido alcanza al puntero
  perspectiva?: number; // px (300–2000)
  orbita?: boolean; // vaivén suave cuando el puntero no está
  velocidadOrbita?: number;
  empuje?: number; // 0–1: cuánto se hunde el texto al pasar el puntero encima
  intro?: boolean; // la extrusión crece desde la cara al cargar
  sombra?: boolean;
};

const MAX_CAPAS = 64, INTRO_S = 1.2, PRESION = 0.25;
const acotar = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

const colorCapa = (cara: string, fondo: string, i: number, total: number) => {
  const p = total <= 1 ? 1 : i / total;
  const mezcla = Math.round((1 - p * p) * 72 + 4);
  return `color-mix(in srgb, color-mix(in srgb, ${cara} ${mezcla}%, ${fondo}) 92%, black)`;
};

/** `raiz` es `.depth`; dentro debe haber `.depth__stage > .depth__face` (la cara real, con el texto). */
export function profundidad(raiz: HTMLElement, o: OpcionesProfundidad = {}): () => void {
  const stage = raiz.querySelector<HTMLElement>(".depth__stage")!;
  const cara = stage.querySelector<HTMLElement>(".depth__face")!;
  const capas = acotar(Math.round(o.capas ?? 34), 2, MAX_CAPAS);
  const paso = acotar(o.paso ?? 2.4, 0, 12);
  const inclinacion = acotar(o.inclinacion ?? 7.5, 0, 12);
  const suavizado = acotar(o.suavizado ?? 0.14, 0.02, 0.35);
  const velOrbita = acotar(o.velocidadOrbita ?? 0.35, 0, 2);
  const empuje = acotar(o.empuje ?? 0, 0, 1);
  const colorCara = o.colorCara ?? "currentColor", colorFondo = o.colorFondo ?? "#7c3aed";
  const extension = capas * paso;
  const reducido = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const puntero = matchMedia("(hover: hover) and (pointer: fine)").matches && !reducido;

  raiz.style.setProperty("--depth-persp", `${acotar(o.perspectiva ?? 900, 300, 2000)}px`);
  raiz.style.setProperty("--depth-shadow", o.sombra === false ? "none" : `0 0.18em 0.32em color-mix(in srgb, ${colorFondo} 24%, rgba(0,0,0,.42))`);
  raiz.style.setProperty("--depth-face-shadow", o.sombra === false ? "none" : "0 0.035em 0.07em rgba(0,0,0,.28)");

  // Capas: copias de la cara, de la más lejana a la más cercana, cada una empujada hacia atrás.
  for (let k = 0; k < capas; k++) {
    const i = capas - k;
    const c = cara.cloneNode(true) as HTMLElement;
    c.removeAttribute("id");
    c.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"));
    c.setAttribute("aria-hidden", "true");
    c.classList.replace("depth__face", "depth__layer");
    if (i === capas) c.classList.add("depth__layer--back");
    c.style.color = colorCapa(colorCara, colorFondo, i, capas);
    c.style.transform = `translateZ(calc(var(--depth-grow, 1) * ${(-i * paso).toFixed(2)}px))`;
    stage.insertBefore(c, cara);
  }

  const base = { x: -inclinacion * 0.32, y: inclinacion * 0.42 };
  const actual = { ...base }, meta = { ...base };
  const crece = motionValue(reducido || o.intro === false ? 1 : 0); // 0..1: la extrusión sale de la cara
  const hundido = motionValue(0); // 0..1: empuje por el puntero encima, con resorte
  const aplicar = (t: number) => {
    const hunde = acotar(hundido.get(), -0.25, 1);
    const g = crece.get(), grow = g >= 1 ? 1 : 1 - Math.pow(1 - g, 3);
    stage.style.setProperty("--depth-grow", (grow * (1 - hunde)).toFixed(4));
    stage.style.transform = `rotateX(${actual.x.toFixed(3)}deg) rotateY(${actual.y.toFixed(3)}deg)${hunde ? ` translateZ(${(-hunde * extension).toFixed(2)}px)` : ""}`;
  };
  aplicar(0);
  if (reducido) return () => {};

  if (o.intro !== false) animate(crece, 1, { duration: INTRO_S, ease: "linear" });

  let activo = false, encima = false, presionado = false, visible = true;
  const alMover = (e: PointerEvent) => {
    const r = raiz.getBoundingClientRect();
    if (!r.width || !r.height) return;
    activo = true;
    const x = acotar((e.clientX - (r.left + r.width / 2)) / (r.width * 0.8), -1, 1);
    const y = acotar((e.clientY - (r.top + r.height / 2)) / (r.height * 0.8), -1, 1);
    meta.x = base.x - y * inclinacion;
    meta.y = base.y + x * inclinacion;
  };
  const alSalir = () => { activo = false; meta.x = base.x; meta.y = base.y; };
  const alSalirVentana = (e: PointerEvent) => { if (!e.relatedTarget) alSalir(); };
  const mouse = (e: PointerEvent) => e.pointerType === "mouse" || e.pointerType === "pen";
  const moverEmpuje = () => animate(hundido, empuje > 0 && (encima || presionado) ? Math.min(1, empuje + (presionado ? PRESION : 0)) : 0, { type: "spring", stiffness: 260, damping: 17 });
  const alEntrar = (e: PointerEvent) => { if (mouse(e)) { encima = true; moverEmpuje(); } };
  const alDejar = () => { encima = presionado = false; moverEmpuje(); };
  const alPulsar = () => { presionado = true; moverEmpuje(); };
  const alSoltar = (e: PointerEvent) => { presionado = false; if (!mouse(e)) encima = false; moverEmpuje(); };

  if (puntero) {
    addEventListener("pointermove", alMover, { passive: true });
    addEventListener("pointerout", alSalirVentana);
    addEventListener("blur", alSalir);
  }
  if (empuje > 0) {
    raiz.addEventListener("pointerenter", alEntrar);
    raiz.addEventListener("pointerleave", alDejar);
    raiz.addEventListener("pointerdown", alPulsar);
    raiz.addEventListener("pointerup", alSoltar);
    raiz.addEventListener("pointercancel", alDejar);
  }
  const vigia = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
  vigia.observe(raiz);

  const tick = ({ timestamp }: { timestamp: number }) => {
    if (!visible || document.hidden) return;
    if (o.orbita !== false && (!puntero || !activo)) { // sin puntero: vaivén suave
      const ciclo = (timestamp / 1000) * velOrbita * Math.PI * 2, k = puntero ? 0.18 : 0.55;
      meta.x = base.x + Math.sin(ciclo) * inclinacion * k;
      meta.y = base.y + Math.cos(ciclo * 0.85) * inclinacion * k;
    }
    actual.x += (meta.x - actual.x) * suavizado;
    actual.y += (meta.y - actual.y) * suavizado;
    aplicar(timestamp);
  };
  frame.render(tick, true);

  return () => {
    cancelFrame(tick);
    vigia.disconnect();
    removeEventListener("pointermove", alMover);
    removeEventListener("pointerout", alSalirVentana);
    removeEventListener("blur", alSalir);
    raiz.removeEventListener("pointerenter", alEntrar);
    raiz.removeEventListener("pointerleave", alDejar);
    raiz.removeEventListener("pointerdown", alPulsar);
    raiz.removeEventListener("pointerup", alSoltar);
    raiz.removeEventListener("pointercancel", alDejar);
  };
}
