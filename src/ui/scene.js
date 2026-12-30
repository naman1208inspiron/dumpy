// The home of the app: a globe made of the person's own photos and videos, in a wider space of them that fills the
// window. It opens as a galaxy of photos that gathers into the globe. Threads of light run between photos taken close
// together, and waves pass over the surface. Zooming goes through the surface into the middle, where the photos form
// a wall all around, in the order they were taken. Plain WebGL; nothing runs while the window is hidden or a page has
// no use for it.
const GLOBE = 132, FIELD = 260, COUNT = GLOBE + FIELD, CELLS = 12, CELL = 192, LIVE = 3, CW = 256, CH = 312, SHOTS = 36, RATE = 12, DUST = 900, TRAIL = 44, THREADS = 3;
export const ROOM = CELLS * CELLS; // how many different photos fit
export const AROUND = GLOBE; // how many stand around the person inside
const TAU = Math.PI * 2, ASPECT = 1.22, F = 2.05, R = 2.4, GATHER = 2.3, DONE = 5.2;
const ease = k => k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2, out = k => 1 - (1 - k) ** 4, mix = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const near = (a, b) => ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI, turn = (a, b, k) => a + near(a, b) * k;
const rnd = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

// Where everything starts: three arms of a flat, slowly turning galaxy.
const galaxy = i => { const k = rnd(i + 31), r = .7 + k ** .7 * 8.5, a = i % 3 * TAU / 3 + r * .55 + (rnd(i + 7) - .5) * .8; return [Math.sin(a) * r, (rnd(i + 77) - .5) * (.3 + r * .12), Math.cos(a) * r, rnd(i + 600) * TAU, (rnd(i + 800) - .5) * 1.2, .24 + rnd(i + 3) * .2]; };
// The space around the globe.
const field = i => { const a = i * 2.39996, r = 4 + rnd(i + 31) * 7.5; return [Math.sin(a) * r, (rnd(i + 77) - .5) * (6 + r * .75), Math.cos(a) * r, a + Math.PI + (rnd(i + 5) - .5) * .9, (rnd(i + 9) - .5) * .5, .42 + rnd(i + 3) * .55]; };
// Inside: nine level rows, from straight ahead up to nearly overhead. Sorted by direction, so time runs around the room.
const WALL = [[0, 22], [19, 21], [-19, 21], [38, 17], [-38, 17], [57, 12], [-57, 12], [74, 5], [-74, 5]].flatMap(([e, n], row) => Array.from({ length: n }, (_, j) => ({ a: (j + row % 2 * .5) / n * TAU, el: e * Math.PI / 180 }))).sort((p, q) => p.a - q.a);

const VS = `#version 300 es
in vec2 q; in vec4 m0,m1,m2,m3; in vec4 info; in float glow; uniform mat4 proj; out vec2 uv; out float lit; out float far; out float hot; flat out vec4 tile;
void main(){ mat4 m=mat4(m0,m1,m2,m3); vec4 w=m*vec4(q,0.,1.); vec3 n=normalize(m2.xyz); lit=dot(n,normalize(-w.xyz)); far=-w.z; hot=glow; uv=vec2(q.x*(lit<0.?-1.:1.)+.5,.5-q.y/${ASPECT}); tile=info; gl_Position=proj*w; }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DArray; in vec2 uv; in float lit; in float far; in float hot; flat in vec4 tile; uniform sampler2D atlas; uniform sampler2DArray v0,v1,v2; uniform vec3 a,b,shot,on; uniform float fade,pale,inner,back; out vec4 o;
void main(){ vec2 h=vec2(.5,.5*${ASPECT}),p=(uv-.5)*vec2(1.,${ASPECT}),d2=abs(p)-h+.07; float d=length(max(d2,0.))+min(max(d2.x,d2.y),0.)-.07,aa=fwidth(d),m=1.-smoothstep(-aa,aa*.5,d);
 float face=abs(lit),fog=1.-smoothstep(5.,19.,far-back)*.9,rim=smoothstep(-.03,-.004,d),sheen=smoothstep(.55,1.,1.-abs(uv.x+uv.y*.6-.75))*.10;
 vec3 glass=mix(b,a,clamp(1.1-uv.y,0.,1.)); vec4 g=vec4(glass*(.24+.3*face)+sheen,.34);
 vec2 cell=vec2(mod(tile.x,${CELLS}.),floor(tile.x/${CELLS}.)); vec3 t=texture(atlas,(cell+clamp(uv,.02,.98))/${CELLS}.).rgb;
 if(tile.y>-.5){ if(tile.y<.5) t=mix(t,texture(v0,vec3(uv,shot.x)).rgb,on.x); else if(tile.y<1.5) t=mix(t,texture(v1,vec3(uv,shot.y)).rgb,on.y); else t=mix(t,texture(v2,vec3(uv,shot.z)).rgb,on.z); }
 vec4 ph=vec4(t*(.46+.6*face)*(1.+.12*hot)*mix(1.,.80+.12*hot,inner)+sheen*.6*(1.-inner),.97); vec4 c=mix(g,ph,tile.z);
 c.rgb+=rim*mix(vec3(1.),a,.4)*(.16+.5*(1.-face)+.6*hot); if(lit<0.) c=vec4(mix(c.rgb,glass*.3,.5*(1.-inner)),c.a*mix(.72,1.,inner));
 c.rgb=mix(mix(vec3(.012),vec3(.93),pale),c.rgb,.1+.9*fog); float al=c.a*m*tile.w*fade; o=vec4(c.rgb*al,al); }`;
// The room behind it all: almost black, with a slow drift of coloured light and a thin glow where the globe ends.
const BV = `#version 300 es
in vec2 q; out vec2 p; void main(){ p=q; gl_Position=vec4(q,0.,1.); }`;
const BF = `#version 300 es
precision highp float; in vec2 p; uniform vec3 a,b,ball; uniform vec4 info; out vec4 o;
void main(){ float t=info.x; vec2 s=vec2(p.x*info.y,p.y),c=s-ball.xy; float d=length(c); vec2 w=s*.9; for(float i=1.;i<4.;i++) w+=sin(w.yx*1.6+vec2(t*.09,-t*.07)*i+i)*.55;
 float v=pow(.5+.5*sin(w.x+w.y*1.3),4.),e=d-ball.z,g=.55+.45*sin(atan(c.y,c.x)*2.-t*.5);
 float rim=(e>0.?exp(-e*4.6):exp(e*16.))*g*.22*info.w; vec3 col=mix(b,a,v*.5)*v*.075+mix(b,a,.55)*rim; col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/200.;
 o=vec4(max(col,0.),0.)*(1.-info.z)+vec4(mix(b,a,.6),1.)*(v*.10+rim*.7)*info.z; }`;
const DV = `#version 300 es
in vec4 s; uniform mat4 proj; uniform vec4 cam; uniform vec2 px; out float al;
void main(){ float seed=fract(s.w*13.7),an=s.y+cam.w*(.03+.10/s.x)+cam.x*.25,pt=cam.y*.5; vec3 p=vec3(sin(an)*s.x,s.z+sin(cam.w*.3+seed*20.)*.12,cos(an)*s.x); p=vec3(p.x,p.y*cos(pt)-p.z*sin(pt),p.y*sin(pt)+p.z*cos(pt)-cam.z); float d=-p.z; al=smoothstep(.2,1.2,d)*(.18+.5*seed)*(.65+.35*sin(cam.w*(.6+seed*1.6)+seed*40.))*px.y; gl_Position=proj*vec4(p,1.); gl_PointSize=min(9.,px.x*(.9+2.6*seed*seed)*7./max(d,.5)); }`;
const CV = `#version 300 es
in vec4 s; in float z; uniform mat4 proj; uniform vec2 px; out float al; void main(){ al=s.w; gl_Position=proj*vec4(s.xyz,1.); gl_PointSize=px.x*z*7./max(-s.z,.5); }`;
const PF = `#version 300 es
precision highp float; in float al; uniform vec3 a; uniform float pale; out vec4 o; void main(){ float k=1.-smoothstep(0.,.5,length(gl_PointCoord-.5)); k*=k*al; o=vec4(mix(mix(vec3(1.),a,.45),a*.55,pale)*k,k*pale); }`;

// Clear glass balls travel around everything, at their own heights.
const ORBS = 7;
const OV = `#version 300 es
in vec4 s; in vec2 k; uniform mat4 proj; uniform vec4 cam; uniform vec3 view; out float al; out float seed; out vec2 c;
void main(){ float an=s.y+cam.w*k.x+cam.x*.4,pt=cam.y*.7; vec3 p=vec3(sin(an)*s.x,s.z+sin(cam.w*.31+s.y*7.)*.22,cos(an)*s.x); p=vec3(p.x,p.y*cos(pt)-p.z*sin(pt),p.y*sin(pt)+p.z*cos(pt)); al=view.z*step(0.,p.z*view.y); seed=k.y; vec4 q=vec4(p.xy,p.z-cam.z,1.); c=p.xy; al*=smoothstep(.6,1.6,-q.z); gl_Position=proj*q; gl_PointSize=min(300.,s.w*view.x/max(-q.z,.3)); }`;
const OF = `#version 300 es
precision highp float; in float al; in float seed; in vec2 c; uniform vec3 a,b; uniform float pale,time; out vec4 o;
void main(){ vec2 p=(gl_PointCoord-.5)*2.04; p.y=-p.y; float r2=dot(p,p); if(r2>1.) discard; float z=sqrt(1.-r2),f=pow(1.-z,2.6); vec3 n=vec3(p,z); float e=smoothstep(1.,.955,r2);
 vec3 film=.5+.5*cos(6.2831*(vec3(0.,.12,.28)+f*1.1+seed+p.y*.18+time*.03)); film=mix(film,mix(b,a,.5+.5*n.y),.62);
 float key=pow(max(dot(n,normalize(vec3(-.5,.62,.6))),0.),42.),soft=smoothstep(.25,.95,dot(n,normalize(vec3(-.35,.75,.25))))*.16,low=pow(max(dot(n,normalize(vec3(.45,-.72,.35))),0.),5.)*.42,bar=smoothstep(.09,.0,abs(p.x*.8+p.y*.5+.42-.12*p.y*p.y))*smoothstep(1.,.3,r2)*.10;
 vec3 g=film*(f*1.15+low)+vec3(key*1.1+soft+bar); float k=clamp(f*.72+low*.3+key+soft*.6+.05,0.,1.)*e*al; o=vec4(g*e*al,k); o=mix(o,vec4(mix(film*.75,vec3(1.),key),1.)*clamp(f+low+key+.10,0.,1.)*e*al,pale); }`;
// Lights far out of focus, in the shape of a lens opening.
const BOKEH = 20;
const KV = `#version 300 es
in vec4 s; uniform mat4 proj; uniform vec4 cam; uniform vec3 view; out float al; out float seed; void main(){ float t=cam.w; vec2 p=vec2(mod(s.x+t*(.008+.012*s.w)+cam.x*.05*s.w,1.3)-.15,s.y+.05*sin(t*.12+s.x*20.)+cam.y*.05); seed=s.w; al=view.z*(.35+.65*pow(.5+.5*sin(t*(.13+.2*s.z)+s.x*40.),2.)); gl_Position=vec4(p*2.-1.,0.,1.); gl_PointSize=view.x*(.05+.13*s.z*s.z); }`;
const KF = `#version 300 es
precision highp float; in float al; in float seed; uniform vec3 a,b; uniform float pale; out vec4 o; void main(){ vec2 p=gl_PointCoord*2.-1.; float t=.35+seed; p=mat2(cos(t),-sin(t),sin(t),cos(t))*p; vec2 q=abs(p); float d=max(q.x*.866+q.y*.5,q.y),e=smoothstep(.93,.86,d); float k=e*(.55+.45*smoothstep(.55,.9,d))*al*.085; o=vec4(mix(b,a,.35+.65*seed)*k,k*pale); }`;
// Fireworks: when a backup is complete, and through the night of the new year.
const SPARKS = 150, PARTY = [[1, .56, .7], [.31, .88, .69], [.79, .61, 1], [1, .58, .44], [.94, .94, .97]];
const XV = `#version 300 es
in vec4 s; uniform mat4 proj; uniform vec4 shell; uniform vec4 look; uniform vec2 px; out float al; void main(){ float t=max(0.,shell.w-look.x),d=1.-exp(-t*2.3); vec3 p=shell.xyz+s.xyz*look.y*d*(.72+.28*s.w); p.y-=.36*t*t; al=(1.-smoothstep(.9+.7*s.w,1.5+.8*s.w,t))*look.z*(.55+.45*sin(t*26.*(.5+s.w)+s.w*50.)*step(.8,t)); gl_Position=proj*vec4(p,1.); gl_PointSize=px.x*look.w*78./max(-p.z,.5); }`;

const XF = `#version 300 es
precision highp float; in float al; uniform vec3 a; uniform float pale; out vec4 o; void main(){ float d=length(gl_PointCoord-.5)*2.,core=1.-smoothstep(.0,.34,d),halo=pow(max(0.,1.-d),2.2); float k=(core+halo*.55)*al; o=vec4(mix(a,vec3(1.),core*.75*(1.-pale))*k,k*pale); }`;

export function createScene(canvas, { onOpen = () => {}, onInside = () => {}, onGaze = () => {}, onDoor = () => {}, sharp = 1.5, drift = 0, room = 1.42, clip = id => `vault://view/${id}` } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'low-power' }); if (!gl) return null;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const program = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS), u = {}; for (let i = 0; i < n; i++) { const x = gl.getActiveUniform(p, i).name; u[x] = gl.getUniformLocation(p, x); } return { p, u }; };
  // One vertex list with its buffer: attributes are [name, size]; step 1 means once per tile.
  const shape = (pr, bytes, attrs, use, vao = gl.createVertexArray(), step = 0) => { gl.bindVertexArray(vao); const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, bytes, use || gl.STATIC_DRAW); const stride = attrs.reduce((n, x) => n + x[1] * 4, 0); let at = 0; for (const [name, size] of attrs) { const l = gl.getAttribLocation(pr.p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride, at); if (step) gl.vertexAttribDivisor(l, 1); at += size * 4; } return { vao, buf }; };
  const hy = ASPECT / 2, main = program(VS, FS), back = program(BV, BF), dust = program(DV, PF), light = program(CV, PF), orb = program(OV, OF), blur = program(KV, KF), spark = program(XV, XF), data = new Float32Array(COUNT * 21), trail = new Float32Array(THREADS * TRAIL * 5);
  const sTiles = shape(main, new Float32Array([-.5, -hy, .5, -hy, -.5, hy, .5, hy]), [['q', 2]]), sData = shape(main, data.byteLength, [['m0', 4], ['m1', 4], ['m2', 4], ['m3', 4], ['info', 4], ['glow', 1]], gl.DYNAMIC_DRAW, sTiles.vao, 1), sBack = shape(back, new Float32Array([-1, -1, 3, -1, -1, 3]), [['q', 2]]), sLight = shape(light, trail.byteLength, [['s', 4], ['z', 1]], gl.DYNAMIC_DRAW);
  const sDust = shape(dust, Float32Array.from({ length: DUST * 4 }, (_, i) => { const n = i >> 2, k = rnd(n + 900); return [2.9 + k * k * 9, rnd(n + 1900) * TAU, (rnd(n + 2900) - .5) * (3 + k * 9), rnd(n + 3900)][i & 3]; }), [['s', 4]]);
  const sOrb = shape(orb, new Float32Array(Array.from({ length: ORBS }, (_, i) => [3.3 + i * .52, i * 2.4 + .6, (rnd(i + 5) - .5) * 3.4, [.62, .34, .5, .24, .78, .3, .44][i], (i % 2 ? -1 : 1) * (.13 - i * .011), i * .17]).flat()), [['s', 4], ['k', 2]]);
  const sBlur = shape(blur, Float32Array.from({ length: BOKEH * 4 }, (_, i) => rnd(i + 5200)), [['s', 4]]), sSpark = shape(spark, new Float32Array(Array.from({ length: SPARKS }, (_, i) => { const y = 1 - (i + .5) / SPARKS * 2, q = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.sin(a) * q, y, Math.cos(a) * q, rnd(i + 6200)]; }).flat()), [['s', 4]]);
  const use = (x, s) => { gl.useProgram(x.p); gl.bindVertexArray(s.vao); return x.u; };
  gl.useProgram(main.p); const texture = (unit, w, h, mip) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
  texture(0, CELLS * CELL, CELLS * CELL, true); gl.generateMipmap(gl.TEXTURE_2D); gl.uniform1i(main.u.atlas, 0); for (let i = 0; i < LIVE; i++) { gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture()); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, CW, CH, SHOTS); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v); gl.uniform1i(main.u['v' + i], 1 + i); }
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const sheet = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }); // OffscreenCanvas is missing on older iPhones
  const pen = sheet(CELL, CELL), ink = pen.getContext('2d'), cells = Array.from({ length: ROOM }, () => ({ id: null, at: 0, ok: 0, video: false, bad: false }));
  const tiles = Array.from({ length: COUNT }, (_, i) => { const y = 1 - (i + .5) / GLOBE * 2, x = { i, globe: i < GLOBE, cell: i % ROOM, delay: rnd(i + 50), fly: 0, shown: 0, hot: 0, lit: 0, live: -1, rest: 0, m: new Float32Array(16), z: 0, alpha: 0, front: false, g: galaxy(i), f: field(i), spot: WALL[i % GLOBE] }; if (x.globe) Object.assign(x, { a: i * 2.39996 % TAU, el: Math.asin(y) }); return x; }), order = [...tiles], globe = tiles.slice(0, GLOBE);
  const slots = Array.from({ length: LIVE }, (_, n) => ({ n, tile: null, shots: 0, on: 0, since: 0, leave: false }));
  const film = { el: null, slot: null, at: -1, began: 0, pen: sheet(CW, CH) }; film.ink = film.pen.getContext('2d');
  const NOW = { x: 0, y: .04, z: 7.6, fade: 1, field: 1 }, view = { ...NOW, z: 1.6 }, want = { ...NOW };
  let under = false, t = 0, last = 0, drawn = 0, raf = 0, on = false, still = false, colors = { a: [1, 1, 1], b: [.5, .5, .5], pale: 0 }, stage = 0, soon = false, frames = 0, nextTile = 0, dead = false, hidden = null, power = true, zoom = 0, proj = [1, 1], checked = 0, W = 1, H = 1;
  let yaw = 0, tip = .85, vy = 0, vt = 0, vz = 0, auto = .7, grab = null, hover = null, pointer = null, lean = [0, 0], within = false, inn = 0, lens = 1, lensTo = 1, pushed = 0, calmUntil = 0, aim = null, gazed = 0, gaze = null, threads = [], threadAt = DONE + 1.5, waves = [], lens0 = F, spinBy = 0, walk = 0, pinch = null, door = 0, doorAt = 0, doorLast = 0, told = 0, touches = new Map(), shells = [], shellAt = 0, party = false, films = true, byHand = false, idle = 0, creep = 0;
  navigator.getBattery?.().then(b => { const f = () => { power = b.charging; }; f(); b.addEventListener('chargingchange', f); }).catch(() => {});

  const draw = (src, n, video) => new Promise(done => { const img = new Image(); img.crossOrigin = 'anonymous'; img.onload = () => { if (dead) return done(false); const r = img.naturalWidth / img.naturalHeight, w = r > 1 / ASPECT ? img.naturalHeight / ASPECT : img.naturalWidth, h = r > 1 / ASPECT ? img.naturalHeight : img.naturalWidth * ASPECT; ink.drawImage(img, (img.naturalWidth - w) / 2, (img.naturalHeight - h) / 2, w, h, 0, 0, CELL, CELL);
    if (video) { ink.save(); ink.translate(CELL * .84, CELL * .13); ink.scale(1, 1 / ASPECT); ink.fillStyle = '#000000a0'; ink.beginPath(); ink.arc(0, 0, 17, 0, TAU); ink.fill(); ink.fillStyle = '#fff'; ink.beginPath(); ink.moveTo(-5, -8); ink.lineTo(9, 0); ink.lineTo(-5, 8); ink.fill(); ink.restore(); }
    gl.activeTexture(gl.TEXTURE0); gl.texSubImage2D(gl.TEXTURE_2D, 0, n % CELLS * CELL, Math.floor(n / CELLS) * CELL, gl.RGBA, gl.UNSIGNED_BYTE, pen); done(true); }; img.onerror = () => done(false); img.src = src; });
  const mips = () => { if (!dead) { gl.activeTexture(gl.TEXTURE0); gl.generateMipmap(gl.TEXTURE_2D); } };

  // A few videos move where they are, silently, as long as they face the person. Playing the originals all the time
  // would keep the laptop busy, so one video at a time runs for three seconds, small copies of its pictures stay in
  // memory, and those go back and forth.
  const unload = () => { film.slot = null; if (film.el?.getAttribute('src')) { film.el.removeAttribute('src'); film.el.load(); } };
  const drop = s => { if (film.slot === s) unload(); if (s.tile) s.tile.live = -1; Object.assign(s, { tile: null, on: 0, leave: false, shots: 0 }); };
  function record(_, meta) {
    const s = film.slot, v = film.el; if (dead || !s) return; const T = meta.mediaTime;
    if (T - film.at >= .9 / RATE || T < film.at) {
      film.at = T; const r = v.videoWidth / v.videoHeight || 1, w = r > CW / CH ? v.videoHeight * CW / CH : v.videoWidth, h = r > CW / CH ? v.videoHeight : v.videoWidth * CH / CW;
      try { film.ink.drawImage(v, (v.videoWidth - w) / 2, (v.videoHeight - h) / 2, w, h, 0, 0, CW, CH); gl.activeTexture(gl.TEXTURE1 + s.n); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, s.shots, CW, CH, 1, gl.RGBA, gl.UNSIGNED_BYTE, film.pen); if (!s.shots) s.since = t; s.shots++; } catch { cells[s.tile.cell].bad = true; s.leave = true; return unload(); }
      if (s.shots >= SHOTS) return unload();
    }
    v.requestVideoFrameCallback(record);
  }
  // How far a tile is from the middle of the view, 1 being the upper or lower edge.
  const middle = x => { const m = x.m; return m[14] > -.2 ? 9 : Math.hypot(m[12], m[13]) / -m[14] * lens0; };
  function videos(dt) {
    const many = still || stage < 2 ? 0 : power ? LIVE : 1, deep = inn > .5;
    for (const s of slots) {
      if (!s.tile) continue; if (s.n >= many || (deep ? middle(s.tile) > 2.4 : s.tile.z < .2) || (s.shots && t - s.since > 26) || (!s.shots && t - s.since > 8)) s.leave = true;
      s.on = clamp(s.on + (s.leave ? -dt * 2 : s.shots ? dt * 2 : 0), 0, 1); if (s.leave && s.on === 0) { drop(s); continue; }
      // While it is still being filmed the newest picture shows; afterwards it swings back and forth.
      const k = Math.floor((t - s.since) * RATE), n = s.shots; if (film.slot === s) s.shot = Math.max(0, n - 1); else if (n > 1) { s.shot0 ??= k; const c = (k - s.shot0) % (2 * n - 2); s.shot = c < n ? n - 1 - c : c - n + 1; }
    }
    if (t - checked < .6) return; checked = t; if (!films || film.slot || (inn > .02 && inn < .98)) return; const s = slots.find(x => !x.tile && x.n < many); if (!s) return;
    let best = null, score = 9; for (const x of globe) { const c = cells[x.cell]; if (x.live >= 0 || !c.video || c.heavy || !c.ok || c.bad || !x.front || (!deep && x.z < 1.3) || x.rest > t) continue; const k = middle(x); if (k < score) { score = k; best = x; } } if (!best) return;
    let v = film.el; if (!v) { v = film.el = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.crossOrigin = 'anonymous'; v.onerror = () => { const q = film.slot; if (q?.tile && v.getAttribute('src')) { cells[q.tile.cell].bad = true; q.leave = true; unload(); } }; }
    Object.assign(s, { tile: best, since: t, shots: 0, shot: 0, shot0: undefined, on: 0, leave: false }); best.live = s.n; best.rest = t + 50; film.slot = s; film.at = -1; v.src = clip(cells[best.cell].id); v.requestVideoFrameCallback(record); v.play().catch(() => {});
  }

  // A wave starts at one tile and runs over the globe.
  const wave = (x, power = 1) => { if (still) return; const a = turn(x.a, x.spot.a, x.q || 0), el = mix(x.el, x.spot.el, x.q || 0), c = Math.cos(el); waves.push({ x: Math.sin(a) * c, y: Math.sin(el), z: Math.cos(a) * c, at: t, power }); if (waves.length > 4) waves.shift(); };
  function place(T, spin, tilt, dt) {
    const e = still ? 1 : ease(clamp((t - GATHER - T.delay * (T.globe ? 1 : 1.3)) / (T.globe ? 1.9 : 2.3), 0, 1)), G = T.g; let x, y, z, w, P, size, alpha = 1, lift = 0;
    if (T.globe) {
      const q = T.q = ease(clamp(inn * 1.5 - T.delay * .5, 0, 1)), a = q ? turn(T.a, T.spot.a, q) : T.a, el = mix(T.el, T.spot.el, q), c = Math.cos(el); x = Math.sin(a) * c; y = Math.sin(el); z = Math.cos(a) * c;
      for (const v of waves) { const d = Math.acos(clamp(x * v.x + y * v.y + z * v.z, -1, 1)) - (t - v.at) * 2.1; if (d > -.8 && d < .5) lift += Math.exp(-d * d * 22) * v.power * Math.max(0, 1 - (t - v.at) / 1.7); }
      T.lit = lift; const r = R * (1 + Math.sin(q * Math.PI) * .2) + lift * (inn > .5 ? -.12 : .2) + (still ? 0 : Math.sin(t * .7 + T.i) * .014); x *= r; y *= r; z *= r; w = a; P = -el; size = mix(.53 * (1 + .16 * smooth(8, 13, view.z)), .6, q);
    } else { const f = T.f; x = f[0]; y = f[1] + (still ? 0 : Math.sin(t * .5 + T.i) * .1); z = f[2]; w = f[3]; P = f[4]; size = f[5]; }
    if (e < 1) { const arc = Math.sin(e * Math.PI), s = 1 + (T.globe ? arc * .3 : 0); x = mix(G[0], x, e) * s; y = mix(G[1], y, e) + (T.globe ? arc * (rnd(T.i + 90) - .5) * 1.6 : 0); z = mix(G[2], z, e) * s; w = turn(G[3], w, e); P = mix(G[4], P, e); size = mix(G[5], size, e); }
    T.hot = mix(T.hot, hover === T ? 1 : 0, still ? 1 : 1 - Math.exp(-dt * 11)); if (T.hot > .002) { const l = 1 + T.hot * (inn > .5 ? -.07 : .055); x *= l; y *= l; z *= l; size *= 1 + T.hot * .13; }
    const own = T.globe ? spin : mix(spin, spin * .32 - (still ? 0 : t * .035), e), lt = T.globe ? tilt : mix(tilt, tilt * .35, e), cs = Math.cos(own), sn = Math.sin(own), ct = Math.cos(lt), st = Math.sin(lt), Z0 = -x * sn + z * cs; let X = x * cs + z * sn, Y = y * ct - Z0 * st, Z = y * st + Z0 * ct; w += own;
    const c = Math.cos(w), s = Math.sin(w), cp = Math.cos(P), sp = Math.sin(P), m = T.m, uz = c * sp, nz = c * cp;
    if (T.fly) { const q = Math.min(1, (t - T.fly) / 1.5); if (q >= 1) { T.fly = 0; wave(T, 1); } else { const k = out(q), up = Math.sin(q * Math.PI); X = mix(-7.5, X, k); Y = mix(-.6, Y, k) + up * .5; Z = mix(3.4, Z, k) + up * .8; size = mix(1.5, size, k); alpha = Math.min(1, q * 5); } }
    const dz = Z - view.z, gap = Math.sqrt(X * X + Y * Y + dz * dz); if (gap < 1.3) alpha *= smooth(.45, 1.3, gap); // what brushes past the person dissolves
    if (!T.globe) alpha *= mix(1, mix(1 - clamp((Z - .4) / 2.2, 0, 1), .3, inn), e); // never between the person and the globe
    if (hidden != null && T.globe && cells[T.cell].id === hidden) alpha = 0;
    m[0] = c * size; m[1] = s * st * size; m[2] = -s * ct * size; m[4] = s * sp * size; m[5] = (cp * ct - uz * st) * size; m[6] = (cp * st + uz * ct) * size; const nx = s * cp, ny = -sp * ct - nz * st, nw = -sp * st + nz * ct; m[8] = nx * size; m[9] = ny * size; m[10] = nw * size; m[12] = X; m[13] = Y; m[14] = dz; m[15] = 1;
    T.z = Z; T.alpha = alpha; T.front = inn > .5 ? dz < -.4 : nx * -X + ny * -Y + nw * -dz > 0;
  }
  // The four corners of a tile on the screen, in CSS pixels. Seen from inside, left and right change places.
  const quad = tile => { const m = tile.m, r = canvas.getBoundingClientRect(), k = inn > .5 ? -1 : 1; return [[-.5 * k, hy], [.5 * k, hy], [.5 * k, -hy], [-.5 * k, -hy]].map(([a, b]) => { const x = m[0] * a + m[4] * b + m[12], y = m[1] * a + m[5] * b + m[13], z = m[2] * a + m[6] * b + m[14]; return [r.x + ((proj[0] * x / -z + proj[2]) + 1) / 2 * r.width, r.y + (1 - (proj[1] * y / -z + proj[3])) / 2 * r.height]; }); };
  const inside = (q, x, y) => { let s = 0; for (let i = 0; i < 4; i++) { const [a, b] = q[i], [c, d] = q[(i + 1) % 4], k = (c - a) * (y - b) - (d - b) * (x - a); if (s && Math.sign(k) !== s) return false; s = Math.sign(k); } return true; };
  const find = (x, y) => { let best = null; for (const tile of globe) if (tile.front && cells[tile.cell].id != null && (!best || tile.z > best.z) && inside(quad(tile), x, y)) best = tile; return best; };
  const spot = tile => { const q = quad(tile), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); return { x: (q[0][0] + q[2][0]) / 2, y: (q[0][1] + q[2][1]) / 2, w: (d(q[0], q[1]) + d(q[2], q[3])) / 2, h: (d(q[1], q[2]) + d(q[3], q[0])) / 2, r: Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]) }; };

  // Going in and coming out. The room is entered facing the newest photos.
  function enter(yes) {
    if (within === yes || (yes && (stage < 2 || !want.dive))) return; within = yes; zoom = 0; byHand = false; idle = creep = 0; lensTo = 1; pushed = 0; vy = vt = 0; calmUntil = performance.now() + 1500; doorAt = door = 0; hover = null; walk = 0; aim = yes ? yaw + near(yaw, Math.PI - .45) : null; spinBy = 0; if (still) { view.z = yes ? 0 : want.z; if (aim != null) yaw = aim; aim = null; tip = yes ? 0 : -.14; } if (!yes) { gaze = null; onGaze(null); } onInside(yes); wake();
  }
  // A thread of light runs from one photo to another taken close to it in time, and makes it glow.
  function thread() {
    if (t < threadAt) return; if (inn > .98) { threadAt = t + 5; const l = globe.filter(x => x.front && middle(x) < 1.6); if (l.length) wave(l[Math.floor(Math.random() * l.length)], .7); return; } if (inn > .05) return; threadAt = t + 1.6 + Math.random() * 1.6; if (threads.length >= THREADS) return; const l = globe.filter(x => x.z > .7 && cells[x.cell].ok && !x.busy); if (l.length < 6) return;
    const A = l[Math.floor(Math.random() * l.length)], at = cells[A.cell].at; let B = null, best = Infinity; for (const x of l) { if (x === A || Math.hypot(x.m[12] - A.m[12], x.m[13] - A.m[13]) < 1.3) continue; const d = Math.abs(cells[x.cell].at - at) + Math.random(); if (d < best) { best = d; B = x; } } if (B) { threads.push({ A, B, at: t }); A.lit = 1; }
  }
  function drawThreads() {
    let n = 0; trail.fill(0);
    for (const h of threads) {
      const k = (t - h.at) / 1.7, A = h.A.m, B = h.B.m, c = [A[12] + B[12], A[13] + B[13], A[14] + B[14] + 2 * view.z], l = (R + 1.15 + Math.hypot(A[12] - B[12], A[13] - B[13]) * .22) * 2 / (Math.hypot(...c) || 1) - 1; if (k > .78 && !h.hit) { h.hit = true; wave(h.B, .38); }
      for (let i = 0; i < TRAIL; i++) { const u = k * 1.28 - i * .0085, o = n++ * 5; if (u < 0 || u > 1) continue; const p = (1 - u) ** 2, q = 2 * u * (1 - u), r = u * u; trail[o] = p * A[12] + q * c[0] * l + r * B[12]; trail[o + 1] = p * A[13] + q * c[1] * l + r * B[13]; trail[o + 2] = p * A[14] + q * (c[2] * l - view.z) + r * B[14]; trail[o + 3] = (1 - i / TRAIL) ** 1.6 * (i ? .7 : 1) * (1 - inn); trail[o + 4] = i ? 1.7 * (1 - i / TRAIL * .6) : 4.6; }
    }
    threads = threads.filter(h => t - h.at < 1.75); return n;
  }

  function fireworks(mat, dpr, fade) {
    if (still) { shells = []; return; } if (party && stage === 2 && t > shellAt && want.dive && !within) { shellAt = t + .5 + Math.random() * 1.7; launch(1); }
    shells = shells.filter(s => t - s.at < 2.4); if (!shells.length) return; const u = use(spark, sSpark); gl.uniformMatrix4fv(u.proj, false, mat); gl.uniform1f(u.pale, colors.pale);
    for (const s of shells) { if (t < s.at) continue; gl.uniform3fv(u.a, s.c); gl.uniform4f(u.shell, s.x, s.y, s.z, t - s.at); for (let i = 0; i < 5; i++) { gl.uniform4f(u.look, i * .045, s.r, fade * (1 - i * .19), 1.5 - i * .2); gl.uniform2f(u.px, dpr, 1); gl.drawArrays(gl.POINTS, 0, SPARKS); } }
  }
  const launch = n => { for (let i = 0; i < n; i++) { const z = -9 - Math.random() * 4, side = Math.random() < .5 ? -1 : 1, w = W / H * -z / F; shells.push({ x: side * w * (.35 + Math.random() * .55), y: -z / F * (.1 + Math.random() * .7), z, r: 1.6 + Math.random() * 1.5, at: t + i * .32, c: PARTY[Math.floor(Math.random() * PARTY.length)] }); } wake(); };

  function frame(now) {
    raf = 0; if (!on || dead || under) return; const s = now / 1000, busy = grab || (stage < 2) || Math.abs(vz) > .03 || Math.abs(vy) > .3; if (!still && !busy && (!power || !document.hasFocus()) && now - drawn < 31) { raf = requestAnimationFrame(frame); return; } // half the frames on battery, or while another window is in use
    const dt = Math.min(stage < 2 ? .2 : .05, s - (last || s)); drawn = now; last = s; t += dt || .016; frames++;
    if (!still && stage === 0 && t > GATHER) stage = 1; else if (stage === 1 && t > DONE) { stage = 2; if (soon) { soon = false; enter(true); } wave(globe[0], 1.5); }
    const k = still ? 1 : 1 - Math.exp(-dt * 3.4); for (const n of ['x', 'y', 'fade', 'field']) view[n] = mix(view[n], want[n], k); lens = mix(lens, lensTo, still ? 1 : 1 - Math.exp(-dt * 6));
    // The camera moves like something with weight: out of the galaxy, and through the surface of the globe.
    if (doorAt && (within || now - doorLast > 1100)) { doorAt = 0; door = 0; } if (told !== door) { told = door; onDoor(door); }
    // On a phone the globe comes closer by itself after a few quiet seconds, so the photos can be seen. Fingers always win.
    if (drift && !still && !within && stage === 2 && !byHand && want.dive) { if (grab || touches.size || !canvas.dataset.live) idle = 0; else if ((idle += dt) > 5 && creep < 1) { creep = Math.min(1, creep + dt / 9); zoom = (Math.max(DOOR + .4, want.z * drift) - want.z) * smooth(0, 1, creep); } }
    const goal = within ? 0 : stage === 0 && !still ? 9.2 : want.z + zoom - (1 - (1 - door) ** 2) * .34; if (still) { view.z = goal; vz = 0; } else { const o = stage < 2 ? 1.9 : pinch && !within ? 12 : within && drift ? 2.8 : within || view.z < 3.5 ? 2.15 : 3.6; for (let i = 0; i < 2; i++) { vz += (o * o * (goal - view.z) - 2 * o * vz) * dt / 2; view.z += vz * dt / 2; } if (Math.abs(goal - view.z) < .0005) view.z = goal; } inn = 1 - smooth(.7, 3.5, view.z);
    if (!grab) {
      { const d = still ? spinBy : spinBy * (1 - Math.exp(-dt * 6)); yaw += d; spinBy -= d; }
      if (aim != null && !still) { const d = aim - yaw; yaw += d * (1 - Math.exp(-dt * 2)); if (Math.abs(d) < .02) aim = null; } auto = mix(auto, stage === 0 ? .7 : within ? .035 : .085, 1 - Math.exp(-dt * 1.1)); if (!still) yaw += auto * dt * (within ? -1 : 1); yaw += vy * dt; const top = within ? 1.4 : 1.25; tip = clamp(tip + vt * dt, -top, top); const f = Math.exp(-dt * 2.1); vy *= f; vt *= f;
      if (!still && Math.abs(vt) < .05 && stage > 0) tip = mix(tip, within ? 0 : -.14, 1 - Math.exp(-dt * (stage === 1 ? 1.5 : inn > .02 && inn < .98 ? 1.2 : within ? .04 : .25)));
    }
    const eye = pointer && !grab ? [pointer[0] / innerWidth - .5, pointer[1] / innerHeight - .5] : [0, 0]; for (const j of [0, 1]) lean[j] = mix(lean[j], eye[j], still ? 0 : 1 - Math.exp(-dt * 2));
    const dpr = Math.min(sharp, devicePixelRatio), w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } W = w; H = h; gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    lens0 = mix(F, room, inn) * lens; const ox = view.x * (1 - inn), oy = view.y * (1 - inn), fade = view.fade * (still ? 1 : Math.min(1, t * 1.2)), mat = [lens0 / (W / H), 0, 0, 0, 0, lens0, 0, 0, -ox, -oy, -1.02, -1, 0, 0, -.2, 0]; proj = [mat[0], lens0, ox, oy];
    const spin = yaw + lean[0] * mix(.22, .5, inn), tilt = tip + lean[1] * mix(.12, .3, inn); waves = waves.filter(v => t - v.at < 1.75); for (const x of tiles) place(x, spin, tilt, dt);
    if (pointer && !grab && stage === 2 && canvas.dataset.live && (inn < .02 || inn > .98)) hover = find(...pointer); else hover = null; canvas.style.cursor = grab?.moved ? 'grabbing' : hover ? 'pointer' : 'grab';
    videos(dt); if (!still && stage === 2) thread();
    const { a, b, pale } = colors, cam = [spin, tilt, view.z, still ? 0 : t], open = still ? 1 : smooth(GATHER + 1.4, DONE + .8, t) * (1 - smooth(0, .45, inn)); let v = use(back, sBack);
    gl.uniform3fv(v.a, a); gl.uniform3fv(v.b, b); gl.uniform3f(v.ball, ox * W / H, oy, view.z > R + .4 ? lens0 * R / Math.sqrt(view.z * view.z - R * R) : 9); gl.uniform4f(v.info, still ? 0 : t, W / H, pale, open * view.fade * (1 - smooth(8, 13, view.z))); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const deep = fade * mix(.25, 1, view.field); if (!still || stage === 2) { v = use(blur, sBlur); gl.uniformMatrix4fv(v.proj, false, mat); gl.uniform4fv(v.cam, cam); gl.uniform3f(v.view, H, 0, deep * (1 - .6 * inn)); gl.uniform3fv(v.a, a); gl.uniform3fv(v.b, b); gl.uniform1f(v.pale, pale); gl.drawArrays(gl.POINTS, 0, BOKEH); }
    const things = side => { const j = fade * view.field * (still ? 1 : smooth(GATHER, DONE, t)); if (j > .01) { v = use(orb, sOrb); gl.uniformMatrix4fv(v.proj, false, mat); gl.uniform4fv(v.cam, cam); gl.uniform3f(v.view, H * lens0 / 2, side, j); gl.uniform3fv(v.a, a); gl.uniform3fv(v.b, b); gl.uniform1f(v.pale, pale); gl.uniform1f(v.time, cam[3]); gl.drawArrays(gl.POINTS, 0, ORBS); } };
    v = use(dust, sDust); gl.uniformMatrix4fv(v.proj, false, mat); gl.uniform4fv(v.cam, cam); gl.uniform3fv(v.a, a); gl.uniform1f(v.pale, pale); gl.uniform2f(v.px, dpr, fade * mix(.35, 1, view.field)); gl.drawArrays(gl.POINTS, 0, DUST);
    fireworks(mat, dpr, fade); things(-1); order.sort((p, q) => p.m[14] - q.m[14]); let o = 0;
    for (const x of order) { const c = cells[x.cell]; x.shown = mix(x.shown, c.ok, still ? 1 : .08); data.set(x.m, o); data[o + 16] = x.cell; data[o + 17] = x.live; data[o + 18] = x.shown; data[o + 19] = x.alpha * (x.globe ? 1 : .8 * view.field); data[o + 20] = Math.max(x.hot, Math.min(1.6, x.lit * 1.3)); o += 21; }
    v = use(main, sTiles); gl.bindBuffer(gl.ARRAY_BUFFER, sData.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data); gl.uniformMatrix4fv(v.proj, false, mat); gl.uniform3fv(v.a, a); gl.uniform3fv(v.b, b); gl.uniform3f(v.shot, slots[0].shot || 0, slots[1].shot || 0, slots[2].shot || 0); gl.uniform3f(v.on, slots[0].on, slots[1].on, slots[2].on); gl.uniform1f(v.pale, pale); gl.uniform1f(v.inner, inn); gl.uniform1f(v.back, Math.max(0, view.z - 7.6)); // the fog hides the far side, not a globe that is further away
    gl.uniform1f(v.fade, fade); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, COUNT);
    things(1); if (threads.length) { const n = drawThreads(); v = use(light, sLight); gl.bindBuffer(gl.ARRAY_BUFFER, sLight.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, trail); gl.uniformMatrix4fv(v.proj, false, mat); gl.uniform3fv(v.a, a); gl.uniform1f(v.pale, pale); gl.uniform2f(v.px, dpr, 1); gl.drawArrays(gl.POINTS, 0, n); }
    if (within && inn > .9 && t - gazed > .2) { gazed = t; let best = null, k = 9; for (const x of globe) if (x.front && cells[x.cell].id != null) { const d = middle(x); if (d < k) { k = d; best = x; } } const id = best ? cells[best.cell].id : null; if (id !== gaze) { gaze = id; onGaze(id); } }
    if (!still || grab || Math.abs(spinBy) > .001 || Math.abs(vy) > .01 || Math.abs(lens - lensTo) > .01) raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (on && !raf && !dead && !under) { last = 0; raf = requestAnimationFrame(frame); } };
  // While nobody looks, the video is let go too: a phone video takes far more memory than all the pictures.
  const quiet = () => { cancelAnimationFrame(raf); raf = 0; const q = film.slot; if (q) { if (q.shots > 1) unload(); else drop(q); } }, resume = wake;

  // The way in has a doorstep. The globe stops just before its surface and waits; only someone who goes on for a moment
  // longer is taken inside. `by` runs from 0 to 1, and the globe leans closer as it grows.
  const DOOR = 4, knock = by => { const n = performance.now(); if (!doorAt) { doorAt = n; door = .001; } doorLast = n; if (n - doorAt > 1000) door = Math.min(1, door + by); if (door >= 1) { enter(true); return true; } return false; };
  // Closer to the surface every step is smaller, so the approach feels even.
  const nearer = d => { const z = want.z + zoom; if (d < 0 && z <= DOOR + .03 && want.dive) return knock(Math.min(.2, -d / 900)); doorAt = door = 0; byHand = true; zoom = clamp(R + (z - R) * Math.exp(d * .0012), DOOR, Math.max(12, want.z)) - want.z; return false; };

  // Two fingers: spreading them comes closer and in the end leads inside, bringing them together leads out again.
  const span = () => { const [a, b] = [...touches.values()]; return Math.max(24, Math.hypot(a[0] - b[0], a[1] - b[1])); };
  // The globe follows the fingers all the way; there is no doorstep here, because spreading is never done by accident.
  // `eager` lets a comfortable spread do, and a quick one that ends early still carries the person inside.
  const NEAR = 3.4, eager = 1.6, pinched = () => { if (!pinch || pinch.done || touches.size < 2) return; const k = span() / pinch.from; if (!within) { const n = performance.now(), z = Math.min(Math.max(12, want.z + 1), pinch.z / k ** eager), ms = Math.max(8, n - pinch.at); pinch.v = mix(pinch.v, Math.log(z / pinch.now) / ms * 1000, .4); pinch.now = z; pinch.at = n; byHand = true; zoom = Math.max(want.dive ? NEAR : DOOR, z) - want.z; if (z <= NEAR && want.dive) { pinch.done = true; return enter(true); } } else if (pinch.lens <= 1.02 && k < .72) { pinch.done = true; return enter(false); } else lensTo = clamp(pinch.lens * k, 1, 2.4); wake(); };
  const loosen = () => { if (!pinch || pinch.done || within) return; pinch.done = true; if (want.dive && performance.now() - pinch.at < 120 && pinch.now * Math.exp(pinch.v * .3) < NEAR) enter(true); };
  const down = e => { if (e.button) return; if (e.pointerType === 'touch') { touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 2) { grab = null; aim = null; vy = vt = 0; doorAt = door = 0; pinch = { from: span(), z: within ? want.z + zoom : view.z, now: view.z, at: performance.now(), v: 0, lens: lensTo, done: stage < 2 }; return; } if (touches.size > 2) return; } canvas.setPointerCapture(e.pointerId); aim = null; grab = { x: e.clientX, y: e.clientY, at: performance.now(), moved: false, sx: e.clientX, sy: e.clientY }; vy = vt = 0; wake(); };
  // Outside, a drag turns the globe. Inside, it takes hold of the wall, which stays under the finger.
  const move = e => { if (e.pointerType === 'touch') { if (!touches.has(e.pointerId)) return; touches.set(e.pointerId, [e.clientX, e.clientY]); if (pinch) return pinched(); } else pointer = [e.clientX, e.clientY]; if (!grab) { if (still) wake(); return; } const dx = e.clientX - grab.x, dy = e.clientY - grab.y, n = performance.now(), ms = Math.max(8, n - grab.at), k = within ? -2 / (lens0 * innerHeight) : .0021 * Math.sqrt(Math.max(.4, view.z - R * .7)), top = within ? 1.4 : 1.25; if (Math.hypot(e.clientX - grab.sx, e.clientY - grab.sy) > (e.pointerType === 'touch' ? 10 : 5)) grab.moved = true; if (!grab.moved) return; yaw += dx * k; tip = clamp(tip + dy * k, -top, top); vy = mix(vy, dx * k / ms * 1000, .5); vt = mix(vt, dy * k / ms * 1000, .5); Object.assign(grab, { x: e.clientX, y: e.clientY, at: n }); wake(); };
  const up = e => { if (e.pointerType === 'touch') { touches.delete(e.pointerId); if (pinch) { loosen(); if (!touches.size) pinch = null; return; } } if (!grab) return; const g = grab; grab = null; if (performance.now() - g.at > 90) vy = vt = 0; vy = clamp(vy, -7, 7); vt = clamp(vt, -4, 4); wake(); if (g.moved || e.type !== 'pointerup' || stage < 2) return; const hit = find(e.clientX, e.clientY); if (hit) { hover = null; onOpen(cells[hit.cell].id, spot(hit)); } };
  // One scroll is one journey: the globe turns a full circle while it comes closer, then the person is inside, and
  // scrolling on leads once around the room, from the newest photos to the oldest. Scrolling back goes the same way out.
  // Sideways scrolling only turns; a pinch only zooms.
  const wheel = e => {
    if (stage < 2 || performance.now() < calmUntil) return; const unit = e.deltaMode === 1 ? 33 : 1, by = v => { if (aim != null) aim += v; else spinBy += v; }; let d = clamp(e.deltaY * unit, -240, 240), h = clamp(e.deltaX * unit, -240, 240); if (e.shiftKey && !h) { h = d; d = 0; } if (Math.abs(h) > Math.abs(d)) d = 0; else h = 0;
    if (h) by(h * TAU / 1600 * (within ? 1 : -1));
    if (e.ctrlKey) { if (!within) { if (nearer(d * 6)) return; } else if (d > 0 && lensTo <= 1.001) { pushed += d; if (pushed > 60) enter(false); } else lensTo = clamp(lensTo * Math.exp(-d * .01), 1, 2.4); return wake(); }
    if (within && d) { if (d < 0) { pushed = 0; walk = (walk - d * TAU / 1600) % TAU; by(d * TAU / 1600); } else if (walk > 0) { const v = Math.min(walk, d * TAU / 1600); walk -= v; by(v); } else { pushed += d; if (pushed > 200) enter(false); } }
    else if (d) { by(-d * TAU / (doorAt ? 3200 : 1300)); if (nearer(d)) return; } wake();
  }, leave = () => { pointer = null; };
  addEventListener('pointermove', move, { passive: true }); canvas.addEventListener('pointerdown', down); addEventListener('pointerup', up); addEventListener('pointercancel', up); canvas.addEventListener('wheel', wheel, { passive: true }); document.addEventListener('pointerleave', leave);
  const seen = () => { if (document.hidden) quiet(); else if (on) resume(); }; document.addEventListener('visibilitychange', seen); const cover = e => { under = e.detail; if (under) quiet(); else if (on) resume(); }; addEventListener('covered', cover); const size = new ResizeObserver(() => still && wake()); size.observe(canvas);
  return {
    // list: { id, at, src, video }. Only what changed is loaded again.
    async photos(list) {
      const l = list.slice(0, ROOM); let i = 0; if (!l.length) { for (const c of cells) Object.assign(c, { id: null, ok: 0, video: false }); wake(); return; }
      const work = async () => { while (i < l.length) { const n = i++, c = cells[n], x = l[n]; if (c.id === x.id && c.ok) continue; const s = slots.find(q => q.tile?.cell === n); if (s) drop(s); c.id = null; const ok = await draw(x.src, n, x.video); if (dead) return; Object.assign(c, { id: ok ? x.id : null, at: x.at, ok: ok ? 1 : 0, video: ok && !!x.video, heavy: !!x.heavy, bad: false }); } };
      for (const x of tiles) x.cell = x.globe ? x.i % l.length : (x.i * 37) % l.length;
      // With enough different photos the wall inside runs through time; a small library is spread out instead, so copies do not stand together.
      const line = l.length >= GLOBE ? [...globe].sort((p, q) => l[q.cell].at - l[p.cell].at) : globe; line.forEach((x, n) => { x.spot = WALL[l.length >= GLOBE ? n : n * 53 % GLOBE]; }); await Promise.all([work(), work(), work(), work(), work(), work()]); mips(); wake();
    },
    // A photo that has just been copied and checked flies in, takes its place and sends a wave over the globe.
    async arrive(src, id) { if (!on || still || stage < 2 || within) return; const tile = globe[(nextTile++ * 29) % GLOBE], c = cells[tile.cell]; if (tile.live >= 0) return; c.id = null; if (await draw(src, tile.cell, false)) { mips(); Object.assign(c, { id: id ?? null, at: Date.now() / 864e5, ok: 1, video: false }); tile.fly = t || .001; tile.shown = 1; } },
    look(v) { Object.assign(want, NOW, { dive: false }, v); if (!within) { zoom = 0; byHand = false; idle = creep = 0; } wake(); }, colors(c) { colors = { ...colors, ...c }; wake(); }, hide(id) { hidden = id; wake(); }, spot(id) { const x = globe.find(q => q.front && (inn > .5 ? middle(q) < 1.6 : q.z > 0) && cells[q.cell].id === id); return x ? spot(x) : null; },
    get at() { return { z: view.z, inn, within }; },
    inside(yes) { soon = yes && stage < 2; if (soon) this.skip(); enter(yes); }, nudge(x, y) { aim = null; vy = clamp(vy + x * (within ? .7 : -1.1), -4, 4); vt = clamp(vt + y * (within ? -.5 : .8), -3, 3); if (still) { yaw += x * .2; } wake(); },
    // A burst for something finished; `party` keeps them coming.
    cheer(n = 6) { if (on && !still && stage === 2 && !within) launch(n); }, party(yes) { party = yes; wake(); },
    // Without memory to spare the videos on the globe stay pictures.
    films(yes) { films = yes; if (!yes && film.slot) { const q = film.slot; if (q.shots > 1) unload(); else drop(q); } },
    skip() { if (stage < 2 && t < GATHER) t = GATHER; },
    run(yes) { if (on === yes) return; on = yes; if (yes) resume(); else quiet(); }, calm(yes) { if (still === yes) return; still = yes; if (yes) { stage = 2; t = Math.max(t, DONE + 3); tip = -.14; aim = null; threads = []; waves = []; view.z = want.z; } wake(); },
    get frames() { return frames; }, get state() { return { stage, z: view.z, inn, yaw, tip, lens, within, threads: threads.length, shells: shells.length, walk, door, playing: slots.filter(s => s.tile && s.shots).length, photos: cells.filter(c => c.ok).length, videos: cells.filter(c => c.video).length, bad: cells.filter(c => c.bad).length }; },
    close() { dead = true; quiet(); removeEventListener('covered', cover); for (const s of slots) drop(s); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); document.removeEventListener('pointerleave', leave); document.removeEventListener('visibilitychange', seen); size.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
