/* 404 smoke break. Raw WebGL2, no libraries.
   Every coordinate is a pixel of the original 1672 x 941 artwork ("world" space, y down).
   The guy is one deformable mesh plus a separate smoking arm; smoke is simulated live. */
{
const canvas = document.getElementById('stage'), home = document.getElementById('home');
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
const still = matchMedia('(prefers-reduced-motion: reduce)');
const LIME = [196/255, 202/255, 2/255], BLACK = [.008, .004, .004], BONE = [.91, .84, .83];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const bell = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2) - (((y - cy) / ry) ** 2));
const rand = (a, b) => a + Math.random() * (b - a);
/** eases x[k] toward a target, frame-rate independent */
const ease = (o, k, to, rate, dt) => { o[k] += (to - o[k]) * (1 - Math.exp(-rate * dt)); };

/* ------------------------------------------------------------------ shaders */
const NOISE = `
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
// line boil: the same drawing, re-inked a few times a second
vec2 boil(vec2 p,float seed,float amp){ vec2 q=p/21.+seed*17.3, r=p/6.5+seed*31.7;
  return amp*(vec2(vn(q),vn(q+91.7))-.5)*2. + amp*.45*(vec2(vn(r),vn(r+53.1))-.5)*2.; }`;
const VIEW = `
uniform vec2 uC; uniform vec2 uS; uniform vec2 uCam; const float D=1500.;
vec4 view(vec3 p){ float w=(D-p.z)/D; vec2 q=p.xy-uC; return vec4((q-uCam*(1.-w))*uS,0.,w); }`;
const HEAD = `#version 300 es
precision highp float;`;

const SRC = {
paper: [`${HEAD} in vec2 a; void main(){ gl_Position=vec4(a,0,1); }`,
`${HEAD}${NOISE} uniform float uPx; out vec4 o;
void main(){ vec2 p=gl_FragCoord.xy/uPx; float g=(vn(p*.9)-.5)*.022+(vn(p/90.)-.5)*.022;
  o=vec4(vec3(.882,.0,.035)*(1.+g),1); }`],

mesh: [`${HEAD}${VIEW} in vec3 pos; in vec2 art; uniform vec4 uBox; out vec2 vArt; out vec2 vUv;
void main(){ vArt=art; vUv=(art-uBox.xy)/(uBox.zw-uBox.xy); gl_Position=view(pos); }`,
`${HEAD}${NOISE} in vec2 vArt; in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform sampler2D uTrail; uniform vec4 uBox; uniform vec2 uRes;
uniform int uMode; uniform vec3 uChan; uniform vec3 uInk; uniform float uSeed,uAmp,uScrib,uLine;
uniform vec4 uPupil; uniform float uOpen,uMouth;
const vec3 LIME=vec3(.769,.792,.008), INK=vec3(.008,.004,.004);
void eye(inout vec4 c,vec2 p,vec2 e,vec2 r,vec2 pupil,float pr){
  if(any(greaterThan(abs(p-e),r+2.5))) return;
  float white=smoothstep(.42,.66,min(c.r,min(c.g,c.b)));
  float d=length((p-e-pupil)*vec2(1.,.92)+(vn(p*1.7+uSeed)-.5)*.5);
  vec3 k=mix(c.rgb,INK,smoothstep(pr+.35,pr-.35,d));
  float bow=(p.x-e.x)/r.x, lid=e.y-r.y-1.+(1.-uOpen)*(2.*r.y+1.2)+bow*bow*.9*(1.-uOpen);
  k=mix(k,LIME,smoothstep(.25,-.25,p.y-lid)*step(.02,1.-uOpen));
  k=mix(k,INK,smoothstep(.95,.45,abs(p.y-lid))*step(.02,1.-uOpen));
  c.rgb=mix(c.rgb,k,white);
}
void main(){
  vec2 b=boil(vArt,uSeed,uAmp), uv=vUv+b/(uBox.zw-uBox.xy);
  vec4 t=texture(uTex,uv);
  if(uMode==0){ // the guy: flat colour, premultiplied
    vec2 p=vArt+b; vec4 c=t;
    if(uOpen>=0.){
      eye(c,p,vec2(888.4,104.),vec2(9.6,4.4),uPupil.xy,2.55);
      eye(c,p,vec2(855.4,97.8),vec2(5.8,3.9),uPupil.zw,2.1);
      float m=length((p-vec2(845.5,130.5+uMouth*1.5))/vec2(2.+uMouth*4.5,.4+uMouth*3.6));
      c.rgb=mix(c.rgb,INK*c.a,smoothstep(1.12,.88,m)*step(.03,uMouth));
    }
    o=c; if(o.a<.004) discard; return;
  }
  float a=dot(t.rgb,uChan);
  if(uMode==1){ // numerals: ink that scratches open under the cursor
    float k=clamp(max(texture(uTrail,gl_FragCoord.xy/uRes).r,uScrib),0.,1.);
    if(k>.01){
      vec2 h=vArt+boil(vArt,uSeed+3.,2.2);
      float along=h.x*.52+h.y*.855, across=h.x*.855-h.y*.52;
      across+=(vn(vec2(along/70.,across/40.))-.5)*26.;
      float f=fract(across/11.), row=floor(across/11.);
      float gap=k*(.45+.6*vn(vec2(along/34.,row*7.3)))-.08;
      a*=1.-smoothstep(gap+.07,gap-.07,abs(f-.5)*2.);
    }
  } else if(uMode==2 && uLine>0.){ // fresh strokes under "return home"
    vec2 q=vUv; float wob=(vn(vec2(q.x*9.,uSeed*5.))-.5)*.035;
    for(int i=0;i<2;i++){ float fi=float(i);
      float y=.80+fi*.055-q.x*.03+wob, end=clamp(uLine*1.6-fi*.5,0.,1.)*.86+.06;
      a=max(a,smoothstep(.016,.009,abs(q.y-y))*step(.08,q.x)*step(q.x,end)); }
  }
  o=vec4(uInk*a,a); if(a<.004) discard;
}`],

blob: [`${HEAD}${VIEW} in vec2 a; in vec3 pos; in vec3 shape; in vec3 tint; out vec2 q; out float seed; out vec3 col; out float px;
void main(){ q=a*1.3; seed=shape.z; col=tint; px=min(shape.x,shape.y)*uS.x; gl_Position=view(vec3(pos.xy+a*1.3*shape.xy,pos.z)); }`,
`${HEAD}${NOISE} in vec2 q; in float seed; in vec3 col; in float px; out vec4 o; uniform float uSeed,uRough;
void main(){ float r=length(q), n=(vn(normalize(q+1e-4)*1.6+seed*9.+uSeed*5.)-.5)*uRough;
  float w=fwidth(r)*.8, a=smoothstep(1.+w,1.-w,r+n); if(a<.01) discard; o=vec4(col*a,a); }`]
};

function program([vs, fs]) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}

/** grid over an art box; .pos is rewritten every frame by the rig */
function grid(prog, box, step) {
  const [x0, y0, x1, y1] = box, nx = Math.max(1, Math.round((x1 - x0) / step)), ny = Math.max(1, Math.round((y1 - y0) / step));
  const art = new Float32Array((nx + 1) * (ny + 1) * 2), idx = new Uint16Array(nx * ny * 6);
  let k = 0;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { art[k++] = mix(x0, x1, i / nx); art[k++] = mix(y0, y1, j / ny); }
  k = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + nx + 1; idx.set([a, a + 1, b, b, a + 1, b + 1], k); k += 6;
  }
  const vao = gl.createVertexArray(), pos = new Float32Array(art.length / 2 * 3), pb = gl.createBuffer();
  gl.bindVertexArray(vao);
  const attr = (name, buf, data, n, use) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, use);
    const l = gl.getAttribLocation(prog.p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 0, 0);
  };
  attr('art', gl.createBuffer(), art, 2, gl.STATIC_DRAW); attr('pos', pb, pos, 3, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, art, pos, pb, n: idx.length, box };
}

async function texture(src) {
  const im = new Image(); im.src = src; await im.decode();
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

/* ------------------------------------------------------------------ the rig */
const pose = {
  sway: 0, lean: 0, breath: 0, yaw: 0, pitch: 0, roll: 0, headX: 0, headY: 0, jaw: 0, brow: 0, wind: 0, tap: 0,
  look: 0, lookY: 0, open: 1, mouth: 0, arm: 0, wrist: 0, glow: 0, jolt: 0, joltV: 0
};
const WAIST = [806, 412], NECK = [884, 192], ELBOW = [772, 334], WRIST = [806, 214], LIPS = [844, 131], TIP = [806.5, 127.2];

/** how strongly each part of the body pulls on an artwork point; computed once per vertex */
function weights(x, y) {
  const head = 1 - ss(148, 206, y), hairD = Math.hypot((x - 892) * .92, y - 98), leg = ss(470, 640, y) * (1 - ss(850, 905, y));
  return {
    x, y, head,
    hips: 1 - ss(415, 905, y), up: 1 - ss(385, 440, y),
    chest: bell(x, y, 862, 262, 78, 62), belly: bell(x, y, 815, 372, 60, 40), shoulder: bell(x, y, 870, 212, 120, 42),
    face: head * bell(x, y, 872, 104, 48, 60), hair: ss(46, 112, hairD) * (1 - ss(150, 215, y)),
    nose: head * bell(x, y, 850, 114, 15, 24), fringe: head * bell(x, y, 868, 66, 46, 20), ear: head * bell(x, y, 916, 131, 12, 14),
    ang: Math.atan2(y - 98, x - 892), droop: ss(905, 945, x) * ss(105, 165, y) * (1 - ss(196, 222, y)),
    jaw: ss(129, 134, y) * (1 - ss(148, 158, y)) * (1 - ss(868, 890, x)) * ss(832, 838, x),
    brow: bell(x, y, 886, 88, 15, 5) + bell(x, y, 857, 87, 9, 4),
    cloth: leg * clamp(Math.abs(x - 802) / 120), side: x < 802 ? -1 : 1,
    toe: ss(880, 945, x) * ss(858, 882, y),
    z: 20 + (905 - Math.min(905, y)) * .055 + 34 * bell(x, y, 806, 640, 110, 330) + 22 * bell(x, y, 850, 260, 90, 120)
  };
}
const out = [0, 0, 0];
function bend(w, t) {
  let { x, y } = w; const P = pose;
  // small local moves first
  y += w.jaw * P.jaw * 3.4 - w.brow * P.brow * 3.2;
  x += P.breath * (w.chest * (x - 862) * .045 - w.belly * (x - 815) * .03);
  y -= P.breath * (w.shoulder * 3.4 + w.chest * 1.4 + w.head * 1.6);
  if (w.hair) {
    const gust = P.wind * 13 + Math.sin(t * 1.7 + w.ang * 2) * 1.5 + Math.sin(t * 2.9 + w.ang * 5) * 1.1;
    x += w.hair * gust; y += w.hair * (Math.cos(t * 1.4 + w.ang * 3) * 1.7 - Math.abs(P.wind) * 4 * Math.sin(w.ang) + P.jolt * 5);
  }
  x += w.droop * (Math.sin(t * 1.3 + y * .05) * 2 + P.wind * 5);
  if (w.head) {
    // face slides over the skull, so the head turns instead of sliding flat
    // nearer parts travel further than the cheek, the ear goes the other way, and the far cheek narrows
    x += P.yaw * (w.face * 5.4 + w.nose * 3 + w.fringe * 3.4 - w.ear * 2.2) - w.face * Math.abs(P.yaw) * (x - 872) * .05;
    y += P.pitch * (w.face * 4 + w.nose * 1.8 - w.fringe * 1.4 - w.ear * 2);
    x += w.head * (1 - w.face) * -P.yaw * 1.6;
    const a = P.roll * w.head, c = Math.cos(a), s = Math.sin(a), dx = x - NECK[0], dy = y - NECK[1];
    x = NECK[0] + dx * c - dy * s + P.headX * w.head; y = NECK[1] + dx * s + dy * c + P.headY * w.head;
  }
  if (w.cloth) x += w.cloth * (Math.sin(y * .021 - t * 1.9 + w.side) * 2.3 + P.wind * 9 + w.side * P.breath * .6);
  y -= w.toe * P.tap * 5.5;
  if (w.up) {
    const a = (P.lean + P.jolt * .05) * w.up, c = Math.cos(a), s = Math.sin(a), dx = x - WAIST[0], dy = y - WAIST[1];
    x = WAIST[0] + dx * c - dy * s; y = WAIST[1] + dx * s + dy * c;
  }
  x += P.sway * w.hips; y += Math.abs(P.sway) * .12 * w.hips;
  out[0] = x; out[1] = y; out[2] = w.z + w.head * 12 + w.face * (16 + P.yaw * (x - 872) * -.25);
  return out;
}
const at = (w, t) => bend(w, t).slice();
const wLips = weights(...LIPS), wElbow = weights(...ELBOW), wMouth = weights(840, 132);

/** the smoking arm: solves elbow + wrist so the filter meets the moving lips, then swings clear */
const armRig = { ex: 0, ey: 0, c: 1, s: 0, z: 0, wc: 1, ws: 0 };
function solveArm(t) {
  const e = at(wElbow, t), l = at(wLips, t), r = armRig;
  r.wc = Math.cos(pose.wrist); r.ws = Math.sin(pose.wrist);
  const h = wristed(LIPS[0], LIPS[1], 1), hx = h[0] - ELBOW[0], hy = h[1] - ELBOW[1];
  const from = Math.atan2(hy, hx), len = Math.hypot(hx, hy);
  const u = pose.arm, to = Math.atan2(l[1] - e[1], l[0] - e[0]) - .40 * u, reach = Math.hypot(l[0] - e[0], l[1] - e[1]) * (1 - .05 * u);
  const k = reach / len; r.c = Math.cos(to - from) * k; r.s = Math.sin(to - from) * k;
  r.ex = e[0]; r.ey = e[1]; r.z = l[2] + 4 + 26 * u; r.ez = e[2] + 4;
}
function wristed(x, y, w) {
  const dx = x - WRIST[0], dy = y - WRIST[1], r = armRig;
  return [mix(x, WRIST[0] + dx * r.wc - dy * r.ws, w), mix(y, WRIST[1] + dx * r.ws + dy * r.wc, w)];
}
function armPoint(x, y) {
  const r = armRig, q = wristed(x, y, 1 - ss(198, 232, y)), dx = q[0] - ELBOW[0], dy = q[1] - ELBOW[1];
  return [r.ex + dx * r.c - dy * r.s, r.ey + dx * r.s + dy * r.c, mix(r.ez, r.z, 1 - ss(150, 330, y))];
}

/* ------------------------------------------------------------------ smoke, ink, ash */
const wisps = [], puffs = [], drops = [];
let emitAcc = 0, puffAcc = 0;
const WISP_LIFE = 5.4;
function emitWisp(t, tip) {
  const s = Math.sin(t * 4.1 + .6 * Math.sin(t * .7)), c = Math.cos(t * 4.1);
  wisps.push({ x: tip[0], y: tip[1], z: tip[2], vx: -24 + 13 * s, vy: -20 + 1.2 * c, ex: 0, ey: 0, age: 0, fat: (.8 + .3 * Math.sin(t * 1.1)) * (1 - pose.glow * .75) });
}
function stepSmoke(dt, t, tip, mouth) {
  emitAcc += dt * 30;
  while (emitAcc > 1) { emitAcc--; emitWisp(t - emitAcc / 30, tip); }
  for (const p of wisps) {
    p.age += dt;
    if (ptr.on) {
      const d = Math.hypot(p.x - ptr.x, p.y - ptr.y), f = Math.exp(-((d / 70) ** 2)) * dt * 9;
      p.ex += ptr.vx * f * .5; p.ey += ptr.vy * f * .5;
    }
    p.ex *= Math.exp(-1.6 * dt); p.ey *= Math.exp(-1.6 * dt);
    const calm = Math.exp(-p.age * .1);
    p.x += (p.vx * calm + p.ex + pose.wind * 22) * dt; p.y += (p.vy + p.ey) * dt;
  }
  while (wisps.length && wisps[0].age > WISP_LIFE) wisps.shift();

  if (blow.on) {
    puffAcc += dt * 34;
    while (puffAcc > 1) {
      puffAcc--;
      const a = blow.ang + rand(-.24, .2), v = blow.power * rand(.75, 1.15);
      puffs.push({ x: mouth[0] - 3, y: mouth[1], z: mouth[2], vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: blow.toward * rand(.6, 1.2), r: rand(6, 18), age: 0, life: rand(1.7, 2.9), seed: Math.random() });
    }
  }
  for (const p of puffs) {
    p.age += dt; const k = Math.exp(-1.5 * dt); p.vx *= k; p.vy = p.vy * k - 26 * dt; p.vz *= k;
    if (ptr.on) { const f = Math.exp(-((Math.hypot(p.x - ptr.x, p.y - ptr.y) / 80) ** 2)) * dt * 5; p.vx += ptr.vx * f * .5; p.vy += ptr.vy * f * .5; }
    p.x += (p.vx + pose.wind * 60) * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  }
  for (let i = puffs.length; i--;) if (puffs[i].age > puffs[i].life) puffs.splice(i, 1);
  for (const d of drops) { d.age += dt; d.vy += 1100 * d.g * dt; d.x += d.vx * dt; d.y += d.vy * dt; }
  for (let i = drops.length; i--;) if (drops[i].age > drops[i].life) drops.splice(i, 1);
}

const MAX = 1400, inst = new Float32Array(MAX * 9);
let nInst = 0;
function blob(x, y, z, rx, ry, seed, c) {
  if (nInst >= MAX || rx < .15 || ry < .15) return;
  inst.set([x, y, z, rx, ry, seed, c[0], c[1], c[2]], nInst++ * 9);
}
/** the ribbon is swept with a flat, sideways nib: fat on the climbs, thin on the crossings, like the drawing */
function inkWisps() {
  const n = wisps.length;
  for (let i = 0; i < n - 1; i++) {
    const a = wisps[Math.max(0, i - 1)], b = wisps[i], c = wisps[i + 1], d = wisps[Math.min(n - 1, i + 2)];
    const steps = clamp(Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / 1.6), 1, 24);
    for (let k = 0; k < steps; k++) {
      const u = k / steps, u2 = u * u, u3 = u2 * u;
      const cr = f => .5 * (2 * b[f] + (c[f] - a[f]) * u + (2 * a[f] - 5 * b[f] + 4 * c[f] - d[f]) * u2 + (3 * b[f] - a[f] - 3 * c[f] + d[f]) * u3);
      const life = mix(b.age, c.age, u) / WISP_LIFE, fat = mix(b.fat, c.fat, u);
      const body = ss(.015, .5, life) * (1 - ss(.66, 1, life)) * fat;
      blob(cr('x'), cr('y'), mix(b.z, c.z, u), 1.1 * (1 - life) + 18.5 * body, 1.1 * (1 - life) + 6.2 * body, 0, LIME);
    }
  }
}

/* ------------------------------------------------------------------ behaviour */
const ptr = { x: 836, y: 300, vx: 0, vy: 0, on: false, last: -99, sx: 0, sy: 0 };
const blow = { on: false, ang: Math.PI * 1.06, power: 230, toward: 0 };
const gaze = { x: -.9, y: -.5, next: 0, tx: -.9, ty: -.5 };
let clock = 0, arrived = 0, cycle = .4, blinkAt = 2.2, blinkT = 9, flick = 0, ashed = false, glare = 0, hoverHome = 0, tapUntil = 0, gust = 0;
const CYCLE = 11.5;

function think(dt) {
  const t = clock, P = pose;
  // one drag of the cigarette: rest, inhale, hand away, exhale, flick ash, back to the lips
  cycle += dt; if (cycle > CYCLE) { cycle -= CYCLE; ashed = false; }
  const c = cycle, inhale = ss(2.2, 3.2, c) * (1 - ss(3.5, 3.9, c)), away = ss(3.8, 4.7, c) * (1 - ss(9.3, 10.4, c));
  const exhale = ss(5, 5.25, c) * (1 - ss(6.5, 6.9, c)), spit = glare > 0 && glare < 1.15;
  P.glow = inhale; P.arm = away;
  flick = Math.max(0, flick - dt * 4.5);
  if (c > 8.1 && !ashed) { ashed = true; flick = 1; const p = armPoint(...TIP); for (let i = 0; i < 7; i++) drops.push({ x: p[0], y: p[1], z: p[2], vx: rand(-60, 10), vy: rand(-60, 20), g: .3, r: rand(.8, 1.9), age: 0, life: 1.6, c: i % 3 ? BLACK : BONE }); }
  P.wrist = -.20 * away + Math.sin(flick * Math.PI) * .22 + Math.sin(t * .9) * .025 * away;

  // where to look
  if (t > gaze.next) { gaze.next = t + rand(1.4, 3.6); const straight = Math.random() < .35; gaze.tx = straight ? .2 : rand(-1, .8); gaze.ty = straight ? .35 : rand(-.8, .5); }
  let gx = gaze.tx, gy = gaze.ty;
  if (ptr.on && t - ptr.last < 5) {
    const dx = ptr.x - 868, dy = ptr.y - 104, d = Math.hypot(dx, dy) + 1, k = Math.min(1, d / 230); gx = dx / d * k; gy = dy / d * k;
  }
  if (hoverHome) { gx = .85; gy = .75; }
  if (exhale > .3 && !ptr.on) { gx = -.8; gy = -.7; }
  ease(gaze, 'x', gx, 13, dt); ease(gaze, 'y', gy, 13, dt);           // eyes snap
  ease(P, 'yaw', gx, 3.6, dt); ease(P, 'pitch', gy, 3.6, dt);         // head follows late
  P.look = gaze.x; P.lookY = gaze.y;

  // breathing: slow idle, overridden by the drag
  const idle = Math.sin(t * 1.55) * .5 + .15;
  ease(P, 'breath', inhale > .02 ? 1.9 : exhale > .02 || spit ? -1.1 : c > 3.4 && c < 5 ? 1.7 : idle, 3.2, dt);
  P.sway = Math.sin(t * .62) * 5 + Math.sin(t * .27 + 1) * 4;
  ease(P, 'lean', Math.sin(t * .62 + .9) * .011 + P.yaw * .016 - exhale * .02, 5, dt);
  ease(P, 'roll', P.yaw * .055 + Math.sin(t * .5) * .018 - inhale * .03 - exhale * .07, 5, dt);
  P.headX = P.yaw * 3; P.headY = P.pitch * 2 - exhale * 2;

  // mouth, lids, brow
  const mouthTo = spit ? .8 : exhale * .72 + Math.sin(t * 9) * .05 * exhale;
  ease(P, 'mouth', mouthTo, 14, dt); P.jaw = P.mouth;
  if (t > blinkAt) { blinkT = 0; blinkAt = t + (Math.random() < .2 ? .32 : rand(2, 5.2)); }
  blinkT += dt; const blink = blinkT < .24 ? Math.sin(blinkT / .24 * Math.PI) : 0;
  P.open = clamp(1 - blink * 1.15 - inhale * .42 - exhale * .22 + (glare > 1.15 ? .1 : 0) - Math.max(0, gy) * .06);
  ease(P, 'brow', glare > 0 ? 1.2 : hoverHome ? 1 : inhale * -.6, 9, dt);

  // being poked
  glare = Math.max(0, glare - dt);
  P.joltV += (-P.jolt * 190 - P.joltV * 11) * dt; P.jolt += P.joltV * dt;
  blow.on = spit || (exhale > .35);
  if (blow.on && !spit) { blow.ang = Math.PI * 1.07 + Math.sin(t) * .05; blow.power = 235; blow.toward = 30; }

  // foot taps in bursts
  if (t > tapUntil + 5.5) tapUntil = t + rand(2, 4);
  ease(P, 'tap', t < tapUntil ? Math.max(0, Math.sin(t * 8.4)) : 0, 26, dt);

  // moving the cursor stirs the air
  gust = Math.sin(t * .37) * Math.sin(t * .91) * .35;
  ease(P, 'wind', clamp(ptr.vx / 1500, -1, 1) + gust, 4, dt);
  ptr.vx *= Math.exp(-7 * dt); ptr.vy *= Math.exp(-7 * dt);
}

/* ------------------------------------------------------------------ numerals */
const digits = [
  { cx: 297, cy: 470, z: -70, box: [20, 30, 575, 905], chan: [1, 0, 0], hit: [70, 100, 530, 830] },
  { cx: 826, cy: 494, z: -120, box: [490, 120, 1140, 875], chan: [0, 1, 0], hit: [545, 160, 1105, 840] },
  { cx: 1360, cy: 465, z: -45, box: [1065, 30, 1660, 895], chan: [0, 0, 1], hit: [1110, 100, 1610, 830] }
].map((d, i) => ({ ...d, i, rx: 0, ry: 0, rot: 0, rotV: 0, sq: 0, sqV: 0, ink: 1, x: d.cx, y: d.cy, s: 1 }));

function stepDigits(dt) {
  for (const d of digits) {
    d.rotV += (-d.rot * 120 - d.rotV * 6.5) * dt; d.rot += d.rotV * dt;
    d.sqV += (-d.sq * 210 - d.sqV * 8) * dt; d.sq += d.sqV * dt;
    const mx = ptr.on ? clamp((ptr.x - d.x) / 600, -1, 1) : Math.sin(clock * .4 + d.i) * .4, my = ptr.on ? clamp((ptr.y - d.y) / 500, -1, 1) : Math.cos(clock * .33 + d.i) * .3;
    ease(d, 'ry', mx * .13, 4, dt); ease(d, 'rx', my * .09, 4, dt);
    d.ink = Math.max(0, 1 - ss(.05 + d.i * .22, .75 + d.i * .22, clock - arrived));      // scribbled in on arrival
  }
}
function placeDigit(d) {
  const m = d.mesh, a = d.rot + Math.sin(clock * .5 + d.i * 2) * .004, c = Math.cos(a), s = Math.sin(a);
  for (let i = 0, j = 0; i < m.art.length; i += 2, j += 3) {
    let x = (m.art[i] - d.cx) * d.s * (1 + d.sq * .5), y = (m.art[i + 1] - d.cy) * d.s * (1 - d.sq);
    m.pos[j] = d.x + x * c - y * s; m.pos[j + 1] = d.y + x * s + y * c; m.pos[j + 2] = d.z - x * d.ry - y * d.rx;
  }
}

/* ------------------------------------------------------------------ view */
const view = { w: 1, h: 1, px: 1, s: 1, cx: 836, cy: 470, camX: 0, camY: 0, W: 1672, H: 941, text: [0, 0, 0] };
function layout() {
  const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2), V = view, aspect = w / h;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  // wide screens keep the poster; tall ones stack the numerals above him
  const q = clamp((1.45 - aspect) / .85), foot = q * 172;
  V.s = Math.min(w / mix(1672, 690, q), h / (941 + foot)); V.w = w; V.h = h; V.px = dpr;
  V.W = w / V.s; V.H = h / V.s; V.cx = mix(836, 822, ss(0, 1, q)); V.cy = 941 + foot - V.H / 2;
  const top = V.cy - V.H / 2, spread = clamp((V.W - 1672) * .22, 0, 110) * (1 - q), ds = mix(1, .405, q);
  const dy = mix(top < 0 && q === 0 ? 470 + top * .3 : 470, Math.max(top * .5, top + 190), q);
  for (const d of digits) { const far = 1 - d.z / 1500; d.s = ds * far; d.x = V.cx + ((d.cx - 836) * ds + (d.i - 1) * spread) * far; d.y = V.cy + (dy + (d.cy - 470) * ds - V.cy) * far; }
  // lettering is pinned to the corner and never gets too small to read
  const b = ART.text.box, tw = b[2] - b[0], ts = Math.max(1, 168 / (tw * V.s)), right = V.cx + V.W / 2 - Math.max(17, 8 / V.s), bot = V.cy + V.H / 2 - Math.max(21, 8 / V.s);
  V.text = [right - tw * ts, bot - (b[3] - b[1]) * ts, ts];
  const r = home.style; r.width = tw * ts * V.s + 'px'; r.height = Math.max(44, 44 * ts * V.s) + 'px'; r.lineHeight = r.height;
  r.right = (V.cx + V.W / 2 - right) * V.s + 'px'; r.bottom = Math.max(4, (V.cy + V.H / 2 - bot) * V.s) + 'px';
  trail.w = 160; trail.h = Math.max(8, Math.round(160 / aspect)); trail.d = new Float32Array(trail.w * trail.h); trail.b = new Uint8Array(trail.w * trail.h);
}
const trail = { w: 1, h: 1, d: null, b: null, tex: null };
function scratch(x, y, power) {
  const c = view.w / trail.w, R = clamp(46 * view.s, 24, 60) / c, gx = x / c, gy = trail.h - y / c;
  for (let j = Math.max(0, Math.floor(gy - R)); j <= Math.min(trail.h - 1, gy + R); j++)
    for (let i = Math.max(0, Math.floor(gx - R)); i <= Math.min(trail.w - 1, gx + R); i++) {
      const k = j * trail.w + i, f = 1 - Math.hypot(i - gx, j - gy) / R; if (f > 0) trail.d[k] = Math.min(1.25, Math.max(trail.d[k], Math.min(1.25, f * 1.9) * power));
    }
}

/* ------------------------------------------------------------------ frame */
let P, tex = {}, body, arm, textMesh, ground, blobVao, blobBuf, quadVao, ready = false;
function upload(m) { gl.bindBuffer(gl.ARRAY_BUFFER, m.pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.pos); }
function common(u) {
  const V = view; gl.uniform2f(u.uC, V.cx, V.cy); gl.uniform2f(u.uS, 2 / V.W, -2 / V.H); gl.uniform2f(u.uCam, V.camX, V.camY);
}
function drawMesh(m, t, o) {
  const u = P.mesh.u; upload(m); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.uniform4fv(u.uBox, o.box || m.box); gl.uniform1i(u.uMode, o.mode); gl.uniform1f(u.uSeed, o.seed); gl.uniform1f(u.uAmp, o.amp);
  gl.uniform3fv(u.uChan, o.chan || [1, 0, 0]); gl.uniform3fv(u.uInk, BLACK); gl.uniform1f(u.uScrib, o.scrib || 0); gl.uniform1f(u.uLine, o.line || 0);
  gl.uniform1f(u.uOpen, o.open ?? -1); gl.uniform1f(u.uMouth, o.mouth || 0);
  gl.uniform4f(u.uPupil, pose.look * 5.6, pose.lookY * 2.5 - .5, pose.look * 2.9 - .2, pose.lookY * 2 - .3);
  gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
}
function flushBlobs(rough, seed) {
  if (!nInst) return;
  gl.useProgram(P.blob.p); common(P.blob.u); gl.uniform1f(P.blob.u.uSeed, seed); gl.uniform1f(P.blob.u.uRough, rough);
  gl.bindBuffer(gl.ARRAY_BUFFER, blobBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.subarray(0, nInst * 9));
  gl.bindVertexArray(blobVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nInst); nInst = 0;
  gl.useProgram(P.mesh.p);
}
let line = 0;
function simulate(dt) {
  clock += dt; think(dt); stepDigits(dt); solveArm(clock);
  stepSmoke(dt, clock, armPoint(...TIP), at(wMouth, clock));
  const fade = Math.exp(-1.15 * dt), sub = .05 * dt; for (let i = 0; i < trail.d.length; i++) trail.d[i] = Math.max(0, trail.d[i] * fade - sub);
  const tx = ptr.on ? clamp((ptr.x - view.cx) / (view.W / 2), -1, 1) : Math.sin(clock * .23) * .5, ty = ptr.on ? clamp((ptr.y - view.cy) / (view.H / 2), -1, 1) : Math.sin(clock * .31) * .3;
  ease(view, 'camX', tx * 190, 3.2, dt); ease(view, 'camY', ty * 70, 3.2, dt);
  line = clamp(line + (hoverHome ? dt * 3.4 : -dt * 5));
}
function draw() {
  const V = view, t = clock, frame = still.matches ? 0 : Math.floor(t * 7.5), seed = k => ((frame + k) % 5) + k * .37;
  gl.viewport(0, 0, canvas.width, canvas.height); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(P.paper.p); gl.uniform1f(P.paper.u.uPx, V.px); gl.bindVertexArray(quadVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  gl.useProgram(P.mesh.p); const u = P.mesh.u; common(u); gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uTrail, 1); gl.uniform2f(u.uRes, canvas.width, canvas.height);
  for (let i = 0; i < trail.d.length; i++) trail.b[i] = Math.min(255, trail.d[i] * 255);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, trail.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, trail.w, trail.h, 0, gl.RED, gl.UNSIGNED_BYTE, trail.b);

  for (const d of [digits[1], digits[0], digits[2]]) { placeDigit(d); drawMesh(d.mesh, tex.digits, { mode: 1, box: ART.digits.box, chan: d.chan, seed: seed(d.i), amp: 1.25, scrib: d.ink * 1.1 }); }
  for (const d of drops) if (d.c === BLACK && d.g === 1) blob(d.x, d.y, d.z, d.r, d.r * (1 + Math.min(1.2, Math.abs(d.vy) / 500)), d.r, BLACK);
  flushBlobs(.35, seed(1));

  for (let i = 0, j = 0; i < ground.art.length; i += 2, j += 3) { ground.pos[j] = ground.art[i]; ground.pos[j + 1] = ground.art[i + 1]; ground.pos[j + 2] = 20; }
  drawMesh(ground, tex.ground, { mode: 2, seed: seed(2), amp: .8 });

  for (let i = 0, j = 0; i < body.w.length; i++, j += 3) { bend(body.w[i], t); body.pos[j] = out[0]; body.pos[j + 1] = out[1]; body.pos[j + 2] = out[2]; }
  drawMesh(body, tex.body, { mode: 0, seed: seed(3), amp: .62, open: pose.open, mouth: pose.mouth });

  // smoke he blew out goes in front of him but behind the hand
  for (const p of puffs) {
    const k = p.age / p.life, r = p.r * (.22 + 1.15 * ss(0, .45, k)) * (1 - ss(.5, 1, k));
    blob(p.x, p.y, p.z, r * 1.12, r * .92, p.seed, LIME);
  }
  flushBlobs(.42, seed(4));

  for (let i = 0, j = 0; i < arm.art.length; i += 2, j += 3) { const p = armPoint(arm.art[i], arm.art[i + 1]); arm.pos[j] = p[0]; arm.pos[j + 1] = p[1]; arm.pos[j + 2] = p[2]; }
  drawMesh(arm, tex.arm, { mode: 0, seed: seed(3), amp: .55 });

  inkWisps(); flushBlobs(.10, seed(5));
  const tip = armPoint(...TIP), g = pose.glow, e = 1.5 + g * 1.7 + Math.sin(t * 23) * .25 * g;
  blob(tip[0], tip[1], tip[2], e, e, 1, g > .1 ? [1, .86, .45] : [.62, .05, .02]);
  if (g > .25) for (let i = 0; i < 6; i++) { // little ink sparks while he pulls
    const a = Math.PI * (.62 + i * .155) + ((frame * 7 + i * 3) % 5) * .05, l = 6 + ((frame + i * 2) % 3) * 1.6;
    for (let k = 0; k < 6; k++) blob(tip[0] + Math.cos(a) * (l + k * .9 * g), tip[1] + Math.sin(a) * (l + k * .9 * g), tip[2], .85, .85, i, LIME);
  }
  for (const d of drops) if (d.g !== 1) blob(d.x, d.y, d.z, d.r, d.r, d.r, d.c);
  flushBlobs(.3, seed(6));

  const [tx, ty, ts] = V.text, b = ART.text.box; common(u);
  for (let i = 0, j = 0; i < textMesh.art.length; i += 2, j += 3) { textMesh.pos[j] = tx + (textMesh.art[i] - b[0]) * ts; textMesh.pos[j + 1] = ty + (textMesh.art[i + 1] - b[1]) * ts; textMesh.pos[j + 2] = 0; }
  drawMesh(textMesh, tex.text, { mode: 2, seed: seed(2), amp: .42 + line * .5, line });
}

/* ------------------------------------------------------------------ input */
function toWorld(e) { return [view.cx + (e.clientX - view.w / 2) / view.s, view.cy + (e.clientY - view.h / 2) / view.s]; }
addEventListener('pointermove', e => {
  if (!ready) return;
  const [x, y] = toWorld(e), dt = Math.max(.008, (e.timeStamp - (ptr.stamp || 0)) / 1000);
  if (ptr.on && dt < .2) {
    ptr.vx = mix(ptr.vx, clamp((x - ptr.x) / dt, -2600, 2600), .35); ptr.vy = mix(ptr.vy, clamp((y - ptr.y) / dt, -2600, 2600), .35);
    const n = Math.min(12, Math.ceil(Math.hypot(e.clientX - ptr.sx, e.clientY - ptr.sy) / 14));
    for (let i = 1; i <= n; i++) scratch(mix(ptr.sx, e.clientX, i / n), mix(ptr.sy, e.clientY, i / n), 1);
  }
  Object.assign(ptr, { x, y, on: true, last: clock, sx: e.clientX, sy: e.clientY, stamp: e.timeStamp });
});
document.documentElement.addEventListener('pointerleave', () => { ptr.on = false; });
canvas.addEventListener('pointerdown', e => {
  if (!ready || still.matches) return;
  const [x, y] = toWorld(e); Object.assign(ptr, { x, y, on: true, last: clock, sx: e.clientX, sy: e.clientY, stamp: e.timeStamp });
  const onGuy = Math.hypot(x - 890, y - 95) < 82 || (x > 755 && x < 955 && y > 180 && y < 412) || (y >= 412 && y < 935 && Math.abs(x - 806) < mix(62, 165, (y - 412) / 520));
  if (onGuy) { pose.joltV += (x < 860 ? 1 : -1) * 13; glare = 2.6; }
  else {
    const d = [digits[0], digits[2], digits[1]].find(d => { const X = d.cx + (x - d.x) / d.s, Y = d.cy + (y - d.y) / d.s; return X > d.hit[0] && X < d.hit[2] && Y > d.hit[1] && Y < d.hit[3]; });
    if (d) {
      d.sqV += 2.3; d.rotV += clamp((x - d.x) / 250, -1, 1) * 1.1; scratch(e.clientX, e.clientY, 1.25);
      for (let i = 0; i < 26; i++) { const a = rand(0, Math.PI * 2), v = rand(90, 520); drops.push({ x, y, z: d.z + 30, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 170, g: 1, r: rand(1.4, 6.5), age: 0, life: 1.8, c: BLACK }); }
    }
    glare = 1.5;
  }
  // he answers by blowing smoke at you
  const m = at(wMouth, clock); blow.ang = onGuy ? Math.PI * 1.04 : Math.atan2(y - m[1], x - m[0]);
  blow.power = onGuy ? 250 : clamp(Math.hypot(x - m[0], y - m[1]) * 1.5, 220, 760); blow.toward = 260;
});
for (const [on, off] of [['pointerenter', 'pointerleave'], ['focus', 'blur']]) { home.addEventListener(on, () => hoverHome = 1); home.addEventListener(off, () => hoverHome = 0); }

/* ------------------------------------------------------------------ start */
async function start() {
  P = Object.fromEntries(Object.entries(SRC).map(([k, v]) => [k, program(v)]));
  await Promise.all(Object.keys(ART).map(async k => { tex[k] = await texture(ART[k].src); }));
  body = grid(P.mesh, ART.body.box, 6); body.w = []; for (let i = 0; i < body.art.length; i += 2) body.w.push(weights(body.art[i], body.art[i + 1]));
  arm = grid(P.mesh, ART.arm.box, 6); textMesh = grid(P.mesh, ART.text.box, 200); ground = grid(P.mesh, ART.ground.box, 500);
  for (const d of digits) d.mesh = grid(P.mesh, d.box, 160);

  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const flat = prog => { const l = gl.getAttribLocation(prog.p, 'a'); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); };
  quadVao = gl.createVertexArray(); gl.bindVertexArray(quadVao); flat(P.paper);
  blobVao = gl.createVertexArray(); gl.bindVertexArray(blobVao); flat(P.blob);
  blobBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, blobBuf); gl.bufferData(gl.ARRAY_BUFFER, inst.byteLength, gl.DYNAMIC_DRAW);
  ['pos', 'shape', 'tint'].forEach((n, i) => { const l = gl.getAttribLocation(P.blob.p, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 36, i * 12); gl.vertexAttribDivisor(l, 1); });
  trail.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, trail.tex);
  for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]);

  layout();
  // let the first wisp climb before anyone sees the page
  for (let i = 0; i < 330; i++) { cycle = .4; simulate(1 / 60); }
  arrived = clock; cycle = .4; gaze.next = clock; blinkAt = clock + 1.8; ashed = false; puffs.length = drops.length = 0; tapUntil = 0;
  if (still.matches) arrived = -9;
  solveArm(clock); stepDigits(0); ready = true; draw();
  addEventListener('resize', () => { layout(); stepDigits(0); draw(); });
  let last = performance.now();
  requestAnimationFrame(function tick(now) {
    requestAnimationFrame(tick);
    let dt = Math.min(.05, (now - last) / 1000); last = now;
    if (still.matches || scene.paused) return;
    for (; dt > 0; dt -= 1 / 60) simulate(Math.min(dt, 1 / 60));
    draw();
  });
}
const scene = window.scene = { pose, ptr, view, wisps, paused: false, seek(sec) { for (let i = 0; i < sec * 60; i++) simulate(1 / 60); draw(); } };
const giveUp = err => { console.error(err); document.documentElement.classList.add('flat'); };
if (gl) start().catch(giveUp); else giveUp('WebGL2 is not available');
canvas.addEventListener('webglcontextlost', e => e.preventDefault());
canvas.addEventListener('webglcontextrestored', () => location.reload());
}
