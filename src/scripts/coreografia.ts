// Coreografía del fluido con Motion. La tinta solo sale del puntero: sin puntero el Inicio queda
// quieto y oscuro.
// - Cursor: la tinta sale de un punto que lo sigue con un resorte (sin tirones).
// - Toque (teléfono): una salpicadura pequeña donde se toca.
// - Scroll: mientras la hoja de Proyectos sube, la tinta se drena.
import { animate, cancelFrame, frame, motionValue } from "motion";
import type { Color, Fluido } from "./fluido";

const CLARO: Color = [0.984314, 0.168627, 0.290196], ACENTO: Color = [0.984314, 0.168627, 0.290196]; // #fb2b4a
const K = 0.22, RADIO = 0.0007; // intensidad y tamaño de cada gota de tinta
const mezcla = (t: number, k: number): Color => {
  const a = 0.5 + 0.5 * Math.sin(t * 0.9);
  return [0, 1, 2].map((i) => (CLARO[i] * a + ACENTO[i] * (1 - a)) * k) as Color;
};

export function coreografiar(f: Fluido, root: HTMLElement, nombre: HTMLElement): () => void {
  document.fonts?.ready.then(() => f.paredes());

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    // Sin movimiento: fondo quieto, sin simulación.
    f.dibujar();
    const ro = new ResizeObserver(() => { f.redimensionar(); f.dibujar(); });
    ro.observe(root);
    return () => ro.disconnect();
  }

  // Cursor suavizado: Motion anima x/y hacia el puntero con un resorte.
  const cx = motionValue(-1), cy = motionValue(-1);
  const resorte = { type: "spring", stiffness: 120, damping: 20 } as const;
  let activo = false;
  const enRaiz = (e: PointerEvent) => {
    const r = root.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  const alMover = (e: PointerEvent) => {
    if (e.pointerType === "touch") return; // en teléfono el dedo hace scroll, no pinta
    const [x, y] = enRaiz(e);
    if (!activo) { cx.jump(x); cy.jump(y); activo = true; }
    animate(cx, x, resorte); animate(cy, y, resorte);
  };
  const alTocar = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return;
    const [x, y] = enRaiz(e);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; f.salpicar(x, y, Math.cos(a) * 300, Math.sin(a) * 300, mezcla(i, K), RADIO); }
  };
  addEventListener("pointermove", alMover, { passive: true });
  addEventListener("pointerdown", alTocar, { passive: true });

  // Las paredes se releen cuando algo del texto se mueve: scroll, cambio de tamaño o la fuente web
  // que llega tarde y cambia el ancho de las letras.
  const marcas = [nombre, ...root.querySelectorAll<HTMLElement>(".txt, .idx-r")];
  const firma = () => marcas.map((e) => { const r = e.getBoundingClientRect(); return `${r.x|0},${r.y|0},${r.width|0},${r.height|0}`; }).join(";");
  let px = -1, py = -1, t = 0, firmaPrevia = "";
  const tick = ({ delta }: { delta: number }) => {
    if (document.hidden || scrollY > innerHeight * 1.05) return; // tapado por la hoja o pestaña oculta
    const dt = Math.min(delta, 33) / 1000;
    t += dt;
    if (f.redimensionar()) firmaPrevia = "";
    const ahora = firma();
    if (ahora !== firmaPrevia) { firmaPrevia = ahora; f.paredes(); }
    f.disipacion(0.9 + 4 * Math.min(1, scrollY / innerHeight)); // estela corta; se drena con el scroll
    if (activo) {
      const base = root.getBoundingClientRect(), x = cx.get(), y = cy.get();
      if (px >= 0) {
        const vx = ((x - px) * base.width) / dt, vy = ((y - py) * base.height) / dt;
        if (Math.hypot(vx, vy) > 8) f.salpicar(x, y, vx * 0.7, vy * 0.7, mezcla(t, K), RADIO);
      }
      px = x; py = y;
    }
    f.paso(dt);
    f.dibujar();
  };
  frame.render(tick, true);

  return () => {
    cancelFrame(tick);
    removeEventListener("pointermove", alMover);
    removeEventListener("pointerdown", alTocar);
  };
}
