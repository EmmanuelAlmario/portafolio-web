// Cortinas de luz coral (WebGL2): el fondo del Inicio.
// Se dibuja solo mientras `root` está en pantalla, a 30 fps y a media resolución.
const CORTINAS = `
float w=0.;for(int i=0;i<3;i++){float fi=float(i);float xx=q.x*(1.1+fi*.45)+fbm(vec2(q.x*.7+fi*3.,T*.05+fi))*1.7+T*.025*(fi+1.);w+=pow(abs(sin(xx*3.1)),5.)*(1.-fi*.28);}
float fall=pow(1.-uv.y,1.5)*.95+.08;float s=clamp(w*fall*.75+exp(-dm*dm*7.)*.5*fall,0.,1.4);
vec3 c=mix(hx(18.,16.,13.),hx(251.,43.,74.),smoothstep(0.,.7,s));c=mix(c,hx(251.,43.,74.),smoothstep(.7,1.3,s));c+=(h(gl_FragCoord.xy+T)-.5)*.03;o=vec4(c,1);`;
const VS = `#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0,1);}`;
const fs = (body: string) => `#version 300 es
precision highp float;out vec4 o;uniform vec2 R,M;uniform float T;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p=p*2.03+7.1;a*=.5;}return v;}
vec3 hx(float r,float g,float b){return vec3(r,g,b)/255.;}
void main(){vec2 uv=gl_FragCoord.xy/R;vec2 q=vec2(uv.x*R.x/R.y,uv.y);vec2 m=vec2(M.x*R.x/R.y,M.y);float dm=length(q-m);
${body}}`;

export function iniciarVelo(cv: HTMLCanvasElement, root: HTMLElement) {
  const gl = cv.getContext('webgl2', { antialias: false, premultipliedAlpha: false });
  if (!gl) return; // sin WebGL2 queda el fondo sólido del contenedor
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches, SCALE = 0.5;
  const sh = (t: number, s: string) => { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x; };
  const pr = gl.createProgram()!;
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs(CORTINAS))); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const lp = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
  const uR = gl.getUniformLocation(pr, 'R'), uM = gl.getUniformLocation(pr, 'M'), uT = gl.getUniformLocation(pr, 'T');
  const size = () => { cv.width = Math.max(2, cv.clientWidth * SCALE | 0); cv.height = Math.max(2, cv.clientHeight * SCALE | 0); gl.viewport(0, 0, cv.width, cv.height); };
  new ResizeObserver(size).observe(cv); size();

  let mx = .5, my = .5, tmx = .5, tmy = .5, visible = false, last = 0, raf = 0;
  addEventListener('pointermove', (e) => { const r = root.getBoundingClientRect(); tmx = (e.clientX - r.left) / r.width; tmy = 1 - (e.clientY - r.top) / r.height; });
  const t0 = performance.now();
  const draw = (t: number) => { gl.uniform2f(uR, cv.width, cv.height); gl.uniform2f(uM, mx, my); gl.uniform1f(uT, t); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  if (RM) { mx = .75; my = .3; draw(12); return; }
  const fr = (now: number) => {
    raf = requestAnimationFrame(fr);
    if (now - last < 33) return; last = now;
    mx += (tmx - mx) * .08; my += (tmy - my) * .08; draw((now - t0) / 1000);
  };
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting; cancelAnimationFrame(raf); if (visible) raf = requestAnimationFrame(fr);
  }).observe(root);
}
