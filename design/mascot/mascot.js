/* The SHRYS mascot: the living hero on /design/. Raw WebGL2, no libraries.
   Every coordinate is a pixel of the original 1672 x 941 drawing ("world" space, y down).
   Textures hold ink coverage, not colour, so the drawing stays crisp at any size and follows the theme:
     letters.webp  R: S and Y, G: H and the last S, B: R and the ground strokes
     body.webp     R: ink, G: silhouette, B: whites of the eyes (full) and the lids around them (half)
     arm.webp      R: ink, G: silhouette (the smoking arm, hinged at the elbow)
   To teach him something new, add an entry to ACTS and call mascot.do('name'). */
{
const hero = document.getElementById('hero'), canvas = document.getElementById('mascot');
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
const still = matchMedia('(prefers-reduced-motion: reduce)');
const FILES = { letters: [0, 0, 1672, 940], body: [376, 4, 764, 924], arm: [496, 120, 616, 344] };
const VERSION = 3;

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const bell = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2) - (((y - cy) / ry) ** 2));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
/** eases o[k] toward a target, frame-rate independent */
const ease = (o, k, to, rate, dt) => { o[k] += (to - o[k]) * (1 - Math.exp(-rate * dt)); };
/** follows v closely at first, then levels off at +-max */
const limit = (v, max) => max * Math.tanh(v / max);
/** a sprung value: { v, d } is pulled to a target and allowed to overshoot */
const spring = (s, to, stiff, damp, dt) => { s.d += ((to - s.v) * stiff - s.d * damp) * dt; s.v += s.d * dt; };

/* ------------------------------------------------------------------ shaders */
const HEAD = `#version 300 es
precision highp float;`;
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

const SRC = {
mesh: [`${HEAD}${VIEW} in vec3 pos; in vec2 art; uniform vec4 uBox; out vec2 vArt; out vec2 vUv;
void main(){ vArt=art; vUv=(art-uBox.xy)/(uBox.zw-uBox.xy); gl_Position=view(pos); }`,
`${HEAD}${NOISE} in vec2 vArt; in vec2 vUv; out vec4 o;
uniform sampler2D uTex; uniform sampler2D uTrail; uniform vec4 uBox; uniform vec2 uRes;
uniform int uMode; uniform vec3 uChan; uniform vec3 uInk,uPaper; uniform float uSeed,uAmp,uScrib,uShow;
uniform vec4 uPupil; uniform float uOpen,uMouth;
float k; float edge(float v){ return clamp((v-.5)*k+.5,0.,1.); }
// one eye: the iris is a pen ring with a dot in it, the lid is a line that travels down over it
void eye(inout float ink,float white,vec2 p,vec2 e,vec2 pupil,float size,float top,float bot){
  p+=(vec2(vn(p*.9+uSeed),vn(p*.9+uSeed+9.))-.5)*.5;
  float d=length((p-e-pupil)*vec2(1.,.94)), px=1./k;
  float iris=max(smoothstep(.62+px*.5,.62-px*.5,abs(d-size)),smoothstep(size*.52+px*.5,size*.52-px*.5,d));
  float lid=mix(top,bot,1.-uOpen), shut=step(.03,1.-uOpen);
  // the drawn lids leave with the moving one, so a shut eye is a single line
  ink*=1.-max(step(uOpen,.8)*smoothstep(px*.5,-px*.5,p.y-lid),step(uOpen,.25));
  iris*=1.-shut*smoothstep(px*.5,-px*.5,p.y-lid);
  float line=mix(1.,1.35,1.-uOpen);
  ink=max(ink,max(iris*white,shut*smoothstep(line+px*.5,line-px*.5,abs(p.y-lid))));
}
void main(){
  vec2 b=boil(vArt,uSeed,uAmp), uv=vUv+b/(uBox.zw-uBox.xy);
  k=clamp(1.3/max(length(fwidth(vArt))*.7071,1e-3),1.,5.);
  vec4 t=texture(uTex,uv);
  if(uMode==0){ // him: paper-coloured skin, inked lines
    vec2 p=vArt+b; float a=edge(t.g), ink=edge(t.r);
    if(uOpen>=0. && t.b>.25){
      float white=clamp((t.b-.75)*k*2.+.5,0.,1.), n=p.x-641., f=p.x-609.;
      if(p.x>623.) eye(ink,white,p,vec2(639.,106.6),uPupil.xy,3.1,103.6+.2*(p.x-632.),109.8-.036*n*n);
      else eye(ink,white,p,vec2(608.6,103.9),uPupil.zw,2.5,101.6+.06*(p.x-606.),106.6-.07*f*f);
    }
    if(uMouth>.03){ float m=length((p-vec2(603.6,139.2+uMouth*1.2))/vec2(1.6+uMouth*2.6,.3+uMouth*3.4)); ink=max(ink,smoothstep(1.15,.85,m)); }
    if(uShow<1.){ float line=mix(985.,-60.,uShow)+(vn(vArt/26.)-.5)*90.+(vn(vArt/5.)-.5)*18.; a*=smoothstep(-2.,2.,vArt.y-line); }
    o=vec4(mix(uPaper,uInk,ink)*a,a); if(a<.004) discard; return;
  }
  float a=edge(dot(t.rgb,uChan));
  if(uMode==1){ // letters: solid ink that scratches open under the cursor
    float s=clamp(max(texture(uTrail,gl_FragCoord.xy/uRes).r,uScrib),0.,1.);
    if(s>.01){
      vec2 h=vArt+boil(vArt,uSeed+3.,2.2);
      float along=h.x*.52+h.y*.855, across=h.x*.855-h.y*.52;
      across+=(vn(vec2(along/70.,across/40.))-.5)*26.;
      float f=fract(across/11.), row=floor(across/11.);
      float gap=s*(.45+.6*vn(vec2(along/34.,row*7.3)))-.08;
      a*=1.-smoothstep(gap+.07,gap-.07,abs(f-.5)*2.);
    }
  }
  o=vec4(uInk*a,a); if(a<.004) discard;
}`],
blob: [`${HEAD}${VIEW} in vec2 a; in vec3 pos; in vec4 shape; out vec2 q; out float seed; uniform float uGrow;
void main(){ q=a*1.3; seed=shape.z; vec2 e=q*(shape.xy+min(uGrow,shape.y*.45+.25)); float c=cos(shape.w),s=sin(shape.w);
  gl_Position=view(vec3(pos.xy+vec2(e.x*c-e.y*s,e.x*s+e.y*c),pos.z)); }`,
`${HEAD}${NOISE} in vec2 q; in float seed; out vec4 o; uniform float uSeed,uRough; uniform vec3 uTint;
void main(){ float r=length(q), n=uRough>0.?(vn(normalize(q+1e-4)*1.6+seed*9.+uSeed*5.)-.5)*uRough:0.;
  float w=fwidth(r)*.8, a=smoothstep(1.+w,1.-w,r+n); if(a<.01) discard; o=vec4(uTint*a,a); }`]
};

function program([vs, fs]) {
  const p = gl.createProgram(), shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s;
  });
  gl.linkProgram(p);
  return { p, shaders };
}
function finish(prog) {
  const { p, shaders } = prog;
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(shaders.map(s => gl.getShaderInfoLog(s)).join('') + gl.getProgramInfoLog(p));
  prog.u = {};
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const { name } = gl.getActiveUniform(p, i); prog.u[name] = gl.getUniformLocation(p, name); }
  return prog;
}

async function load(name) {
  const im = new Image(); im.src = `/design/mascot/${name}.webp?v=${VERSION}`; await im.decode();
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { t, im };
}

/** which cells of a grid have any drawing in them, so empty ones are never simulated or drawn */
function occupied(im, nx, ny) {
  const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const { data, width, height } = g.getImageData(0, 0, c.width, c.height), full = new Uint8Array(nx * ny);
  for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) if (data[(y * width + x) * 4 + 1] > 8) {
    // a pixel near a cell's edge can boil across it, so it claims the neighbour too
    for (const [ox, oy] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
      const i = clamp(Math.floor((x + ox) / width * nx), 0, nx - 1), j = clamp(Math.floor((y + oy) / height * ny), 0, ny - 1); full[j * nx + i] = 1;
    }
  }
  return full;
}
/** grid over an art box; .pos is rewritten every frame by the rig */
function grid(prog, box, step, im) {
  const [x0, y0, x1, y1] = box, nx = Math.max(1, Math.round((x1 - x0) / step)), ny = Math.max(1, Math.round((y1 - y0) / step));
  const full = im && occupied(im, nx, ny), ids = new Int32Array((nx + 1) * (ny + 1)).fill(-1), art = [], idx = [];
  const vert = (i, j) => { const k = j * (nx + 1) + i; if (ids[k] < 0) { ids[k] = art.length / 2; art.push(mix(x0, x1, i / nx), mix(y0, y1, j / ny)); } return ids[k]; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (full && !full[j * nx + i]) continue;
    const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1); idx.push(a, b, c, c, b, d);
  }
  const vao = gl.createVertexArray(), pos = new Float32Array(art.length / 2 * 3), pb = gl.createBuffer();
  gl.bindVertexArray(vao);
  const attr = (name, buf, data, n, use) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, use);
    const l = gl.getAttribLocation(prog.p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 0, 0);
  };
  attr('art', gl.createBuffer(), new Float32Array(art), 2, gl.STATIC_DRAW); attr('pos', pb, pos, 3, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, art, pos, pb, n: idx.length, box };
}

/* ------------------------------------------------------------------ the rig */
const pose = {
  sway: 0, lean: 0, breath: 0, shrug: 0, knee: 0, heel: 0, groove: 0, bob: 0, jaw: 0, smirk: 0, brow: 0, open: 1, mouth: 0,
  arm: 0, wrist: 0, glow: 0, lookX: 0, lookY: 0, wind: 0, lift: 0
};
const yaw = { v: 0, d: 0 }, pitch = { v: 0, d: 0 }, roll = { v: 0, d: 0 }, nudge = { v: 0, d: 0 };   // nudge: H shoving him
const WAIST = [566, 402], NECK = [640, 178], SKULL = [634, 106], ELBOW = [524, 322], WRIST = [553, 206], LIPS = [599, 134.5], TIP = [558, 132], TOE = [560, 893];

/** every spike of hair is its own two-part spring: [root x, root y, tip x, tip y, half width] */
const SPIKES = [
  [612, 70, 557, 77, 9], [628, 62, 577, 42, 11], [646, 60, 620, 14, 13], [655, 58, 651, 31, 6], [662, 58, 682, 15, 11], [674, 60, 692, 31, 8],
  [688, 62, 724, 36, 11], [694, 68, 722, 66, 7], [704, 78, 755, 92, 13], [706, 96, 733, 106, 9], [704, 104, 751, 130, 13], [706, 122, 738, 160, 12],
  [712, 140, 734, 177, 11], [700, 150, 712, 192, 13], [606, 84, 555, 106, 11], [600, 98, 568, 122, 10], [598, 106, 583, 138, 9],
  [636, 78, 617, 112, 8], [656, 112, 640, 140, 8], [655, 145, 645, 178, 7]
].map(([x, y, tx, ty, w], i) => ({ x, y, dx: tx - x, dy: ty - y, len: Math.hypot(tx - x, ty - y), w, a: 0, av: 0, b: 0, bv: 0, px: x, py: y, vx: 0, vy: 0, stiff: 150 + (i * 53 % 90), i }));

/** The raised leg is a real one: hip, knee and ankle. The foot rocks on its toe, and the knee goes where the bones make it go. */
const HIP = [556, 440], KNEE = [420, 620], HEEL = [632, 757], leg = { kx: 0, ky: 0, ax: 0, ay: 0, c: 1, s: 0, fx: { v: 0, d: 0 }, fy: { v: 0, d: 0 } };
const THIGH = Math.hypot(KNEE[0] - HIP[0], KNEE[1] - HIP[1]), SHIN = Math.hypot(HEEL[0] - KNEE[0], HEEL[1] - KNEE[1]);
function kneeFor(x, y) {
  const dx = x - HIP[0], dy = y - HIP[1], d = Math.hypot(dx, dy), a = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d), h = Math.sqrt(Math.max(0, THIGH * THIGH - a * a));
  return [HIP[0] + (dx * a - dy * h) / d, HIP[1] + (dy * a + dx * h) / d];
}
function solveLeg(dt) {
  const a = -pose.heel * .14, hx = HEEL[0] - TOE[0], hy = HEEL[1] - TOE[1]; leg.c = Math.cos(a); leg.s = Math.sin(a);
  leg.ax = hx * leg.c - hy * leg.s - hx; leg.ay = hx * leg.s + hy * leg.c - hy;
  const k = kneeFor(HEEL[0] + leg.ax, HEEL[1] + leg.ay); leg.kx = k[0] - KNEE[0] - pose.knee * 5; leg.ky = k[1] - KNEE[1] + pose.knee * 1.5;
  spring(leg.fx, leg.kx * .4 + leg.ax * .6, 130, 7, dt); spring(leg.fy, leg.ky * .4 + leg.ay * .6, 130, 7, dt);   // loose cloth arrives late and swings past
}
function legWeights(x, y) {
  const near = (a, b, r0, r1) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)); return [t, 1 - ss(r0, r1, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t))]; };
  // the standing leg's edge lies against the H and stays there
  const low = (1 - ss(790, 850, y)) * (1 - ss(535, 590, x) * (1 - ss(690, 728, y))), [t, f] = near(HIP, KNEE, 45, 120), [u, g] = near(KNEE, HEEL, 55, 135);
  return { toKnee: Math.max(t * f, (1 - u) * g) * low, toHeel: u * g * low, hang: bell(x, y, 500, 765, 85, 48) * low };
}

/** how strongly each part of the body pulls on a point of the drawing; worked out once per vertex */
function weights(x, y) {
  const neckline = x > 600 ? 1 - ss(150, 196, y) : 1 - ss(150, 162, y), head = neckline, leg = ss(455, 600, y) * (1 - ss(840, 890, y));
  const face = Math.exp(-(((x - 622) / 46) ** 2) - (((y - 112) / 52) ** 2));
  const hair = [], skin = 1 - ss(.8, 1.2, Math.hypot((x - 622) / 38, (y - 122) / 37));   // the fringe may swing, the face under it may not
  for (const s of SPIKES) {
    const t = clamp(((x - s.x) * s.dx + (y - s.y) * s.dy) / (s.len * s.len), 0, 1.15), px = x - s.x - s.dx * t, py = y - s.y - s.dy * t, d = Math.hypot(px, py) / (s.w * mix(1.15, .8, t));
    const w = ss(.02, .3, t) * Math.exp(-d * d * .9) * (1 - .92 * skin); if (w > .03) hair.push([s, t, w]);
  }
  hair.sort((a, b) => b[2] - a[2]); hair.length = Math.min(hair.length, 2);
  const sum = hair.reduce((n, h) => n + h[2], 0); if (sum > 1) for (const h of hair) h[2] /= sum;
  // the raised foot turns about its toe, sole against the H
  const hx = 632 - TOE[0], hy = 757 - TOE[1], hl = hx * hx + hy * hy, along = ((x - TOE[0]) * hx + (y - TOE[1]) * hy) / hl, off = Math.abs((x - TOE[0]) * hy - (y - TOE[1]) * hx) / Math.sqrt(hl);
  return {
    x, y, head, face, hair, ang: Math.atan2(y - 100, x - 650),
    z: head * (44 * face + 13 * bell(x, y, 603, 116, 12, 20) + 10 * bell(x, y, 622, 76, 44, 26) - 16 * ss(650, 720, x) - 10 * ss(60, 20, y)),
    hips: 1 - ss(402, 890, y), up: 1 - ss(372, 430, y),
    chest: bell(x, y, 612, 262, 62, 58), belly: bell(x, y, 575, 366, 48, 38), shoulder: bell(x, y, 628, 214, 100, 40) * ss(150, 200, y),
    jaw: head * ss(137, 141, y) * (1 - ss(153, 166, y)) * (1 - ss(616, 640, x)) * ss(590, 598, x),
    corner: bell(x, y, 616, 137, 6, 4), brow: bell(x, y, 640, 94, 15, 5) + bell(x, y, 611, 93, 8, 5),
    ...legWeights(x, y), knee: bell(x, y, 412, 618, 74, 128), cloth: leg * clamp(Math.abs(x - 500) / 100), side: x < 500 ? -1 : 1,
    foot: ss(-.05, .1, along) * (1 - ss(1.02, 1.3, along)) * (1 - ss(26, 62, off)) * ss(735, 775, y)
  };
}
const out = [0, 0, 0];
let clock = 0;
function bend(w) {
  let { x, y } = w, z = w.z; const P = pose, t = clock;
  // small local moves first
  y += w.jaw * P.jaw * 2.8 - w.brow * P.brow * 2.6 - w.corner * P.smirk * 2.2; x += w.corner * P.smirk * 1.2;
  x += P.breath * (w.chest * (x - 612) * .04 - w.belly * (x - 575) * .03);
  y -= P.breath * (w.shoulder * 2.8 + w.chest * 1.2 + w.head * 1.3) + P.shrug * (w.shoulder * 10 + w.head * 2);
  // hair: each point rides its spike, the tip bending further than the root
  for (let i = 0; i < w.hair.length; i++) {
    const [s, k, a] = w.hair[i], turn = (s.a + s.b * k) * k * a, c = Math.cos(turn), n = Math.sin(turn), dx = x - s.x, dy = y - s.y;
    x = s.x + dx * c - dy * n; y = s.y + dx * n + dy * c;
  }
  if (w.head) {
    // He turns mostly by moving and tilting the whole head. Depth only slides the features a few pixels: any more and a flat drawing goes out of shape.
    const turn = limit(yaw.v, .085), tip = limit(pitch.v, .055), dx = x - SKULL[0], dy = y - SKULL[1];
    x += (z * turn - Math.abs(turn) * dx * .25) * w.head; y += (z * tip - Math.abs(tip) * dy * .2) * w.head;
    const a = roll.v * w.head, c = Math.cos(a), s = Math.sin(a), ex = x - NECK[0], ey = y - NECK[1];
    x = NECK[0] + ex * c - ey * s + yaw.v * 30 * w.head; y = NECK[1] + ex * s + ey * c + pitch.v * (pitch.v > 0 ? 30 : 16) * w.head;
  }
  if (w.toKnee || w.toHeel) {
    const free = 1 - w.foot, a = w.toKnee * free, b = w.toHeel * free, h = w.hang * .55 * free;
    x += leg.kx * a + leg.ax * b + (leg.fx.v - leg.kx * a - leg.ax * b) * h; y += leg.ky * a + leg.ay * b + (leg.fy.v - leg.ky * a - leg.ay * b) * h;
  }
  if (w.cloth) x += w.cloth * (Math.sin(y * .021 - t * 1.9 + w.side) * 1.5 + P.wind * 6 + w.side * P.breath * .5);
  if (w.foot) { const dx = x - TOE[0], dy = y - TOE[1]; x += (dx * leg.c - dy * leg.s - dx) * w.foot; y += (dx * leg.s + dy * leg.c - dy) * w.foot; }
  if (w.up) {
    const a = (P.lean + nudge.v * .0016) * w.up, c = Math.cos(a), s = Math.sin(a), dx = x - WAIST[0], dy = y - WAIST[1];
    x = WAIST[0] + dx * c - dy * s; y = WAIST[1] + dx * s + dy * c;
  }
  x += (P.sway + nudge.v * .35) * w.hips; y += (Math.abs(P.sway) * .1 + P.bob) * w.hips;
  out[0] = x; out[1] = y; out[2] = 6 + z * .25 + 18 * w.knee + 12 * w.chest;
  return out;
}
const at = w => bend(w).slice();
const wLips = weights(...LIPS), wElbow = weights(...ELBOW), wMouth = weights(601, 139);
for (const s of SPIKES) { s.root = weights(s.x, s.y); s.root.hair = []; }

function stepHair(dt) {
  for (const s of SPIKES) {
    const [x, y] = bend(s.root), vx = (x - s.px) / dt, vy = (y - s.py) / dt, ax = clamp((vx - s.vx) / dt, -9000, 9000), ay = clamp((vy - s.vy) / dt, -9000, 9000);
    s.px = x; s.py = y; s.vx = vx; s.vy = vy;
    const nx = -s.dy / s.len, ny = s.dx / s.len, reach = s.len / 46;        // sideways direction of this spike
    let push = -(ax * nx + ay * ny) * .011;                                  // it lags behind the head
    const gust = pose.wind * 11 + Math.sin(clock * 1.6 + s.x * .021 + s.i * .4) * 1.3 + Math.sin(clock * 3.1 + s.y * .05 + s.i) * .8;
    push += (gust * nx - pose.lift * 16 * ny) * reach;
    if (ptr.on) {                                                            // the cursor combs through it
      const dx = x + s.dx * .7 - ptr.x, dy = y + s.dy * .7 - ptr.y, near = Math.exp(-(dx * dx + dy * dy) / 1700);
      push += near * ((ptr.vx * nx + ptr.vy * ny) * .06 + (dx * nx + dy * ny > 0 ? 9 : -9));
    }
    s.av += (push * 1.6 - s.a * s.stiff - s.av * 7) * dt; s.a = clamp(s.a + s.av * dt, -.55, .55);
    s.bv += ((s.a * 1.5 - s.b) * s.stiff * .55 - s.bv * 5) * dt; s.b = clamp(s.b + s.bv * dt, -.7, .7);
  }
}

/** the smoking arm: solves elbow and wrist so the filter meets the moving lips, then swings clear */
const armRig = { ex: 0, ey: 0, c: 1, s: 0, z: 0, ez: 0, wc: 1, ws: 0 };
function wristed(x, y, w) {
  const dx = x - WRIST[0], dy = y - WRIST[1], r = armRig;
  return [mix(x, WRIST[0] + dx * r.wc - dy * r.ws, w), mix(y, WRIST[1] + dx * r.ws + dy * r.wc, w)];
}
function solveArm() {
  const e = at(wElbow), l = at(wLips), r = armRig, u = pose.arm;
  r.wc = Math.cos(pose.wrist); r.ws = Math.sin(pose.wrist);
  const h = wristed(LIPS[0], LIPS[1], 1), hx = h[0] - ELBOW[0], hy = h[1] - ELBOW[1], from = Math.atan2(hy, hx), len = Math.hypot(hx, hy);
  const to = Math.atan2(l[1] - e[1], l[0] - e[0]) - .36 * u, k = Math.hypot(l[0] - e[0], l[1] - e[1]) * (1 - .06 * u) / len;
  r.c = Math.cos(to - from) * k; r.s = Math.sin(to - from) * k; r.ex = e[0]; r.ey = e[1]; r.z = mix(l[2], 60, u) + 2; r.ez = e[2] + 2;
}
function armPoint(x, y) {
  const r = armRig, q = wristed(x, y, 1 - ss(188, 226, y)), dx = q[0] - ELBOW[0], dy = q[1] - ELBOW[1];
  return [r.ex + dx * r.c - dy * r.s, r.ey + dx * r.s + dy * r.c, mix(r.ez, r.z, 1 - ss(150, 320, y))];
}

/* ------------------------------------------------------------------ smoke, rings, ink */
const wisps = [], puffs = [], drops = [], rings = [], WISP_LIFE = 5.2;
let wispDue = 0, puffDue = 0, jet = 0, swing = 0, tipX = 0, tipY = 0;
/* The air. All smoke rides the same slow swirls, so neighbouring bits move together and the ribbon stays one ribbon.
   The swirls drift along with the smoke, which is why a small wave near the tip has become a big lazy one further up.
   [direction, size, speed, change] */
const DRIFT = [-34, -19], SWIRLS = [[.1, 118, 12, .5], [-.55, 76, 8, -.9], [.7, 52, 4.5, 1.3], [1.9, 140, 6, .35]].map(([a, size, v, w], i) => {
  const d = Math.atan2(DRIFT[1], DRIFT[0]) + a, k = TAU / size, x = Math.cos(d), y = Math.sin(d); return { kx: x * k, ky: y * k, vx: -y * v, vy: x * v, w: w - (x * DRIFT[0] + y * DRIFT[1]) * k * .82, ph: i * 2.1 };
});
const air = [0, 0];
function feel(x, y) { air[0] = air[1] = 0; for (const s of SWIRLS) { const c = Math.cos(x * s.kx + y * s.ky + clock * s.w + s.ph); air[0] += s.vx * c; air[1] += s.vy * c; } }
/** his breath is a cone of moving air: it carries the cloud and blows a hole through the ribbon */
function breath(p, m, dt, k) {
  if (jet < .02) return; const c = Math.cos(blow.ang), s = Math.sin(blow.ang), dx = p.x - m[0], dy = p.y - m[1], far = dx * c + dy * s; if (far < 0) return;
  const f = Math.exp(-(((dx * s - dy * c) / (12 + far * .3)) ** 2) - far / 190) * jet * Math.min(blow.power, 420) * k * dt; p.ex += c * f; p.ey += s * f;
}
function stirred(p, dt, size, k) { if (ptr.on) { const f = Math.exp(-(((p.x - ptr.x) ** 2 + (p.y - ptr.y) ** 2) / size)) * dt * k; p.ex += ptr.vx * f; p.ey += ptr.vy * f; } }
function stepSmoke(dt, tip, mouth) {
  jet += ((blow.on ? 1 : 0) - jet) * (1 - Math.exp(-7 * dt));
  swing += (Math.hypot(tip[0] - tipX, tip[1] - tipY) / dt - swing) * (1 - Math.exp(-14 * dt)); tipX = tip[0]; tipY = tip[1];   // a moving tip draws the smoke out thin
  for (wispDue += dt * 50; wispDue > 1; wispDue--) {
    const t = clock - wispDue / 50;
    wisps.push({ x: tip[0], y: tip[1], z: tip[2], ex: 0, ey: 0, age: 0, twist: t * 1.9 + .9 * Math.sin(t * .6), fat: (1 + .22 * Math.sin(t * 1.3)) * (1 - pose.glow * .7) / (1 + Math.min(swing, 400) / 45) });
  }
  const drag = Math.exp(-1.7 * dt);
  for (const p of wisps) {
    p.age += dt; stirred(p, dt, 5200, 3.2); breath(p, mouth, dt, 1.5); p.ex *= drag; p.ey *= drag; feel(p.x, p.y);
    const loose = ss(.05, 1.5, p.age), off = ss(0, 1.1, p.age);                   // straight off the tip, then it wanders
    p.x += (mix(-13, DRIFT[0], off) + air[0] * loose + p.ex + pose.wind * 26 * off) * dt; p.y += (mix(-36, DRIFT[1], off) + air[1] * loose + p.ey - pose.lift * 30) * dt;
  }
  while (wisps.length && wisps[0].age > WISP_LIFE) wisps.shift();

  // breath: a steady stream that slows, swells, rolls over and thins out
  if (blow.on) for (puffDue += dt * 44; puffDue > 1; puffDue--) {
    const n = puffs.length, a = blow.ang + Math.sin(clock * 6.3) * .1 + rand(-.17, .17), v = blow.power * 1.6 * rand(.68, 1.15);
    puffs.push({ x: mouth[0] - 5, y: mouth[1] + rand(-1, 1), z: mouth[2], ex: Math.cos(a) * v, ey: Math.sin(a) * v, vz: blow.toward * rand(.6, 1.2), r: rand(5, 11) * (n % 4 ? 1 : 1.5), age: 0, life: rand(1.9, 3.5), seed: Math.random(), spin: rand(0, TAU), curl: 0, dir: a, speed: v });
  }
  const slow = Math.exp(-2.5 * dt);
  for (const p of puffs) {
    p.age += dt; stirred(p, dt, 7000, 2.2); p.ex *= slow; p.ey *= slow; p.vz *= slow; feel(p.x * .8, p.y * .8);
    const k = ss(.1, 1.1, p.age), vx = p.ex + (air[0] * 2.5 - 13 + pose.wind * 45) * k, vy = p.ey + (air[1] * 2.5 - 21) * k - pose.lift * 30;
    p.x += vx * dt; p.y += vy * dt; p.z += p.vz * dt; p.spin += (p.seed < .5 ? -.7 : .7) * dt; p.dir = Math.atan2(vy, vx); p.speed = Math.hypot(vx, vy);
    const life = p.age / p.life; p.size = p.r * (.25 + 1.25 * ss(0, .5, life)); p.thin = 1 - ss(.45, 1, life); p.now = p.size * p.thin; p.last = p.thin < .55 && p.now < 7.5;
  }
  const curls = [];
  for (const p of puffs) {                                                        // a curl only where there is room for one
    const room = p.now > 7.5 && p.thin > .7 && p.age > .45 && curls.length < 4 && curls.every(q => Math.hypot(q.x - p.x, q.y - p.y) > 34); if (room) curls.push(p);
    p.curl += ((room ? 1 : 0) - p.curl) * (1 - Math.exp(-9 * dt));
  }
  for (const p of rings) { p.age += dt; const k = Math.exp(-.42 * dt); p.vx *= k; p.vy *= k; feel(p.x, p.y); p.x += (p.vx + air[0] * .5) * dt; p.y += (p.vy - 9 * p.age + air[1] * .5) * dt; p.r = 7 + 44 * (1 - Math.exp(-p.age * .85)); }
  for (const d of drops) { d.age += dt; d.vy += 1100 * d.g * dt; d.x += d.vx * dt; d.y += d.vy * dt; }
  for (const list of [puffs, rings, drops]) for (let i = list.length; i--;) if (list[i].age > list[i].life) list.splice(i, 1);
}
function splash(x, y, z, n, power, up = 170) {
  for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(.18, 1) * power; drops.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, g: 1, r: rand(1.3, 6.2), age: 0, life: 1.8 }); }
}
const MAX = 4000, inst = new Float32Array(MAX * 7);
let count = 0;
function blob(x, y, z, rx, ry, seed, ang = 0) { if (count < MAX && rx > .12 && ry > .12) { const i = count++ * 7; inst[i] = x; inst[i + 1] = y; inst[i + 2] = z; inst[i + 3] = rx; inst[i + 4] = ry; inst[i + 5] = seed; inst[i + 6] = ang; } }
/** The ribbon, as in the drawing: two pen lines that swell apart and cross over as it twists, paper between them, and a few dashes inside. */
function inkRibbon(seed) {
  const n = wisps.length; if (n < 9) return;
  for (let i = 0; i < n; i++) {
    const p = wisps[i], a = wisps[Math.max(0, i - 4)], b = wisps[Math.min(n - 1, i + 4)], tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1, k = p.age / WISP_LIFE;
    p.half = (.5 + 8.5 * ss(.02, .5, k)) * Math.cos(p.twist) * p.fat; p.nx = -ty / l * p.half; p.ny = tx / l * p.half; p.pen = mix(1.15, .85, k) * mix(.75, 1, Math.min(1, p.fat)) * ss(0, .3, Math.sin(p.twist * 5.3) * .6 + Math.sin(p.twist * 11.7) * .4 + 2.3 - 3.6 * ss(.58, 1, k));
  }
  const along = (gap, put) => { for (let i = 0; i < n - 1; i++) { const a = wisps[i], b = wisps[i + 1], m = clamp(Math.ceil((Math.hypot(b.x - a.x, b.y - a.y) + Math.abs(b.half - a.half)) / gap), 1, 16); for (let j = 0; j < m; j++) put(a, b, j / m, i); } };
  along(2.2, (a, b, u) => { const h = Math.abs(mix(a.half, b.half, u)) * (1 - ss(.7, .95, a.age / WISP_LIFE)); blob(mix(a.x, b.x, u), mix(a.y, b.y, u), a.z, h, h, 0); });
  flush(seed, 0, 0, paper);
  for (const side of [1, -1]) along(.8, (a, b, u) => { const r = mix(a.pen, b.pen, u); if (r > .5) blob(mix(a.x + a.nx * side, b.x + b.nx * side, u), mix(a.y + a.ny * side, b.y + b.ny * side, u), a.z, r, r, 0); });
  along(.8, (a, b, u) => { if (Math.abs(a.half) > 4.5 && Math.sin(a.twist * 7) > .1) { const r = mix(a.pen, b.pen, u) * .7; if (r > .5) blob(mix(a.x + a.nx * .4, b.x + b.nx * .4, u), mix(a.y + a.ny * .4, b.y + b.ny * .4, u), a.z, r, r, 0); } });
  flush(seed);
}
/** The cloud he breathes out: one outline round all of it, curls inside. As it dies each puff is drawn out along the wind into a thin stroke. */
function inkCloud(seed) {
  for (const p of puffs) {
    if (p.last) continue;
    const draw = 1 + 1.4 * ss(.45, .95, p.age / p.life);
    blob(p.x, p.y, p.z, Math.max(p.size * draw * Math.sqrt(p.thin), Math.min(p.speed / 30, 14)), p.now, p.seed, p.dir);
  }
  flush(seed, .26, 2);
  for (const p of puffs) if (p.last && p.seed < .45) blob(p.x, p.y, p.z, p.now * 2.1, Math.min(.95, p.now * .22), 0, p.dir);      // the last of it: single strokes
  for (const p of puffs) {
    if (p.curl < .25 || p.now < 6) continue;
    const turn = p.seed < .5 ? -1 : 1, size = p.now * 1.25, n = Math.ceil(size * 5 * p.curl);          // a hook that winds inward, drawn as it appears
    for (let i = 0; i <= n; i++) { const u = i / (size * 5), a = p.spin + turn * u * 5.4, d = size * mix(.95, .16, Math.sqrt(u)), pen = 1.1 * Math.sin(Math.PI * mix(.1, .93, u)); blob(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d * .82, p.z, pen, pen, 0); }
  }
  flush(seed);
}

/* ------------------------------------------------------------------ the letters */
const LETTERS = [
  { box: [8, 25, 365, 915], chan: [1, 0, 0], z: -46, c: [165, 465] }, { box: [212, 95, 748, 915], chan: [0, 1, 0], z: -10, c: [500, 520] },
  { box: [652, 60, 1098, 896], chan: [0, 0, 1], z: -52, c: [880, 470] }, { box: [1010, 30, 1455, 915], chan: [1, 0, 0], z: -30, c: [1215, 470] },
  { box: [1236, 40, 1664, 912], chan: [0, 1, 0], z: -58, c: [1450, 480] }
].map((l, i) => ({ ...l, i, x: 0, y: 0, s: 1, rx: 0, ry: 0, rot: { v: 0, d: 0 }, sq: { v: 0, d: 0 }, hop: { v: 0, d: 0 }, ink: 1, fit: 0 }));
const H = LETTERS[1], later = [];
/** hit one letter; the blow travels along the word, and he feels it if he is leaning on the one that moved */
function knock(l, turn, force = 1) {
  LETTERS.forEach(o => { const far = Math.abs(o.i - l.i), f = force * [1, .5, .24, .12, .06][far]; later.push({ t: clock + far * .055, run() {
    o.sq.d += 2.1 * f; o.rot.d += turn * f * (far ? .6 : 1); o.hop.d -= 190 * f;
    if (o === H) { nudge.d += -150 * f; roll.d -= 2.2 * f; }
  } }); });
}
function stepLetters(dt) {
  for (let i = later.length; i--;) if (later[i].t <= clock) later.splice(i, 1)[0].run();
  for (const l of LETTERS) {
    spring(l.rot, 0, 120, 6.5, dt); spring(l.sq, 0, 210, 8, dt); spring(l.hop, 0, 190, 9, dt);
    const mx = ptr.on ? clamp((ptr.x - l.x) / 600, -1, 1) : Math.sin(clock * .4 + l.i) * .4, my = ptr.on ? clamp((ptr.y - l.y) / 500, -1, 1) : Math.cos(clock * .33 + l.i) * .3;
    ease(l, 'ry', mx * (l === H ? .035 : .11), 4, dt); ease(l, 'rx', my * (l === H ? .02 : .07), 4, dt);
    l.fit = Math.max(0, l.fit - dt * .55);
    const t = clock - arrived - l.i * .13; l.ink = Math.max(1.1 * (1 - ss(0, .75, t)), l.fit > 0 ? Math.sin(l.fit * Math.PI) * .75 : 0);
  }
}
function placeLetter(l) {
  const m = l.mesh, a = l.rot.v + (l === H ? 0 : Math.sin(clock * .5 + l.i * 2) * .004), c = Math.cos(a), s = Math.sin(a), sx = l.s * (1 + l.sq.v * .4), sy = l.s * (1 - l.sq.v);
  for (let i = 0, j = 0; i < m.art.length; i += 2, j += 3) {
    const x = (m.art[i] - l.c[0]) * sx, y = (m.art[i + 1] - l.c[1]) * sy;
    m.pos[j] = l.x + x * c - y * s; m.pos[j + 1] = l.y + x * s + y * c + l.hop.v * l.s; m.pos[j + 2] = l.z - x * l.ry - y * l.rx;
  }
}

/* ------------------------------------------------------------------ behaviour */
const ptr = { x: 836, y: 300, vx: 0, vy: 0, on: false, last: -99, sx: 0, sy: 0, stamp: 0 };
const blow = { on: false, ang: Math.PI * 1.06, power: 230, toward: 0 };
const eyes = { x: -.5, y: -.1, tx: -.5, ty: -.1, next: 0 };
let arrived = 0, cycle = 0, ashed = false, blinkAt = 2.2, blinkT = 9, awake = 0, sleepy = 0, beat = 0, grooving = false, grooveAt = 0, fitAt = 9, idleAt = 5, scroll = 0, lastAct = '';

/** Things he can do. `run(k, t)` is called every step with k from 0 to 1; it may write to `want`, which is reset each step. */
const want = {};
const ACTS = {
  shrug: { len: 1.5, run(k) { const s = ss(0, .18, k) * (1 - ss(.55, .9, k)); want.shrug = s; want.brow = s; want.roll = -.09 * s; want.look = [.5, .1]; want.smirk = s; } },
  nod: { len: .9, run(k) { want.pitch = Math.sin(k * Math.PI * 2) * -.16 * (1 - k * .4); want.look = [.6, 0]; want.smirk = 1; } },
  salute: { len: 1.9, run(k) { const s = ss(0, .2, k) * (1 - ss(.72, 1, k)); want.arm = .72 * s; want.wrist = -.12 * s + Math.sin(k * TAU * 2.4) * .16 * s; want.look = [.7, .05]; want.brow = s; want.smirk = s; want.roll = -.06 * s; } },
  glare: { len: 2.4, run(k) { const s = ss(0, .06, k) * (1 - ss(.8, 1, k)); want.brow = 1.3 * s; want.pitch = .05 * s; want.lid = -.1 * s; } },
  blow: { len: 1.3, run(k) { want.arm = ss(0, .1, k) * (1 - ss(.75, 1, k)); want.mouth = k > .1 && k < .8 ? .8 : 0; blow.on = k > .12 && k < .75; want.breath = -1.1; want.roll = -.05; } },
  rings: { len: 3.1, start() { this.n = 0; }, run(k, t) {
    want.arm = ss(0, .14, k) * (1 - ss(.86, 1, k)); want.pitch = -.07; want.breath = mix(1.6, -1, k);
    const beat = (t - .55) / .72; want.mouth = beat > 0 && beat < 3 && beat % 1 < .4 ? .95 : .12;
    if (beat > this.n + .12 && this.n < 3) { this.n++; const m = at(wMouth), v = 150; rings.push({ x: m[0] - 9, y: m[1], z: m[2], vx: Math.cos(blow.ang) * v, vy: Math.sin(blow.ang) * v, ang: blow.ang, r: 6, age: 0, life: 3.4, seed: Math.random() }); }
  } },
  scratch: { len: 1.6, run(k) { want.roll = Math.sin(k * Math.PI * 6) * .05 * Math.sin(k * Math.PI); want.lid = -.5 * Math.sin(k * Math.PI); want.shrug = .35 * Math.sin(k * Math.PI); } }
};
const act = { name: '', t: 0 };
function perform(name) { if (!ACTS[name]) return; act.name = lastAct = name; act.t = 0; ACTS[name].start?.(); }
function wake() { if (sleepy > .5) { nudge.d -= 60; roll.d += 3; pitch.d -= 3; perform('glare'); } sleepy = 0; awake = clock; }

function think(dt) {
  const t = clock, P = pose;
  Object.assign(want, { arm: 0, wrist: null, mouth: 0, brow: 0, lid: 0, shrug: 0, smirk: 0, roll: 0, pitch: 0, breath: null, look: null });
  blow.on = false;
  // nobody around for a while: he nods off, and any movement wakes him with a start
  sleepy = clock - awake > 40 ? clamp(sleepy + dt * .22) : Math.max(0, sleepy - dt * 5);

  // one drag of the cigarette: rest, inhale, hand away, exhale, flick the ash, back to the lips
  if (!act.name && sleepy < .3) cycle += dt;
  if (cycle > 11.5) { cycle -= 11.5; ashed = false; }
  const c = cycle, inhale = act.name ? 0 : ss(2.2, 3.2, c) * (1 - ss(3.5, 3.9, c)), exhale = act.name ? 0 : ss(5, 5.25, c) * (1 - ss(6.5, 6.9, c));
  want.arm = ss(3.8, 4.7, c) * (1 - ss(9.3, 10.4, c)); want.mouth = exhale * (.7 + Math.sin(t * 9) * .05);
  if (exhale > .35) { blow.on = true; blow.ang = Math.PI * 1.07 + Math.sin(t) * .05; blow.power = 225; blow.toward = 30; }
  if (c > 8.1 && !ashed) { ashed = true; flick = 1; }

  if (act.name) {
    const a = ACTS[act.name]; act.t += dt; const k = act.t / a.len;
    if (k >= 1) { act.name = ''; idleAt = t + rand(5, 9); } else a.run(k, act.t);
  } else if (t > idleAt && c < 1.8 && sleepy === 0) { idleAt = t + rand(7, 12); const next = pick(['rings', 'shrug', 'scratch', 'nod'].filter(n => n !== lastAct)); if (next === 'rings') blow.ang = Math.PI * 1.05; perform(next); }

  // hand
  flick = Math.max(0, flick - dt * 4.5);
  if (flick > .5 && flick - dt * 4.5 <= .5) { const p = armPoint(...TIP); for (let i = 0; i < 7; i++) drops.push({ x: p[0], y: p[1], z: p[2], vx: rand(-60, 10), vy: rand(-60, 20), g: .3, r: rand(.8, 1.9), age: 0, life: 1.6 }); }
  ease(P, 'arm', want.arm, 9, dt); ease(P, 'glow', inhale, 9, dt);
  ease(P, 'wrist', (want.wrist ?? (-.18 * P.arm + Math.sin(t * .9) * .025 * P.arm)) + Math.sin(flick * Math.PI) * .22, 16, dt);

  // Eyes jump from point to point and hold still in between; the head follows late. Bigger jumps often come with a blink.
  const seen = ptr.on && t - ptr.last < 5;
  if (t > eyes.next || seen) {
    let x, y;
    if (seen) { const dx = ptr.x - 622, dy = ptr.y - 108, d = Math.hypot(dx, dy) + 1, k = Math.min(1, d / 210); x = dx / d * k; y = dy / d * k; }
    else { const home = Math.random() < .4; x = home ? -.5 : rand(-1, .85); y = home ? -.1 : rand(-.7, .5); }
    const jump = Math.hypot(x - eyes.tx, y - eyes.ty);
    if (jump > .1 || t > eyes.next) {
      if (jump > .8 && Math.random() < .35) blinkAt = t;
      eyes.tx = x + rand(-.06, .06); eyes.ty = y + rand(-.05, .05); eyes.next = t + (seen ? rand(.5, 1.4) : rand(.9, 3));
    }
  }
  let gx = eyes.tx, gy = eyes.ty;
  if (want.look && !seen) [gx, gy] = want.look;
  if (exhale > .3 && !seen) { gx = -.85; gy = -.5; }
  if (scroll > .02) { gx = mix(gx, .1, scroll); gy = mix(gy, 1, scroll); }
  ease(eyes, 'x', gx, 34, dt); ease(eyes, 'y', gy, 34, dt); P.lookX = eyes.x; P.lookY = eyes.y;
  const doze = ss(.3, 1, sleepy), droop = doze * (.2 + .05 * Math.sin(t * .9));
  spring(yaw, (gx + .35) * .19 * (1 - doze), 46, 9.5, dt); spring(pitch, gy * .11 * (1 - doze) + want.pitch + droop, 46, 9.5, dt);
  spring(roll, yaw.v * .22 + Math.sin(t * .5) * .016 - inhale * .025 - exhale * .06 + want.roll - doze * .1, 40, 8, dt);

  // breath, weight and lean
  const idle = Math.sin(t * mix(1.55, .9, doze)) * mix(.5, .9, doze) + .15;
  ease(P, 'breath', want.breath ?? (inhale > .02 ? 1.8 : exhale > .02 ? -1.1 : c > 3.4 && c < 5 && !act.name ? 1.6 : idle), 3.2, dt);
  P.sway = Math.sin(t * .62) * 2.4 + Math.sin(t * .27 + 1) * 1.8;
  ease(P, 'lean', Math.sin(t * .62 + .9) * .008 + yaw.v * .06 - exhale * .014 - doze * .02, 5, dt);
  P.knee = Math.sin(t * .74 + 2) * .55 + Math.sin(t * 1.9) * .12; ease(P, 'shrug', want.shrug, 11, dt); spring(nudge, 0, 150, 10, dt);

  // face
  ease(P, 'mouth', want.mouth, 16, dt); P.jaw = P.mouth;
  if (t > blinkAt) { blinkT = 0; blinkAt = t + (Math.random() < .2 ? .3 : rand(2, 5.2)); }
  blinkT += dt; const blink = blinkT < .22 ? Math.sin(blinkT / .22 * Math.PI) : 0;
  P.open = clamp(1 - blink * 1.15 - inhale * .45 - exhale * .25 + want.lid - doze * 1.1 - Math.max(0, gy) * .08);
  ease(P, 'brow', want.brow - inhale * .5, 11, dt); ease(P, 'smirk', want.smirk, 9, dt);

  // Music only he can hear: the foot rocks off the H and drops back on the beat, and the rest of him rides along. He takes breaks.
  if (t > grooveAt) { grooving = !grooving; grooveAt = t + (grooving ? rand(9, 17) : rand(2, 4)); }
  ease(P, 'groove', grooving && doze < .1 ? 1 : 0, 2.4, dt);
  const was = beat % 1; beat += dt * 1.72; const now = beat % 1, accent = [1, .62, .85, .5][Math.floor(beat) % 4], rise = now < .56 ? ss(0, .56, now) : 1 - ss(.56, .82, now);
  P.heel = rise * accent * P.groove; ease(P, 'bob', (.5 - rise) * 2.6 * accent * P.groove, 14, dt); pitch.d += (.4 - rise) * accent * P.groove * .55 * dt;
  if (was < .82 && now >= .82) H.hop.d -= 7 * accent * P.groove;
  // every so often a letter scribbles itself out and back in
  if (t > fitAt) { pick(LETTERS).fit = 1; fitAt = t + rand(5, 9); }

  // moving the cursor stirs the air, scrolling lifts it
  ease(P, 'wind', clamp(ptr.vx / 1500, -1, 1) + Math.sin(t * .37) * Math.sin(t * .91) * .4, 4, dt);
  ease(P, 'lift', lift, 9, dt); lift *= Math.exp(-6 * dt);
  ptr.vx *= Math.exp(-7 * dt); ptr.vy *= Math.exp(-7 * dt);
}
let flick = 0, lift = 0;

/* ------------------------------------------------------------------ view */
const view = { w: 1, h: 1, px: 1, s: 1, cx: 836, cy: 470, camX: 0, camY: 0, W: 1672, H: 941 };
function layout() {
  const w = canvas.clientWidth, h = canvas.clientHeight, V = view, top = w < 701 ? 56 : 60;
  if (!w || !h) return;
  V.px = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.2e6 / (w * h)));
  canvas.width = Math.round(w * V.px); canvas.height = Math.round(h * V.px);
  // Wide: the drawing as it is. Tall: SH with him on it, RYS underneath. Whichever comes out larger.
  const room = h - top - 8, wide = Math.min(w / 1700, room / 920), tall = Math.min(w / 786, room / 1590), stack = 790 * 1590 * tall * tall > 1700 * 920 * wide * wide;
  V.stack = stack; V.s = stack ? tall : wide; V.w = w; V.h = h; V.W = w / V.s; V.H = h / V.s;
  V.cx = stack ? 384 : 836;
  const from = stack ? 8 : 8, to = stack ? 1594 : 928, spare = V.H - top / V.s - (to - from);
  V.cy = to + Math.min(spare * .5, 90) + 8 / V.s - V.H / 2;
  for (const l of LETTERS) {
    const down = stack && l.i > 1, k = down ? .752 : 1, far = 1 - l.z / 1500;           // undo the perspective shrink, so the letters meet as drawn
    const x = down ? 14 + (l.c[0] - 655) * k : l.c[0], y = down ? 912 + (l.c[1] - 41) * k : l.c[1];
    l.s = k * far; l.x = V.cx + (x - V.cx) * far; l.y = V.cy + (y - V.cy) * far;
  }
  trail.w = 160; trail.h = Math.max(8, Math.round(160 * h / w)); trail.d = new Float32Array(trail.w * trail.h); trail.b = new Uint8Array(trail.w * trail.h);
}
const trail = { w: 1, h: 1, d: null, b: null, tex: null };
function scratch(x, y, power) {
  const c = view.w / trail.w, R = clamp(46 * view.s, 20, 60) / c, gx = x / c, gy = trail.h - y / c;
  for (let j = Math.max(0, Math.floor(gy - R)); j <= Math.min(trail.h - 1, gy + R); j++) for (let i = Math.max(0, Math.floor(gx - R)); i <= Math.min(trail.w - 1, gx + R); i++) {
    const k = j * trail.w + i, f = 1 - Math.hypot(i - gx, j - gy) / R; if (f > 0) trail.d[k] = Math.min(1.25, Math.max(trail.d[k], Math.min(1.25, f * 1.9) * power));
  }
}

/* ------------------------------------------------------------------ colour: ink and paper swap with the site theme */
const THEMES = { light: [[.043, .043, .043], [1, 1, 1]], dark: [[.925, .925, .925], [.055, .055, .055]] };
const isDark = () => document.body.classList.contains('dark');
let tone = isDark() ? 1 : 0;
const ink = [0, 0, 0], paper = [1, 1, 1];
function colours() { for (let i = 0; i < 3; i++) { ink[i] = mix(THEMES.light[0][i], THEMES.dark[0][i], tone); paper[i] = mix(THEMES.light[1][i], THEMES.dark[1][i], tone); } }

/* ------------------------------------------------------------------ frame */
let P, tex = {}, body, arm, ground, blobVao, blobBuf, ready = false;
function common(u) { const V = view; gl.uniform2f(u.uC, V.cx, V.cy); gl.uniform2f(u.uS, 2 / V.W, -2 / V.H); gl.uniform2f(u.uCam, V.camX, V.camY); }
function drawMesh(m, t, o) {
  const u = P.mesh.u; gl.bindBuffer(gl.ARRAY_BUFFER, m.pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.pos); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.t);
  gl.uniform4fv(u.uBox, o.box || m.box); gl.uniform1i(u.uMode, o.mode); gl.uniform1f(u.uSeed, o.seed); gl.uniform1f(u.uAmp, o.amp);
  gl.uniform3fv(u.uChan, o.chan || [0, 0, 1]); gl.uniform1f(u.uScrib, o.scrib || 0); gl.uniform1f(u.uOpen, o.open ?? -1); gl.uniform1f(u.uMouth, o.mouth || 0); gl.uniform1f(u.uShow, o.show ?? 1);
  gl.uniform4f(u.uPupil, pose.lookX * 6 + .4, pose.lookY * 2.4 - .4, pose.lookX * 3 + .2, pose.lookY * 1.9 - .3);
  gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
}
/** draws the queued blobs; with an outline they become white shapes inside one shared ink line */
function flush(seed, rough = 0, outline = 0, tint = ink) {
  if (!count) return;
  const u = P.blob.u; gl.useProgram(P.blob.p); common(u); gl.uniform1f(u.uSeed, seed); gl.uniform1f(u.uRough, rough);
  gl.bindBuffer(gl.ARRAY_BUFFER, blobBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, count * 7); gl.bindVertexArray(blobVao);
  gl.uniform3fv(u.uTint, tint); gl.uniform1f(u.uGrow, outline); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  if (outline) { gl.uniform3fv(u.uTint, paper); gl.uniform1f(u.uGrow, 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count); }
  count = 0; gl.useProgram(P.mesh.p);
}
function simulate(dt) {
  clock += dt; think(dt); stepLetters(dt); solveLeg(dt); stepHair(dt); solveArm(); stepSmoke(dt, armPoint(...TIP), at(wMouth));
  const fade = Math.exp(-1.15 * dt), sub = .05 * dt; for (let i = 0; i < trail.d.length; i++) if (trail.d[i]) trail.d[i] = Math.max(0, trail.d[i] * fade - sub);
  const tx = ptr.on ? clamp((ptr.x - view.cx) / (view.W / 2), -1, 1) : Math.sin(clock * .23) * .5, ty = ptr.on ? clamp((ptr.y - view.cy) / (view.H / 2), -1, 1) : Math.sin(clock * .31) * .3;
  ease(view, 'camX', tx * 170, 3.2, dt); ease(view, 'camY', ty * 60, 3.2, dt);
  const to = isDark() ? 1 : 0; tone = to > tone ? Math.min(to, tone + dt * 4) : Math.max(to, tone - dt * 4);
}
function draw() {
  const t = clock, frame = still.matches ? 0 : Math.floor(t * 7.5), seed = k => (frame + k) % 5 + k * .37;
  colours(); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(...paper, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(P.mesh.p); const u = P.mesh.u; common(u); gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uTrail, 1); gl.uniform2f(u.uRes, canvas.width, canvas.height); gl.uniform3fv(u.uInk, ink); gl.uniform3fv(u.uPaper, paper);
  for (let i = 0; i < trail.d.length; i++) trail.b[i] = Math.min(255, trail.d[i] * 255);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, trail.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, trail.w, trail.h, 0, gl.RED, gl.UNSIGNED_BYTE, trail.b);

  for (const l of LETTERS) { placeLetter(l); drawMesh(l.mesh, tex.letters, { mode: 1, box: FILES.letters, chan: l.chan, seed: seed(l.i), amp: 1.2, scrib: l.ink }); }
  const show = clamp((t - arrived - .3) / .95);
  drawMesh(ground, tex.letters, { mode: 2, box: FILES.letters, seed: seed(2), amp: .8 });
  for (const d of drops) if (d.g === 1) blob(d.x, d.y, d.z, d.r, d.r * (1 + Math.min(1.2, Math.abs(d.vy) / 500)), d.r);
  flush(seed(1), .35);

  for (let i = 0, j = 0; i < body.w.length; i++, j += 3) { bend(body.w[i]); body.pos[j] = out[0]; body.pos[j + 1] = out[1]; body.pos[j + 2] = out[2]; }
  drawMesh(body, tex.body, { mode: 0, seed: seed(3), amp: .5, open: pose.open, mouth: pose.mouth, show });

  // smoke he blew out passes in front of him but behind the hand
  inkCloud(seed(4));
  for (const p of rings) {
    const k = p.age / p.life, fat = (2.2 + p.r * .13) * (1 - ss(.62, 1, k)), c = Math.cos(p.ang), s = Math.sin(p.ang), n = 24 + Math.ceil(p.r * 1.8);
    for (let i = 0; i < n; i++) { const a = i / n * TAU, wob = 1 + .06 * Math.sin(a * 2 + p.age * 2.2 + p.seed * 9) + .03 * Math.sin(a * 5 - p.age * 3), thick = fat * (1 + .3 * Math.sin(a * 2 + p.seed * 7)) * (1 - ss(.55, .95, k) * ss(.2, .8, Math.sin(a * 3 + p.seed * 20))), u = Math.cos(a) * p.r * .42 * wob, v = Math.sin(a) * p.r * wob; blob(p.x + u * c - v * s, p.y + u * s + v * c, p.z, thick, thick, 0); }
    flush(seed(4), 0, 1.9);
  }
  for (let i = 0, j = 0; i < arm.art.length; i += 2, j += 3) { const p = armPoint(arm.art[i], arm.art[i + 1]); arm.pos[j] = p[0]; arm.pos[j + 1] = p[1]; arm.pos[j + 2] = p[2]; }
  drawMesh(arm, tex.arm, { mode: 0, seed: seed(3), amp: .45, show });

  if (show > .8) {
    inkRibbon(seed(5));
    const tip = armPoint(...TIP), g = pose.glow; for (const d of drops) if (d.g !== 1) blob(d.x, d.y, d.z, d.r, d.r, d.r);
    if (g > .25) for (let i = 0; i < 6; i++) { // little ink sparks while he pulls
      const a = Math.PI * (.62 + i * .155) + (frame * 7 + i * 3) % 5 * .05, l = 8 + (frame + i * 2) % 3 * 1.8; for (let k = 0; k < 6; k++) blob(tip[0] + Math.cos(a) * (l + k * 1.1 * g), tip[1] + Math.sin(a) * (l + k * 1.1 * g), tip[2], .9, .9, i);
    }
    flush(seed(6));
  }
}

/* ------------------------------------------------------------------ input */
const place = e => { const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return { sx: x, sy: y, x: view.cx + (x - view.w / 2) / view.s, y: view.cy + (y - view.h / 2) / view.s }; };
addEventListener('pointermove', e => {
  if (!ready || !running) return;
  const p = place(e), dt = Math.max(.008, (e.timeStamp - ptr.stamp) / 1000);
  if (ptr.on && dt < .2) {
    ptr.vx = mix(ptr.vx, clamp((p.x - ptr.x) / dt, -2600, 2600), .35); ptr.vy = mix(ptr.vy, clamp((p.y - ptr.y) / dt, -2600, 2600), .35);
    const n = Math.min(12, Math.ceil(Math.hypot(p.sx - ptr.sx, p.sy - ptr.sy) / 14)); for (let i = 1; i <= n; i++) scratch(mix(ptr.sx, p.sx, i / n), mix(ptr.sy, p.sy, i / n), 1);
  }
  Object.assign(ptr, p, { on: true, last: clock, stamp: e.timeStamp }); wake();
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => { ptr.on = false; });
addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') ptr.on = false; });
let pokes = 0;
canvas.addEventListener('click', e => {
  if (!ready || !running) return;
  const p = place(e), { x, y } = p; Object.assign(ptr, p, { on: true, last: clock, stamp: e.timeStamp }); wake();
  const him = Math.hypot(x - 645, y - 100) < 84 || x > 512 && x < 696 && y > 190 && y < 400 || y >= 400 && y < 915 && Math.abs(x - 510) < mix(58, 118, (y - 400) / 515);
  if (him) { nudge.d += (x < 600 ? 1 : -1) * 130; roll.d += (x < 640 ? 1 : -1) * 2.6; blow.ang = Math.PI * 1.04; blow.power = 250; blow.toward = 260; perform(['blow', 'shrug', 'salute', 'glare'][pokes++ % 4]); return; }
  const hit = LETTERS.find(l => { const X = l.c[0] + (x - l.x) / l.s, Y = l.c[1] + (y - l.y) / l.s, [a, b, c, d] = l.box; return X > a + 55 && X < c - 55 && Y > b + 45 && Y < d - 45; });
  const m = at(wMouth); blow.ang = Math.atan2(y - m[1], x - m[0]); blow.power = clamp(Math.hypot(x - m[0], y - m[1]) * 1.5, 220, 760); blow.toward = 180;
  // he faces left: for a click behind him the smoke rolls out toward the viewer, and rings stay on his side
  if (x > m[0]) { blow.power *= .55; blow.toward = 420; if (!hit) blow.ang = Math.PI * (y < m[1] ? 1.2 : .9); }
  if (hit) { knock(hit, clamp((x - hit.x) / 250, -1, 1)); scratch(p.sx, p.sy, 1.25); splash(x, y, hit.z + 40, 26, 520); perform(hit === H ? 'glare' : 'blow'); }
  else perform('rings');
});
let lastY = scrollY;
addEventListener('scroll', () => { if (!running) { lastY = scrollY; return; } lift = clamp(lift + (scrollY - lastY) * .012, -1.6, 1.6); lastY = scrollY; scroll = ss(.02, .35, scrollY / view.h); ptr.on = false; wake(); }, { passive: true });

/* ------------------------------------------------------------------ start, stop and pace */
let running = false, shown = 1, paused = false, handle = 0, last = 0, slow = 0, skip = false, easy = false, easyAt = 0, wait = 8000;
function tick(now) {
  handle = requestAnimationFrame(tick);
  // half speed once most of the hero has scrolled away: the previews below need the graphics chip more
  if (shown < .6 && (skip = !skip)) return;
  const gap = now - last; if (gap < (easy ? 29 : 7.5)) return;       // 120 Hz is plenty
  last = now;
  // Too heavy right now: settle at 30 frames a second and never touch the resolution, because pen lines show every lost pixel.
  // Full speed gets another try after a while, less often each time it fails.
  if (easy) { if (now - easyAt > wait) { easy = false; slow = 14; wait = Math.min(wait * 2, 120000); } }
  else if (shown >= .6 && gap < 250) { slow = mix(slow, gap, .04); if (slow > 24 && clock - arrived > 1.5) { easy = true; easyAt = now; } }
  for (let dt = Math.min(.05, gap / 1000); dt > 1e-4; dt -= 1 / 60) simulate(Math.min(dt, 1 / 60));
  draw();
}
function pace() {
  // he holds his pose while a new theme spreads over the page, so both halves of the picture line up
  const go = ready && shown > .08 && !paused && !still.matches && !document.documentElement.classList.contains('theme-spread'); if (go === running) return;
  running = go; cancelAnimationFrame(handle); if (go) { last = performance.now(); slow = 14; handle = requestAnimationFrame(tick); }
}
const button = document.getElementById('mascot-pause');
button?.addEventListener('click', () => { paused = !paused; button.textContent = paused ? 'play' : 'pause'; button.setAttribute('aria-label', paused ? 'Play the animation' : 'Pause the animation'); pace(); });

async function start() {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  P = Object.fromEntries(Object.entries(SRC).map(([k, v]) => [k, program(v)]));
  await Promise.all(Object.keys(FILES).map(async k => { tex[k] = await load(k); }));
  if (parallel) while (Object.values(P).some(({ p }) => !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) await new Promise(r => setTimeout(r, 8));
  Object.values(P).forEach(finish);
  body = grid(P.mesh, FILES.body, 7, tex.body.im); body.w = []; for (let i = 0; i < body.art.length; i += 2) body.w.push(weights(body.art[i], body.art[i + 1]));
  arm = grid(P.mesh, FILES.arm, 7, tex.arm.im); ground = grid(P.mesh, [285, 898, 680, 930], 500); for (const l of LETTERS) l.mesh = grid(P.mesh, l.box, 160);
  for (let i = 0, j = 0; i < ground.art.length; i += 2, j += 3) ground.pos.set([ground.art[i], ground.art[i + 1], 4], j);

  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  blobVao = gl.createVertexArray(); gl.bindVertexArray(blobVao);
  const at0 = gl.getAttribLocation(P.blob.p, 'a'); gl.enableVertexAttribArray(at0); gl.vertexAttribPointer(at0, 2, gl.FLOAT, false, 0, 0);
  blobBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, blobBuf); gl.bufferData(gl.ARRAY_BUFFER, inst.byteLength, gl.DYNAMIC_DRAW);
  [['pos', 3], ['shape', 4]].forEach(([n, size], i) => { const l = gl.getAttribLocation(P.blob.p, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 28, i * 12); gl.vertexAttribDivisor(l, 1); });
  gl.bindVertexArray(null);
  trail.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, trail.tex);
  for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]);

  layout();
  // let the first wisp climb before anyone sees the page
  arrived = 1e9; for (let i = 0; i < 330; i++) { cycle = .4; idleAt = grooveAt = fitAt = 1e9; simulate(1 / 60); }
  arrived = awake = clock; cycle = .4; eyes.next = clock; blinkAt = clock + 1.8; idleAt = clock + 12; grooveAt = clock + 2.4; fitAt = clock + 8; puffs.length = drops.length = rings.length = 0;
  if (still.matches) arrived = -9; else later.push({ t: clock + 1.5, run: () => act.name || perform('salute') });
  stepLetters(0); ready = true; draw(); hero.classList.add('live');

  const redraw = () => { if (!running) { tone = isDark() ? 1 : 0; draw(); } };
  new ResizeObserver(() => { layout(); stepLetters(0); draw(); }).observe(canvas);
  new MutationObserver(redraw).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(pace).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  new IntersectionObserver(([e]) => { shown = e.intersectionRatio; pace(); }, { threshold: [0, .08, .1, .3, .59, .61, .8, 1] }).observe(canvas);
  still.addEventListener('change', () => { arrived = -9; pace(); draw(); });
  pace();
}
window.mascot = { do: perform, acts: ACTS, pose, view, state: () => ({ running, easy, shown, act: act.name, sleepy, clock, puffs: puffs.length, rings: rings.length }), seek(sec) { for (let i = 0; i < sec * 60; i++) simulate(1 / 60); draw(); }, doze() { awake = clock - 60; } };
const giveUp = err => { console.warn('The mascot is showing as a still drawing.', err); hero.classList.add('flat'); };
if (gl) start().catch(giveUp); else giveUp('WebGL2 is not available');
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; pace(); hero.classList.add('flat'); });
canvas.addEventListener('webglcontextrestored', () => location.reload());
}
