// Paredes del fluido: pinta sobre negro todo lo que la tinta debe rodear. Canal rojo = pared;
// canal verde = pared con halo (texto y tarjetas: la tinta se apaga antes de llegar). Las letras
// del nombre van solo en rojo: la tinta las toca y dibuja su contorno.
// Las letras del nombre se dibujan con su fuente y posición reales; el texto, línea por línea
// (la tinta corre entre los renglones como agua entre piedras); las tarjetas, como cajas.
const TEXTOS = ".rol, .txt dt, .txt dd, .idx-r h2";
const CAJAS = ".idx-r a";
const MARGEN = 7, RADIO = 10;

export function pintarParedes(ctx: CanvasRenderingContext2D, w: number, h: number, root: HTMLElement) {
  const base = root.getBoundingClientRect();
  const k = w / base.width, ky = h / base.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  ctx.setTransform(k, 0, 0, ky, -base.left * k, -base.top * ky);
  ctx.fillStyle = ctx.strokeStyle = "#fff";

  const caja = (r: DOMRect, m: number, radio: number) => {
    if (!r.width || !r.height) return; // oculto en este tamaño de pantalla
    ctx.beginPath();
    ctx.roundRect(r.left - m, r.top - m, r.width + m * 2, r.height + m * 2, radio);
    ctx.fill();
  };
  root.querySelectorAll<HTMLElement>(CAJAS).forEach((el) => caja(el.getBoundingClientRect(), MARGEN, 16));
  const rango = document.createRange();
  root.querySelectorAll<HTMLElement>(TEXTOS).forEach((el) => {
    rango.selectNodeContents(el); // una caja por renglón, del ancho real del texto
    for (const r of rango.getClientRects()) caja(r, MARGEN, RADIO);
  });

  // Cada letra en su caja real: el centro vertical de la caja de la fuente coincide con el de la caja
  // del span (así reparte CSS el interlineado), y la línea base queda debajo de ese centro.
  ctx.fillStyle = ctx.strokeStyle = "#f00";
  ctx.textBaseline = "alphabetic";
  const nombre = root.querySelector<HTMLElement>("#name")!, nr = nombre.getBoundingClientRect();
  root.querySelectorAll<HTMLElement>("#cara .l").forEach((s) => {
    const c = s.textContent ?? "";
    if (!c.trim()) return;
    // OffsetLeft/Top fijan cada letra en la máscara, aunque el h1 se mueva al hacer scroll.
    let x = 0, y = 0, e: HTMLElement | null = s;
    while (e && e !== nombre) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent as HTMLElement | null; }
    const r = new DOMRect(nr.left + x, nr.top + y, s.offsetWidth, s.offsetHeight), cs = getComputedStyle(s);
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const m = ctx.measureText(c);
    const alto = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
    const linea = r.top + (r.height - alto) / 2 + m.fontBoundingBoxAscent;
    ctx.lineWidth = Math.max(4, parseFloat(cs.fontSize) * 0.08); // aire alrededor de cada letra: la tinta se queda un poco lejos del borde
    ctx.fillText(c, r.left, linea);
    ctx.strokeText(c, r.left, linea);
  });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
