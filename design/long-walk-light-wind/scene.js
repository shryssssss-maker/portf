/* The sky, clouds, field and wind. One fixed WebGL2 canvas behind the whole page.
   The world is anchored to the bottom of the page: scrolling lowers the camera
   out of the sky until the field fills the footer. */
{
  const canvas = document.getElementById('world');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // Inside another page this is a small preview: draw less, and less often.
  const embedded = window !== window.top;
  let painted; window.previewReady = new Promise(done => { painted = done; });

  if (!gl) { document.documentElement.classList.add('flat'); painted(); }
  else start();

  function start() {
    /* ---------- shared shader code ---------- */
    const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform float T, scroll, H, W, A, F, eye, hor, S; // time, distance drifted, pixel size, aspect, lens, eye height, horizon, screens above the footer
uniform vec4 ptr;                                 // pointer gust: x, z, strength, direction
uint hs(ivec2 p){ uint n = uint(p.x)*1597334677u ^ uint(p.y)*3812015801u; n = (n^(n>>15))*2246822519u; return n^(n>>13); }
float h1(ivec2 p){ return float(hs(p))/4294967295.; }
float noise(vec2 p){ ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h1(i),h1(i+ivec2(1,0)),f.x),mix(h1(i+ivec2(0,1)),h1(i+ivec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return noise(p)*.55 + noise(p*2.1+7.3)*.29 + noise(p*4.3+3.1)*.16; }
float land(vec2 p){
  float x=p.x, z=p.y;
  float h = .09*sin(x*.35+z*.5) + .06*sin(x*.8-z*.33+1.7);
  h += smoothstep(8.,22.,z)*.34*sin(z*.42+x*.07);
  h += smoothstep(14.,60.,z)*(2.7+1.5*sin(x*.045-.5)+.7*sin(x*.11+z*.1)+.22*sin(x*.31+2.));
  return h;
}
float gust(vec2 p){ // fronts of wind crossing the field from right to left
  vec2 q = vec2(p.x + T*2.9, p.y);
  float w = noise(q*vec2(.13,.2)+4.);
  float n = noise(vec2(q.x*.42 + w*2.2, q.y*.3 - w));
  return smoothstep(.38,.86,n) * (.55+.45*w);
}
vec4 project(vec3 v){ return vec4(v.x/(F*A), (v.y-eye)/F + (hor-2.*S)*v.z, v.z-3., v.z); }
vec3 field(vec2 p, float lw, float g){
  float z = p.y, far = smoothstep(9.,46.,z);
  float n = fbm(vec2(p.x*.16+z*.12, z*.62)), m = noise(vec2(p.x*.5+20., z*1.7-p.x*.2));
  vec3 mid = vec3(.365,.585,.305), lit = vec3(.49,.68,.385), dark = vec3(.285,.495,.255);
  vec3 c = mix(mid, lit, smoothstep(.50,.535,n));
  c = mix(c, dark, .75*smoothstep(.60,.63,m)*smoothstep(.56,.44,n));
  c = mix(c, lit*1.04, .5*smoothstep(.70,.72,noise(vec2(p.x*.9,z*3.1)))*(1.-far));
  // ink contours following the slope of the ground
  float k = z*.55 + .9*noise(vec2(p.x*.11,z*.12)) + .12*sin(p.x*.5);
  float d = abs(fract(k)-.5)/.55;
  float gap = smoothstep(.42,.60,noise(vec2(p.x*.55, floor(k)*7.3)));
  c = mix(c, vec3(.16,.33,.17), .75*gap*(1.-smoothstep(lw*.4, lw*1.3, d)));
  // light rolls over the bent grass, cloud shadows slide underneath
  c = mix(c, vec3(.70,.83,.52), g*.46);
  float sh = smoothstep(.50,.62,noise(vec2(p.x*.05+T*.045, z*.075)));
  c *= mix(vec3(1.), vec3(.76,.85,.87), sh*.8);
  c = mix(c, vec3(.55,.74,.55), far*.35);
  return c;
}
`;
    const programs = [];
    const mk = (vs, fs) => {
      const p = gl.createProgram();
      [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([k, src]) => {
        const s = gl.createShader(k);
        gl.shaderSource(s, HEAD + src); gl.compileShader(s);
        gl.attachShader(p, s);
      });
      gl.linkProgram(p); programs.push(p);
      const u = {};
      return { p, u: n => n in u ? u[n] : (u[n] = gl.getUniformLocation(p, n)) };
    };
    const QUAD = `out vec2 uv; void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1); uv=c; gl_Position=vec4(c*2.-1.,0.,1.); }`;

    /* ---------- sky ---------- */
    const sky = mk(QUAD, `
in vec2 uv; out vec4 o; uniform float page, jetY, iceY; // screens from the top of the page
void main(){
  float up = S + uv.y;                    // height above the footer's floor, in screens
  float y = page + 1. - uv.y;             // position on the page, in screens
  vec2 p = vec2(uv.x*A, y);
  vec3 blue = vec3(.357,.588,.769);
  vec3 c = mix(blue, vec3(.300,.535,.735), smoothstep(2.,5.,up));
  c = mix(vec3(.66,.81,.88), c, smoothstep(.2,1.5,up));
  // high thin wind, only seen as a change of light
  float j = fbm(vec2(p.x*.55+T*.075, y*3.4+.35*sin(p.x*1.1+T*.05)));
  c += .035*smoothstep(.45,.75,j);
  // flat streaks of cloud, like the one across the top of the drawing
  float band = exp(-pow((y-jetY-.06)/.17,2.)) + .85*exp(-pow((y-iceY-.03)/.12,2.));
  if(band>.02){
  float n = fbm(vec2(p.x*.75+T*.018+3., y*8.5+.7*noise(vec2(p.x*1.3+T*.018,y*3.))));
  n += .13*(noise(vec2(p.x*3.4+T*.05, y*38.))-.5) + .05*(noise(vec2(p.x*11.+T*.12, y*90.))-.5);
  float e = n - (.86-.29*band);
  float lw = 9./H*1.2;
  vec3 pale = mix(vec3(.80,.87,.90), vec3(.90,.93,.95), smoothstep(.0,.10,e));
  c = mix(c, pale, .92*smoothstep(0.,lw,e));
  c = mix(c, vec3(.46,.56,.66), .5*smoothstep(lw*1.6,0.,abs(e-lw*.6))*smoothstep(.35,.6,noise(p*vec2(3.,9.))));
  }
  // ice: long combed hairs with hooked heads
  float ib = smoothstep(.0,.22,y-iceY)*smoothstep(1.15,.6,y-iceY);
  if(ib>.01){
  vec2 q = vec2(p.x+T*.012, y); q.y += .16*pow(abs(sin(q.x*.9+.6)),2.) ;
  float hair = noise(vec2(q.x*1.4, q.y*34.))*.6 + noise(vec2(q.x*3.1+5., q.y*80.))*.4;
  float mass = smoothstep(.36,.66,fbm(vec2(q.x*.8+9., q.y*2.6)))*smoothstep(.12,.62,uv.x+.25*step(A,1.1));
  c = mix(c, vec3(.93,.96,.98), .88*ib*mass*smoothstep(.36,.68,hair));
  }
  o = vec4(c,1.);
}`);

    /* ---------- cumulus: painted once into a texture, puff by puff ---------- */
    const puff = mk(`
layout(location=0) in vec4 a; layout(location=1) in float sd; uniform vec2 size; out vec2 q; out float R, s; out vec2 wp;
void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; q=c*1.15; R=a.z; s=a.w; wp=a.xy+c*a.z*1.15;
  gl_Position=vec4(wp/size*2.-1.,0.,1.); }`, `
in vec2 q; in float R, s; in vec2 wp; out vec4 o; uniform float px;
void main(){
  float r=length(q), a=atan(q.y,q.x);
  float w=.35*noise(vec2(a*1.3+s*40.,s*9.));
  float lobes=pow(abs(sin(a*(2.+floor(s*3.))*.5+s*20.+w)),.55);
  float edge=.80+.13*lobes+.05*noise(wp*16.);
  float d=(edge-r)*R;
  float n=fbm(wp*5.+s*3.)-.5;
  float fade=smoothstep(-.80,-.15,q.y+n*.9);
  float l=q.y*.72+q.x*.38+n*1.1;
  vec3 c=vec3(.845,.880,.910);
  c=mix(c,vec3(.915,.922,.945),smoothstep(.10,.13,l));
  c=mix(c,vec3(.955,.950,.968),smoothstep(.46,.49,l));
  c=mix(vec3(.745,.805,.868),c,smoothstep(-.20,-.17,l));
  float up=smoothstep(-.35,.35,sin(a)+.25*cos(a));
  float lw=px*(.7+.9*noise(vec2(a*3.,s*30.)));
  float ink=smoothstep(lw*1.6,lw*.5,abs(d-lw))*up*smoothstep(.30,.52,noise(vec2(a*2.2+s*50.,s*7.)));
  c=mix(c,vec3(.47,.545,.64),ink*.8);
  float al=smoothstep(0.,px,d)*max(fade,ink*.6);
  o=vec4(c*al,al);
}`);
    const cloud = mk(QUAD, `
in vec2 uv; out vec4 o; uniform sampler2D tex; uniform vec2 size; uniform float drift, base, mistiness;
void main(){
  vec2 p=vec2(uv.x*A+drift, uv.y-base);
  vec2 f=vec2(noise(p*3.1+vec2(T*.05,0.)),noise(p*3.1+vec2(9.,T*.045)))-.5;
  f+=.4*(vec2(noise(p*8.+vec2(0.,T*.08)),noise(p*8.+vec2(T*.07,5.)))-.5);
  vec2 t=(p+f*.026)/size;
  vec4 c=texture(tex,vec2(t.x,clamp(t.y,.004,.996)));
  if(t.y>.99) c=vec4(0.);
  float low=smoothstep(.34,.0,p.y);
  vec3 haze=vec3(.86,.90,.925);
  c=mix(c,vec4(haze,1.),low*.72); if(p.y<0.) c=vec4(haze,1.);
  c.rgb=mix(c.rgb,vec3(.66,.79,.88)*c.a,mistiness);
  o=c;
}`);

    /* ---------- ground, grass, bushes ---------- */
    const COLS = 90, ROWS = 170;
    const ground = mk(`
uniform float ink; out vec2 w; out float vz;
void main(){
  int i=gl_VertexID; vec2 g=vec2(float(i%${COLS + 1})/${COLS}., float(i/${COLS + 1})/${ROWS}.);
  float z=1.6*pow(64./1.6,g.y);
  float x=(g.x*2.-1.)*z*F*A*1.06; w=vec2(x+scroll,z); vz=z;
  gl_Position=project(vec3(x,land(w),z));
  if(ink>0.){ gl_Position.y+=ink*2./H*z; gl_Position.z=z*(1.-3./(z*1.07)); }
}`, `
in vec2 w; in float vz; out vec4 o; uniform float ink; uniform sampler2D map;
void main(){
  if(ink>0.){ o=vec4(mix(vec3(.14,.28,.17),vec3(.30,.46,.33),smoothstep(10.,60.,vz)),1.); return; }
  float lw=clamp(fwidth(w.y)*1.1,.004,.6);
  float mz=max(w.y,1.95), wide=2.*mz*F*A*1.1+1.2;
  vec3 c;
  if(w.y<8.) c=textureLod(map,vec2((w.x-scroll)/wide+.5,log(mz/1.9)/log(46./1.9)),0.).rgb; // under the grass: the map will do
  else c=field(w,lw,gust(w));
  o=vec4(c,1.);
}`);

    // Colour (rgb) and gust (a) of the visible field, refreshed every frame. Every blade
    // reads this instead of working out the wind for itself.
    const MAPW = 768, MAPH = 384;
    const chart = mk(QUAD, `
in vec2 uv; out vec4 o;
void main(){
  float z=1.9*pow(46./1.9,uv.y), x=(uv.x-.5)*(2.*z*F*A*1.1+1.2); vec2 w=vec2(x+scroll,z);
  float g=gust(w); o=vec4(field(w,clamp(z*z*F/(H*.9)*2.,.01,.5),g*.55),g);
}`);
    const chartTex = gl.createTexture(), chartFb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, chartTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, MAPW, MAPH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, chartFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, chartTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const blade = mk(`
layout(location=0) in vec4 a; uniform float seg; uniform sampler2D map; out vec3 col;
void main(){
  float z=a.y, wide=2.*z*F*A*1.1+1.2;
  float x=mod(a.x*wide-scroll,wide)-.5*wide; vec2 w=vec2(x+scroll,z);
  vec4 look=textureLod(map,vec2(x/wide+.5,log(z/1.9)/log(46./1.9)),0.); float g=look.a;
  float clump=noise(w*vec2(1.6,2.4));
  float hgt=mix(.07,.20,a.z)*(.55+.9*clump)*(1.+.25*smoothstep(12.,30.,z));
  float flutter=.10*sin(T*4.2+a.w*6.3+w.x*2.4)*(.4+g)+.05*sin(T*7.7+a.z*40.);
  float dx=(x-ptr.x)/(.16*z+.35), dz=(z-ptr.y)/(.30*z+.25);
  float push=ptr.z*exp(-dx*dx-dz*dz);
  float bend=.30+a.w*.35+1.15*g+flutter; bend=mix(bend,1.7*ptr.w,min(push,1.)*.9);
  float t=floor(float(gl_VertexID)*.5)/seg, side=float(gl_VertexID&1)*2.-1.;
  float an=bend*(.35+.65*t);
  vec3 v=vec3(x-hgt*t*sin(an), land(w)-.012+hgt*t*max(cos(an),.12), z);
  float wd=max(.0052+.004*a.w, z*F*1.1/H)*(1.-pow(t,1.6)*.95);
  v.x+=side*wd;
  col=look.rgb;
  float near=1.-smoothstep(9.,30.,z);
  col=mix(col,col*vec3(1.17,1.13,1.10)+vec3(.015,.02,.0),t*(.35+.65*g)*(.4+.6*near));
  col*=1.-.17*(1.-t)*near;
  if(a.w>.955) col=mix(col,vec3(.14,.30,.16),.72*near); else if(a.w<.07) col=mix(col,vec3(.72,.85,.52),.55*t*near);
  gl_Position=project(v);
}`, `in vec3 col; out vec4 o; void main(){ o=vec4(col,1.); }`);

    const bush = mk(`
layout(location=0) in vec4 a; out vec2 q; out float sd;
void main(){
  float z=a.y, wide=2.*z*F*A*1.1+6.; float x=mod(a.x*wide-scroll,wide)-.5*wide;
  vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1); q=vec2(c.x*2.-1.,c.y); sd=a.w;
  float s=.35+a.z*a.z*.95;
  gl_Position=project(vec3(x+(c.x*2.-1.)*s*1.5-c.y*.1*sin(T*1.7+a.w*9.)*s, land(vec2(x+scroll,z))-.12+c.y*s*1.25, z));
}`, `
in vec2 q; in float sd; out vec4 o;
void main(){
  float r=1e3; for(int i=0;i<7;i++){ float f=float(i); vec2 c=vec2((f-3.)*.23,.18+.42*h1(ivec2(i,int(sd*999.)))*(1.-abs(f-3.)*.2)); r=min(r,length((q-c)*vec2(1.,1.15))-(.17+.11*h1(ivec2(i+9,int(sd*777.))))); }
  r+=.07*(noise(q*13.+sd*50.)-.5);
  float a=smoothstep(.02,-.02,r); if(a<.02) discard;
  float l=q.y+.3*q.x+.35*noise(q*9.+sd*20.);
  vec3 c=mix(vec3(.17,.33,.21),vec3(.27,.47,.27),smoothstep(.50,.56,l));
  c=mix(vec3(.12,.23,.17),c,smoothstep(0.,-.06,r));
  o=vec4(c*a,a);
}`);

    /* ---------- wind lines, drifting seeds ---------- */
    const streak = mk(`
layout(location=0) in vec4 a; uniform float total; out float al, sd;
vec2 path(float s,float k){ // a long line with one loose curl in it
  float on=step(.45,k), c=clamp((s-.35-.2*k)/.20,0.,1.), an=c*6.2832;
  float m=s-on*.185*c;                     // drifting pauses while the line curls over itself
  float x=1.5-m*3.4, y=.055*sin(m*5.+k*9.)+.02*sin(m*13.+k*4.);
  vec2 loop=on*vec2(-sin(an),1.-cos(an))*(.030+.045*k)*(1.-.25*c);
  return vec2(x*max(A,.9)*.62+A*.5-.3+loop.x, y+loop.y);
}
void main(){
  float u=floor(float(gl_VertexID)*.5)/90., side=float(gl_VertexID&1)*2.-1.;
  float life=fract(T*(.050+.035*a.z)+a.x), s=life*1.5-.5+u*.5;
  vec2 p=path(s,a.w), q=path(s+.004,a.w), d=normalize(q-p+1e-6);
  p+=vec2(-d.y,d.x)*side*sin(3.1416*u)*(.0011+.0012*a.z);
  float y=a.y*total-(S);                        // a.y runs over the whole height of the page
  al=sin(3.1416*u)*smoothstep(0.,.12,life)*smoothstep(1.,.85,life)*step(-.4,y)*step(y,1.4);
  gl_Position=vec4(p.x/A*2.-1.,(p.y+y)*2.-1.,0.,1.); sd=a.z;
}`, `in float al, sd; out vec4 o; void main(){ float a=al*(.34+.3*sd); o=vec4(a); }`);

    const seed = mk(`
layout(location=0) in vec4 a; out vec2 q; out float kd; out float al;
void main(){
  float dp=.45+a.z*.9, sp=.035+.05*a.w;
  float y0=fract(a.y+S*dp*.5 - T*.006*(a.w-.35)) ;
  vec2 p=vec2(1.1-1.2*fract(a.x+T*sp*dp/max(A,.7)), y0*1.1-.05);
  p.y+=.03*sin(T*.7+a.x*30.)+.012*sin(T*1.9+a.y*50.);
  kd=a.w; float ground=1.-smoothstep(.2,1.,S);
  al=kd>.45?ground*step(p.y,.75):.9; float s=(kd>.45?.0042:.0085)*(.35+a.z*a.z*1.1);
  float an=T*(.6+a.z)+a.x*20.; if(kd<=.45) an=.35*sin(T*.8+a.x*20.);
  vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; q=c;
  if(kd>.45) c.y*=.34+.2*sin(T*2.+a.x*50.);
  c=mat2(cos(an),sin(an),-sin(an),cos(an))*c*s;
  gl_Position=vec4((p.x+c.x/A)*2.-1.,(p.y+c.y)*2.-1.,0.,1.);
}`, `
in vec2 q; in float kd, al; out vec4 o;
void main(){
  if(kd>.45){ float d=abs(q.y)-(1.-q.x*q.x)*.8; float a=smoothstep(.1,-.1,d)*al; o=vec4(mix(vec3(.28,.48,.25),vec3(.62,.78,.42),step(0.,q.y))*a,a); return; }
  // dandelion seed: a stalk under a small parasol of hairs
  vec2 p=q-vec2(0.,.15); float r=length(p), an=atan(p.y,p.x), a=0.;
  if(p.y>-.05) a=smoothstep(.34,.0,abs(fract(an*2.55)-.5)/1.*r*2.)*smoothstep(.85,.6,r)*.95;
  a=max(a,smoothstep(.09,.03,abs(q.x))*step(-.9,q.y)*step(q.y,.2));
  a=max(a,smoothstep(.17,.09,length((q-vec2(0.,-.85))*vec2(1.,.6))));
  o=vec4(vec3(.985,.99,1.)*a,a)*al;
}`);

    /* ---------- the same land and gusts, in JS, for the camera and the sound ---------- */
    const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
    const mix = (a, b, t) => a + (b - a) * t;
    const { sin } = Math;
    const land = (x, z) => .09 * sin(x * .35 + z * .5) + .06 * sin(x * .8 - z * .33 + 1.7) + ss(8, 22, z) * .34 * sin(z * .42 + x * .07)
      + ss(14, 60, z) * (2.7 + 1.5 * sin(x * .045 - .5) + .7 * sin(x * .11 + z * .1) + .22 * sin(x * .31 + 2));
    const hash = (x, y) => { let n = (Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801)) >>> 0; n = Math.imul(n ^ (n >>> 15), 2246822519) >>> 0; return ((n ^ (n >>> 13)) >>> 0) / 4294967295; };
    const noise = (x, y) => {
      const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f *= f * (3 - 2 * f); g *= g * (3 - 2 * g);
      return mix(mix(hash(i, j), hash(i + 1, j), f), mix(hash(i, j + 1), hash(i + 1, j + 1), f), g);
    };
    const gustAt = (x, z, t) => {
      const q = x + t * 2.9, w = noise(q * .13 + 4, z * .2 + 4);
      return ss(.38, .86, noise(q * .42 + w * 2.2, z * .3 - w)) * (.55 + .45 * w);
    };

    /* ---------- buffers ---------- */
    let r = 20261222;
    const rand = () => { r = Math.imul(r ^ (r >>> 15), 2246822519) + 0x6d2b79f5 | 0; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
    const vao = (data, sizes, div = 1) => {
      const v = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(v);
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const st = sizes.reduce((x, y) => x + y) * 4; let off = 0;
      sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, st, off); gl.vertexAttribDivisor(i, div); off += n * 4; });
      return { v, b };
    };
    const random4 = n => Float32Array.from({ length: n * 4 }, rand);
    const empty = gl.createVertexArray();

    const small = Math.min(innerWidth, innerHeight) < 600 || (navigator.hardwareConcurrency || 8) <= 4;
    const MAX = small ? 42000 : 76000;
    // Each blade is [place across, distance, two random numbers], sorted far to near.
    const list = new Float32Array(MAX * 4), depth = new Float32Array(MAX);
    for (let i = 0; i < MAX; i++) {
      list[i * 4] = rand(); depth[i] = 1 / mix(1 / 2.05, 1 / 44, Math.pow(rand(), .58));
      list[i * 4 + 2] = rand(); list[i * 4 + 3] = rand();
    }
    depth.sort().reverse(); depth.forEach((z, i) => { list[i * 4 + 1] = z; });
    const grass = vao(list, [4]);
    let field = list, count = MAX; // the blades in use
    const cut = z => { let a = 0, b = count; while (a < b) { const m = a + b >> 1; field[m * 4 + 1] > z ? a = m + 1 : b = m; } return a; };
    let thin = 1; // share of blades drawn, lowered evenly on slow machines
    const plant = share => {
      thin = share; field = new Float32Array(MAX * 4); count = 0;
      for (let i = 0, k = 0; i < MAX; i++) if ((k = (k + .6180339887) % 1) < share) field.set(list.subarray(i * 4, i * 4 + 4), count++ * 4);
      gl.bindBuffer(gl.ARRAY_BUFFER, grass.b); gl.bufferData(gl.ARRAY_BUFFER, field.subarray(0, count * 4), gl.STATIC_DRAW);
    };

    const bushes = Array.from({ length: 46 }, () => [rand(), 30 + 30 * Math.sqrt(rand()), rand(), rand()]).sort((a, b) => b[1] - a[1]);
    const bushV = vao(new Float32Array(bushes.flat()), [4]);
    const seedV = vao(random4(44), [4]);
    const lineV = vao(new Float32Array(Array.from({ length: 22 }, (_, i) => [rand(), (i + rand()) / 22, rand(), rand()]).flat()), [4]);

    const gridV = gl.createVertexArray(); gl.bindVertexArray(gridV);
    const idx = [];
    for (let j = ROWS - 1; j >= 0; j--) for (let i = 0; i < COLS; i++) { const a = j * (COLS + 1) + i, b = a + COLS + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);

    /* ---------- cloud painting ---------- */
    // A bank is a repeating skyline of towers [centre, height, half width] in screens.
    const bank = (width, height, towers, count, lump) => {
      const top = x => towers.reduce((m, [c, h, w]) => {
        let d = Math.abs(x - c); d = Math.min(d, width - d) / w;
        return Math.max(m, h * Math.sqrt(Math.max(0, 1 - d * d)));
      }, .20 + .05 * sin(x * 7));
      const ps = [];
      for (let i = 0; i < count; i++) {
        const x = rand() * width, t = Math.min(top(x), height * .94), edge = i < count * .38;
        const y = edge ? t * (.9 + rand() * .1) : t * Math.pow(rand(), .75);
        const R = edge ? lump * (.45 + rand() * .5) : lump * (.8 + 1.15 * rand() * (1 - y / t * .5));
        ps.push([x, Math.min(y - R * .55, height - R * 1.1), R, rand()]);
      }
      for (let i = 0; i < count * .3; i++) { // a solid body behind the detail
        const x = rand() * width, t = Math.min(top(x), height * .94), R = Math.min(lump * 1.5, t * .5);
        ps.push([x, Math.max(0, (t - R * 1.15)) * rand(), R, rand()]);
      }
      ps.sort((a, b) => (b[1] + b[2] * .6) - (a[1] + a[2] * .6));
      const all = [];
      ps.forEach(p => { [-width, 0, width].forEach(o => { const x = p[0] + o; if (x > -p[2] * 1.3 && x < width + p[2] * 1.3) all.push(x, p[1], p[2], p[3], p[3]); }); });
      return { width, height, puffs: all, n: all.length / 5, ...vao(new Float32Array(all), [4, 1]), tex: null };
    };
    // Sized for the widest screens; narrow ones simply see less of the bank at once.
    const main = bank(4.6, 1.5, [[.62, 1.34, .72], [1.25, .92, .5], [1.95, .52, .5], [2.75, .78, .46], [3.35, 1.12, .55], [3.95, .74, .5], [4.4, .95, .5]], 250, .15);
    const back = bank(3.7, 1.0, [[.5, .62, .42], [1.5, .86, .5], [2.3, .50, .5], [3.1, .74, .46]], 130, .10);
    // Painting a whole bank at once stalls the graphics card, so it is spread over frames.
    const jobs = [];
    const paint = (b, H) => {
      const maxT = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 4096), k = Math.min(H, maxT / b.width);
      const w = Math.round(b.width * k), h = Math.round(b.height * k);
      const old = jobs.findIndex(j => j.b === b);
      if (old >= 0) { const [j] = jobs.splice(old, 1); gl.deleteFramebuffer(j.fb); if (j.tex !== b.tex) gl.deleteTexture(j.tex); }
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (!b.tex) b.tex = tex; // the first time, let it build up in view; later, swap when done
      jobs.push({ b, tex, fb, w, h, k, at: 0 });
    };
    let budget = 1e6; // pixels of puff to paint per frame, adjusted to the machine
    const paintSome = ms => {
      budget = Math.min(6e6, Math.max(3e5, budget * (ms > 20 ? .7 : 1.15)));
      let left = budget;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST);
      while (jobs.length && left > 0) {
        const j = jobs[0], { b, k } = j, from = j.at;
        while (j.at < b.n && left > 0) left -= (2.3 * b.puffs[j.at++ * 5 + 2] * k) ** 2;
        gl.bindFramebuffer(gl.FRAMEBUFFER, j.fb); gl.viewport(0, 0, j.w, j.h);
        gl.useProgram(puff.p); gl.uniform2f(puff.u('size'), b.width, b.height); gl.uniform1f(puff.u('px'), Math.max(1.15 / k, .0014));
        gl.bindVertexArray(b.v); gl.bindBuffer(gl.ARRAY_BUFFER, b.b);
        gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, from * 20); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, from * 20 + 16);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, j.at - from);
        if (j.at < b.n) continue;
        gl.deleteFramebuffer(j.fb); jobs.shift();
        if (b.tex !== j.tex) { gl.deleteTexture(b.tex); b.tex = j.tex; }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };

    const SPOT = [.5, 7.6], SPEED = .2; // where the camera looks (x, z in metres) and how fast it drifts

    /* ---------- view ---------- */
    const v = { H: 1, W: 1, A: 1, F: .35, hor: -.2, page: 0, S: 0, max: 0, jet: 0, ice: 0, total: 5 };
    // A preview is shown at about .8 of its size, so on a normal screen it needs fewer pixels.
    const full = embedded ? Math.min(1, (devicePixelRatio || 1) * .85) : Math.min(devicePixelRatio || 1, small ? 1.6 : 1.75);
    let scale = full, cssH = 1, paintedH = 0;
    const resize = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
      const nw = Math.round(w * scale), nh = Math.round(h * scale);
      cssH = h; v.max = document.documentElement.scrollHeight - innerHeight; v.total = v.max / h + 1;
      const at = id => (document.getElementById(id).getBoundingClientRect().top + scrollY) / h;
      v.jet = at('jet'); v.ice = at('ice');
      // The clouds depend on the window, not on the quality level, so changing level never repaints them.
      if (Math.abs(h - paintedH) > paintedH * .08) { paintedH = h; paint(main, h * full); paint(back, h * full * .8); }
      if (nw === canvas.width && nh === canvas.height) return;
      canvas.width = nw; canvas.height = nh;
      Object.assign(v, { W: nw, H: nh, A: nw / nh }); v.F = Math.min(.5, Math.max(.35, .205 / v.A));
    };

    /* ---------- pointer: a hand through the grass ---------- */
    const ptr = { x: 0, z: 5, on: 0, dir: 1, px: null };
    addEventListener('pointermove', e => {
      const ny = 1 - 2 * e.clientY / cssH, dn = v.hor - 2 * v.S - ny;
      if (ptr.px !== null) { const d = e.clientX - ptr.px; if (Math.abs(d) > .5) ptr.dir += (Math.sign(-d) - ptr.dir) * .25; ptr.on = Math.min(1.15, ptr.on + Math.abs(d) * .02); }
      ptr.px = e.clientX;
      if (dn > .03) { ptr.z = Math.min(40, .96 / (dn * v.F)); ptr.x = (2 * e.clientX / innerWidth - 1) * ptr.z * v.F * v.A; } else ptr.on *= .5;
    }, { passive: true });

    /* ---------- frame ---------- */
    let T = 40, drifted = 0, last = 0, playing = !calm.matches, dirty = true, shown = -1, wind = .4;
    const use = (p, eye) => {
      gl.useProgram(p.p); const u = p.u, f = (n, x) => gl.uniform1f(u(n), x);
      f('T', T); f('scroll', drifted); f('H', v.H); f('W', v.W); f('A', v.A); f('F', v.F); f('eye', eye); f('hor', v.hor); f('S', v.S);
      gl.uniform4f(u('ptr'), ptr.x, ptr.z, ptr.on, ptr.dir);
      return u;
    };
    const blades = (eye, from, to, seg) => {
      const n = to - from; if (n <= 0) return;
      const u = use(blade, eye); gl.uniform1f(u('seg'), seg);
      gl.bindTexture(gl.TEXTURE_2D, chartTex); gl.bindVertexArray(grass.v); gl.bindBuffer(gl.ARRAY_BUFFER, grass.b); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, from * 16);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, seg * 2 + 2, n);
    };
    function draw() {
      v.page = scrollY / cssH; v.S = Math.max(0, (v.max - scrollY) / cssH);
      const eye = .96 + land(drifted + SPOT[0], SPOT[1]);
      gl.disable(gl.DEPTH_TEST);
      if (v.S < .75) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, chartFb); gl.viewport(0, 0, MAPW, MAPH); gl.disable(gl.BLEND);
        use(chart, eye); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
      gl.viewport(0, 0, v.W, v.H); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(empty);
      // Nothing of the sky shows below the lowest ridge.
      const ridge = Math.floor((.5 + v.hor / 2 - v.S - .10) * v.H);
      if (ridge > 0) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, ridge, v.W, v.H - ridge); }
      let u = use(sky, eye);
      gl.uniform1f(u('page'), v.page); gl.uniform1f(u('jetY'), v.jet); gl.uniform1f(u('iceY'), v.ice);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      const flatHor = .5 + v.hor / 2;
      const layer = (b, par, drift, up, mist) => {
        const base = flatHor + up - v.S * par; if (base + b.height < 0 || base > 1) return;
        u = use(cloud, eye); gl.uniform2f(u('size'), b.width, b.height); gl.uniform1f(u('drift'), drift); gl.uniform1f(u('base'), base); gl.uniform1f(u('mistiness'), mist);
        gl.bindTexture(gl.TEXTURE_2D, b.tex); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      layer(back, .60, T * .0035 + 1.2 - v.A * .3, .05, .42);
      layer(main, .70, T * .0065 + .1 + Math.max(0, .5 - v.A * .3), -.02, 0);

      gl.disable(gl.SCISSOR_TEST);

      const lines = () => {
        u = use(streak, eye); gl.uniform1f(u('total'), v.total); gl.bindVertexArray(lineV.v);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 182, 22);
      };
      if (v.S < .75) {
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(gridV);
        u = use(ground, eye); gl.bindTexture(gl.TEXTURE_2D, chartTex);
        gl.uniform1f(u('ink'), Math.max(1.2, v.H / 700)); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
        gl.uniform1f(u('ink'), 0); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
        gl.depthMask(false);
        use(bush, eye); gl.bindVertexArray(bushV.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, bushes.length);
        const a = cut(17), b = cut(11), c = cut(6);
        blades(eye, 0, a, 1); blades(eye, a, b, 2); blades(eye, b, c, 3); blades(eye, c, count, 5);
        gl.disable(gl.DEPTH_TEST);
      }
      lines();
      use(seed, eye); gl.bindVertexArray(seedV.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 44);
      gl.bindVertexArray(null);
    }

    // Steady pace: the wind does not need more than this. Scrolling still draws every frame.
    const GAP = embedded ? 1000 / 30 : 1000 / 60;

    // Keep it smooth: whenever a second of frames runs long, step down one level.
    const LEVELS = embedded ? [[9, .5], [.85, .45], [.7, .4], [.55, .3]] : [[9, 1], [1.25, .85], [1, .75], [.85, .6], [.7, .5], [.55, .4]]; // resolution cap, share of blades
    const failed = new Set(); let level = 0, times = [], span = 0, warm = 0, stalls = 0;
    const setLevel = n => {
      level = Math.min(LEVELS.length - 1, Math.max(0, n)); times = []; span = 0;
      const k = Math.min(full, LEVELS[level][0]); if (LEVELS[level][1] !== thin) plant(LEVELS[level][1]);
      if (k !== scale) { scale = k; resize(); } else if (level && n < LEVELS.length && LEVELS[level][0] >= full) setLevel(n + 1);
    };
    const pace = ms => {
      // One long gap is a pause, such as a tab switch. Several in a row mean the machine is swamped.
      if (document.hidden || ms < 700) stalls = 0;
      else if (++stalls > 1 && level < LEVELS.length - 1) { stalls = 0; failed.add(level); setLevel(LEVELS.length - 1); return; }
      if (ms > 700 || document.hidden || jobs.length || warm < 1800) { warm += Math.min(ms, 400); times = []; span = 0; return; }
      times.push(ms); span += ms;
      if (span < 1100 || times.length < 6) return;
      const mid = times.sort((x, y) => x - y)[times.length >> 1];
      times = []; span = 0;
      if (mid > GAP * 1.5 && level < LEVELS.length - 1) { failed.add(level); setLevel(level + (mid > GAP * 4 ? 2 : 1)); }
      else if (mid < GAP * 1.1 && level && !failed.has(level - 1)) setLevel(level - 1);
    };

    function frame(now) {
      requestAnimationFrame(frame);
      const ms = now - last;
      if (ms < GAP - 3 && shown === scrollY && !dirty && !jobs.length) return;
      last = now;
      if (jobs.length) {
        paintSome(ms); dirty = true;
        if (embedded && jobs.length) return; // the gallery shows a still until this is done
      }
      const dt = Math.min(.05, ms / 1000);
      if (playing) {
        T += dt; drifted += SPEED * dt;
        wind += (gustAt(drifted + SPOT[0], SPOT[1], T) - wind) * Math.min(1, dt * 2.2);
        ptr.on *= Math.exp(-dt * 1.5);
        pace(ms);
      } else if (!dirty && shown === scrollY) return;
      shown = scrollY; dirty = false;
      draw();
      if (!jobs.length) painted();
      if (World.onwind) World.onwind(wind, v.S);
    }

    const World = window.World = {
      get playing() { return playing; },
      set playing(on) { playing = on; dirty = true; },
      onwind: null, draw, setLevel,
      stats: () => ({ level, scale, thin, W: v.W, H: v.H, S: v.S, err: gl.getError() })
    };
    const remeasure = () => { resize(); dirty = true; };
    const ro = new ResizeObserver(remeasure); ro.observe(canvas); ro.observe(document.body);
    calm.addEventListener('change', () => { World.playing = !calm.matches; dispatchEvent(new Event('windchange')); });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); document.documentElement.classList.add('flat'); });
    canvas.addEventListener('webglcontextrestored', () => location.reload());
    resize();
    if (embedded) plant(LEVELS[0][1]);
    gl.clearColor(.357, .588, .769, 1); gl.clear(gl.COLOR_BUFFER_BIT);

    // Let the shaders compile in the background before the first frame.
    const parallel = gl.getExtension('KHR_parallel_shader_compile');
    (function begin() {
      if (gl.isContextLost()) return;
      if (parallel && !programs.every(p => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) { setTimeout(begin, 16); return; }
      programs.forEach(p => { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(p)); });
      last = performance.now(); requestAnimationFrame(frame);
    })();
  }
}
