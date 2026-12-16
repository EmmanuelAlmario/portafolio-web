// Tinta coral simulada en la GPU: Navier–Stokes incompresible en 2D (Stable Fluids, Jos Stam 1999).
// Cada paso: vorticidad → divergencia → presión (Jacobi) → resta del gradiente → advección.
// Las paredes (nombre, texto, tarjetas) salen de una máscara: velocidad y tinta 0 dentro, y la
// presión no "ve" a través de ellas (borde de Neumann), así que el fluido las rodea.
import { pintarParedes } from "./paredes";

export type Color = [number, number, number];
export type Fluido = {
  /** x, y en 0..1 del canvas (y hacia abajo); dx, dy en px/s; radio en fracción del alto. */
  salpicar(x: number, y: number, dx: number, dy: number, color: Color, radio?: number): void;
  /** Qué tan rápido se apaga la tinta, por segundo (0,4 vive mucho; 4 se drena enseguida). */
  disipacion(v: number): void;
  paso(dt: number): void;
  dibujar(): void;
  /** Vuelve a leer las paredes del DOM (tras mover o redimensionar el texto). */
  paredes(): void;
  /** true si el canvas cambió de tamaño desde la última llamada (y ya se rehízo todo). */
  redimensionar(): boolean;
};

const VS = `#version 300 es
in vec2 p;uniform vec2 tx;out vec2 vUv,vL,vR,vT,vB;
void main(){vUv=p*.5+.5;vL=vUv-vec2(tx.x,0);vR=vUv+vec2(tx.x,0);vT=vUv+vec2(0,tx.y);vB=vUv-vec2(0,tx.y);gl_Position=vec4(p,0,1);}`;
const CAB = `#version 300 es
precision highp float;precision highp sampler2D;
in vec2 vUv,vL,vR,vT,vB;out vec4 o;uniform sampler2D uMask;
bool pared(vec2 u){return u.x<0.||u.y<0.||u.x>1.||u.y>1.||texture(uMask,u).r>.5;}
`;
const FS = {
  splat: `uniform sampler2D uT;uniform vec2 uP;uniform vec3 uC;uniform float uR,uAsp;
void main(){if(pared(vUv)){o=vec4(0);return;}vec2 d=vUv-uP;d.x*=uAsp;o=vec4(texture(uT,vUv).rgb+exp(-dot(d,d)/uR)*uC,1);}`,
  advect: `uniform sampler2D uV,uS;uniform vec2 uTxSim;uniform float uDt,uDis;
void main(){if(pared(vUv)){o=vec4(0);return;}vec2 c=vUv-uDt*texture(uV,vUv).xy*uTxSim;o=texture(uS,c)/(1.+uDis*uDt);}`,
  curl: `uniform sampler2D uV;
void main(){o=vec4(.5*(texture(uV,vR).y-texture(uV,vL).y-texture(uV,vT).x+texture(uV,vB).x),0,0,1);}`,
  vort: `uniform sampler2D uV,uCurl;uniform float uEps,uDt;
void main(){if(pared(vUv)){o=vec4(0);return;}
float L=texture(uCurl,vL).x,R=texture(uCurl,vR).x,T=texture(uCurl,vT).x,B=texture(uCurl,vB).x,C=texture(uCurl,vUv).x;
vec2 f=.5*vec2(abs(T)-abs(B),abs(R)-abs(L));f/=length(f)+1e-4;f*=uEps*C;f.y*=-1.;
o=vec4(clamp(texture(uV,vUv).xy+f*uDt,-1000.,1000.),0,1);}`,
  div: `uniform sampler2D uV;
void main(){vec2 C=texture(uV,vUv).xy;
float L=pared(vL)?-C.x:texture(uV,vL).x,R=pared(vR)?-C.x:texture(uV,vR).x,T=pared(vT)?-C.y:texture(uV,vT).y,B=pared(vB)?-C.y:texture(uV,vB).y;
o=vec4(.5*(R-L+T-B),0,0,1);}`,
  pres: `uniform sampler2D uP,uDiv;
void main(){float C=texture(uP,vUv).x;
float L=pared(vL)?C:texture(uP,vL).x,R=pared(vR)?C:texture(uP,vR).x,T=pared(vT)?C:texture(uP,vT).x,B=pared(vB)?C:texture(uP,vB).x;
o=vec4(.25*(L+R+T+B-texture(uDiv,vUv).x),0,0,1);}`,
  grad: `uniform sampler2D uP,uV;
void main(){if(pared(vUv)){o=vec4(0);return;}float C=texture(uP,vUv).x;
float L=pared(vL)?C:texture(uP,vL).x,R=pared(vR)?C:texture(uP,vR).x,T=pared(vT)?C:texture(uP,vT).x,B=pared(vB)?C:texture(uP,vB).x;
o=vec4(texture(uV,vUv).xy-.5*vec2(R-L,T-B),0,1);}`,
  escala: `uniform sampler2D uT;uniform float uK;void main(){o=texture(uT,vUv)*uK;}`,
  // Pantalla: tinta con tono suave sobre #15110A, luz desde el gradiente (se lee líquida, no humo plano).
  ver: `uniform sampler2D uD;uniform vec2 uPx;
float b(vec2 u){vec3 c=texture(uD,u).rgb;return max(c.r,max(c.g,c.b));}
void main(){vec3 c=texture(uD,vUv).rgb;
vec3 n=normalize(vec3(b(vL)-b(vR),b(vB)-b(vT),.22));float luz=clamp(dot(n,normalize(vec3(-.35,.5,1.))),0.,1.);
c=1.-exp(-c*1.3);c*=.75+.45*luz;
float h=0.,l=0.;for(int i=0;i<12;i++){float a=float(i)*.5236;vec2 d=vec2(cos(a),sin(a)),e=vec2(cos(a+.26),sin(a+.26));
h+=texture(uMask,vUv+uPx*7.*d).g+texture(uMask,vUv+uPx*15.*e).g;
vec4 m=texture(uMask,vUv+uPx*4.*d);l+=m.r-m.g;}
c*=1.-.8*smoothstep(0.,1.,h/24.);
c*=1.+.9*smoothstep(0.,.5,l/12.);
vec3 col=vec3(21,17,10)/255.+c;
 col*=mix(.78,1.,1.-smoothstep(.35,1.05,length((vUv-.5)*vec2(1.25,1.))));
o=vec4(col,1);}`,
};

type Tex = { tex: WebGLTexture; fb: WebGLFramebuffer; w: number; h: number };
type Doble = { leer: Tex; escribir: Tex; cambiar(): void };

export function iniciarFluido(cv: HTMLCanvasElement, root: HTMLElement): Fluido | null {
  const gl = cv.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false });
  if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) return null;
  const movil = matchMedia("(max-width: 820px)").matches;
  const FILAS = movil ? 96 : 128, TINTA = movil ? 1 / 3 : 1 / 2;

  const sombreador = (tipo: number, src: string) => {
    const s = gl.createShader(tipo)!; gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  const vs = sombreador(gl.VERTEX_SHADER, VS);
  const programa = (fs: string) => {
    const p = gl.createProgram()!;
    gl.attachShader(p, vs); gl.attachShader(p, sombreador(gl.FRAGMENT_SHADER, CAB + fs));
    gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
    const u = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (n: string) => (u.has(n) ? u.get(n)! : (u.set(n, gl.getUniformLocation(p, n)), u.get(n)!)) };
  };
  let P: Record<keyof typeof FS, ReturnType<typeof programa>>;
  try { P = Object.fromEntries(Object.entries(FS).map(([k, v]) => [k, programa(v)])) as typeof P; }
  catch (e) { console.warn("fluido: sin soporte", e); return null; }

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const textura = (w: number, h: number): Tex => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fb, w, h };
  };
  const doble = (w: number, h: number): Doble => {
    const d = { leer: textura(w, h), escribir: textura(w, h), cambiar() { [d.leer, d.escribir] = [d.escribir, d.leer]; } };
    return d;
  };
  const borrar = (t: Tex) => { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); };

  // Máscara de paredes: se pinta en un canvas 2D a la resolución de la tinta y se sube como textura.
  const lienzo = document.createElement("canvas");
  const ctx2d = lienzo.getContext("2d")!;
  const mascara = gl.createTexture()!;

  let vel: Doble, tinta: Doble, pres: Doble, div: Tex, curl: Tex, cssW = 0, cssH = 0, dis = 0.9;
  const medir = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cssW = cv.clientWidth; cssH = cv.clientHeight;
    const w = Math.max(2, Math.round(cssW * dpr)), h = Math.max(2, Math.round(cssH * dpr));
    if (w === cv.width && h === cv.height && vel) return false;
    cv.width = w; cv.height = h;
    const sh = FILAS, sw = Math.max(2, Math.round(FILAS * w / h));
    const dh = Math.max(2, Math.round(h * TINTA)), dw = Math.max(2, Math.round(w * TINTA));
    if (vel) [vel.leer, vel.escribir, tinta.leer, tinta.escribir, pres.leer, pres.escribir, div, curl].forEach(borrar);
    vel = doble(sw, sh); pres = doble(sw, sh); div = textura(sw, sh); curl = textura(sw, sh); tinta = doble(dw, dh);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("framebuffer half-float incompleto");
    lienzo.width = dw; lienzo.height = dh;
    leerParedes();
    return true;
  };
  const leerParedes = () => {
    pintarParedes(ctx2d, lienzo.width, lienzo.height, root);
    gl.bindTexture(gl.TEXTURE_2D, mascara);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, lienzo);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  try { medir(); } catch (e) { console.warn("fluido: sin soporte", e); return null; }

  // Ejecuta un programa sobre `destino`; las texturas se enlazan en orden (la máscara siempre en la 0).
  const pasar = (prog: ReturnType<typeof programa>, destino: Tex | null, tx: [number, number], tex: Record<string, WebGLTexture>, num: Record<string, number | number[]> = {}) => {
    gl.useProgram(prog.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, destino ? destino.fb : null);
    gl.viewport(0, 0, destino ? destino.w : cv.width, destino ? destino.h : cv.height);
    gl.uniform2f(prog.u("tx"), tx[0], tx[1]);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, mascara); gl.uniform1i(prog.u("uMask"), 0);
    let unidad = 1;
    for (const [n, t] of Object.entries(tex)) { gl.activeTexture(gl.TEXTURE0 + unidad); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(prog.u(n), unidad++); }
    for (const [n, v] of Object.entries(num)) Array.isArray(v) ? (v.length === 2 ? gl.uniform2f(prog.u(n), v[0], v[1]) : gl.uniform3f(prog.u(n), v[0], v[1], v[2])) : gl.uniform1f(prog.u(n), v);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const txDe = (t: Tex): [number, number] => [1 / t.w, 1 / t.h];

  return {
    salpicar(x, y, dx, dy, color, radio = 0.0022) {
      const asp = cv.width / cv.height, p = [x, 1 - y];
      const fx = (dx / cssW) * vel.leer.w, fy = (-dy / cssH) * vel.leer.h; // px/s → celdas/s
      pasar(P.splat, vel.escribir, txDe(vel.leer), { uT: vel.leer.tex }, { uP: p, uC: [fx, fy, 0], uR: radio, uAsp: asp }); vel.cambiar();
      pasar(P.splat, tinta.escribir, txDe(tinta.leer), { uT: tinta.leer.tex }, { uP: p, uC: color, uR: radio, uAsp: asp }); tinta.cambiar();
    },
    disipacion(v) { dis = v; },
    paso(dt) {
      const t = txDe(vel.leer);
      pasar(P.curl, curl, t, { uV: vel.leer.tex });
      pasar(P.vort, vel.escribir, t, { uV: vel.leer.tex, uCurl: curl.tex }, { uEps: 28, uDt: dt }); vel.cambiar();
      pasar(P.div, div, t, { uV: vel.leer.tex });
      pasar(P.escala, pres.escribir, t, { uT: pres.leer.tex }, { uK: 0.8 }); pres.cambiar();
      for (let i = 0; i < 20; i++) { pasar(P.pres, pres.escribir, t, { uP: pres.leer.tex, uDiv: div.tex }); pres.cambiar(); }
      pasar(P.grad, vel.escribir, t, { uP: pres.leer.tex, uV: vel.leer.tex }); vel.cambiar();
      pasar(P.advect, vel.escribir, t, { uV: vel.leer.tex, uS: vel.leer.tex }, { uTxSim: t, uDt: dt, uDis: 0.15 }); vel.cambiar();
      pasar(P.advect, tinta.escribir, txDe(tinta.leer), { uV: vel.leer.tex, uS: tinta.leer.tex }, { uTxSim: t, uDt: dt, uDis: dis }); tinta.cambiar();
    },
    dibujar() { pasar(P.ver, null, txDe(tinta.leer), { uD: tinta.leer.tex }, { uPx: [1 / cssW, 1 / cssH] }); },
    paredes: leerParedes,
    redimensionar: medir,
  };
}
