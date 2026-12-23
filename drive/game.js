// 봉무 드라이브: 지도 좌표는 (x=동, y=북, z=높이) 미터이고, three.js 좌표는 (x, z, -y)이다.
import * as THREE from 'three';
import { landmarks } from './landmark.js';
import { stops, busGeo } from './stops.js';
import { underpass, isUnder, hole, crossing, deckAt } from './under.js';
import { street, inTown, parkEdge, laneMid } from './street.js';
const $ = window.jQuery, TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const rand = s => { s = Math.sin(s * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const ui = {}; for (const e of document.querySelectorAll('[id]')) ui[e.id] = e;   // DOM은 한 번만 찾는다

const BM = window.BM, START = { gangnam: [-45, 130], haeundae: [0, 0] };
const MOBILE = matchMedia('(pointer: coarse)').matches;          // 휴대폰은 나무 수와 그림자 해상도를 줄인다
const TX = {}, IMG = ['apt', 'gable', 'office', 'villa', 'house', 'panel', 'shop', 'ts', 'wa', 'was', 'tsg', 'cw', 'mp', 'ht', 'strip', 'dot', 'mall'].flatMap(n => [n, n + '_n', n + '_m']).concat(['asphalt', 'asphalt_n', 'paver', 'paver_n', 'concrete', 'canopy', 'canopy_n', 'water_n', 'grass', 'soil', 'leaf_oak', 'leaf_aspen', 'leaf_pine', 'bark', 'sky']);
/* ---------- 데이터 ---------- */
// 그림 한 장이 늦거나 실패해도 멈추지 않는다: 두 번 시도하고, 안 되면 단색으로 대신한다
async function image(n) {
  for (let i = 0; i < 2; i++) try { return await Promise.race([new THREE.TextureLoader().loadAsync('img/' + n + '.webp'), new Promise((_, no) => setTimeout(no, 15000))]); } catch { }
  const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = n.endsWith('_n') ? '#8080ff' : n.endsWith('_m') ? '#ffd000' : '#b8b4aa'; g.fillRect(0, 0, 4, 4); return new THREE.CanvasTexture(c);
}
async function load() {
  const files = [['roads.json', 504e3], ['buildings.json', 183e3], ['world.json', 822e3], ['car.json', 1008e3]], total = files.reduce((s, f) => s + f[1], 0);
  let got = 0; const texs = Promise.all(IMG.map(async n => { const t = TX[n] = await image(n); if (false) { const c = document.createElement('canvas'); c.width = t.image.width / 2; c.height = t.image.height / 2; c.getContext('2d').drawImage(t.image, 0, 0, c.width, c.height); t.image = c; } }));      // 휴대폰 메모리 절약
  const data = await Promise.all(files.map(async ([f]) => {
    const r = await fetch(f === 'car.json' ? f : 'regions/' + window.REGION + '/' + f); if (!r.ok) throw Error(f + ' ' + r.status);
    if (!r.body) return r.json();
    const rd = r.body.getReader(), parts = [];
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; ui.load.querySelector('i').style.width = Math.min(100, got / total * 100) + '%'; }
    return JSON.parse(await new Blob(parts).text());
  }));
  ui.load.querySelector('span').textContent = '재질과 하늘을 불러오는 중'; await texs; return data;
}
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

let R, BLD, W, grid, H, LC, FARH;          // 도로, 건물, 기타, 지형
const segHash = new Map(), wallHash = new Map(), CELL = 20;
const key = (x, y) => (Math.floor(x / CELL) + 500) * 2000 + Math.floor(y / CELL) + 500;
const push = (m, k, v) => { const a = m.get(k); a ? a.push(v) : m.set(k, [v]); };
let nodes = new Map(), water;

let CARD;
function prepare([roads, blds, world, cars]) {
  CARD = cars;
  W = Object.fromEntries(world); BLD = blds; grid = W.grid;
  H = Float32Array.from(new Uint16Array(bytes(grid.h).buffer), v => v / 50 + grid.off); LC = bytes(grid.c);
  FARH = new Uint16Array(bytes(W.far.h).buffer);
  R = roads.map((r, id) => {
    const p = r[9], n = p.length / 3, s = new Float32Array(n);
    for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2]);
    const e = { id, a: r[0], b: r[1], c: r[2], one: r[3], w: r[4], lim: r[5], limReal: r[6], link: r[7], name: r[8], p, n, s, L: s[n - 1], el: r[10], sig: {} };
    for (let i = 0; i < n - 1; i++) {
      const x0 = Math.min(p[i * 3], p[i * 3 + 3]) - e.w / 2 - 1, x1 = Math.max(p[i * 3], p[i * 3 + 3]) + e.w / 2 + 1, y0 = Math.min(p[i * 3 + 1], p[i * 3 + 4]) - e.w / 2 - 1, y1 = Math.max(p[i * 3 + 1], p[i * 3 + 4]) + e.w / 2 + 1;
      for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++) for (let y = Math.floor(y0 / CELL); y <= Math.floor(y1 / CELL); y++) push(segHash, (x + 500) * 2000 + y + 500, [e, i]);
    }
    return e;
  });
  for (const e of R) { push(nodes, e.a, { e, d: 1 }); push(nodes, e.b, { e, d: -1 }); }
  for (const b of BLD) {
    const q = b[6], n = q.length;
    for (let i = 0; i < n; i += 2) {
      const s = [q[i], q[i + 1], q[(i + 2) % n], q[(i + 3) % n], b[4], b[4] + b[2]], seen = new Set(), k = Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / 8) + 1;
      for (let j = 0; j <= k; j++) for (const [ox, oy] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { const kk = key(lerp(s[0], s[2], j / k) + ox, lerp(s[1], s[3], j / k) + oy); if (!seen.has(kk)) { seen.add(kk); push(wallHash, kk, s); } }
    }
  }
  // 물 영역 마스크
  const c = document.createElement('canvas'); c.width = grid.nx; c.height = grid.ny; const g = c.getContext('2d', { willReadFrequently: true });
  for (const w of W.water) { g.beginPath(); for (let i = 0; i < w[1].length; i += 3) g.lineTo((w[1][i] - grid.x0) / grid.g, (w[1][i + 1] - grid.y0) / grid.g); g.closePath(); for (const h of w[2]) { for (let i = 0; i < h.length; i += 2) g[i ? 'lineTo' : 'moveTo']((h[i] - grid.x0) / grid.g, (h[i + 1] - grid.y0) / grid.g); g.closePath(); } g.fill('evenodd'); }
  const d = g.getImageData(0, 0, grid.nx, grid.ny).data; water = new Uint8Array(grid.nx * grid.ny); for (let i = 0; i < water.length; i++) water[i] = d[i * 4 + 3] > 127;
}
// 지형 높이: 화면에 그리는 삼각형과 같은 분할로 보간
function terr(x, y) {
  const fx = clamp((x - grid.x0) / grid.g, 0, grid.nx - 1.001), fy = clamp((y - grid.y0) / grid.g, 0, grid.ny - 1.001), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * grid.nx + i;
  const a = H[k], b = H[k + 1], c = H[k + grid.nx], d = H[k + grid.nx + 1];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
const isWater = (x, y) => water[clamp(Math.round((y - grid.y0) / grid.g), 0, grid.ny - 1) * grid.nx + clamp(Math.round((x - grid.x0) / grid.g), 0, grid.nx - 1)];
// 가장 가까운 도로 구간. pad 안쪽이고 높이가 맞는 것만
const hit = { e: null, i: 0, t: 0, d: 0, z: 0, s: 0 };
function roadAt(x, y, z, pad = .4) {
  let best = 1e9; hit.e = null;
  for (const [e, i] of segHash.get(key(x, y)) || []) {
    const p = e.p, k = i * 3, dx = p[k + 3] - p[k], dy = p[k + 4] - p[k + 1], t = clamp(((x - p[k]) * dx + (y - p[k + 1]) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1);
    const d = Math.hypot(x - p[k] - t * dx, y - p[k + 1] - t * dy), o = d - e.w / 2; if (o > pad) continue;
    const h = lerp(p[k + 2], p[k + 5], t); if (Math.abs(h - z) > 2.6) continue;
    const score = o + e.c * .05; if (score < best) { best = score; hit.e = e; hit.i = i; hit.t = t; hit.d = d; hit.z = h; hit.s = lerp(e.s[i], e.s[i + 1], t); }
  }
  return hit.e;
}
function nearestRoad(x, y, ok = () => true) {
  let best = 1e18, r = null;
  for (const e of R) if (ok(e)) for (let i = 0; i < e.n - 1; i++) {
    const p = e.p, k = i * 3, dx = p[k + 3] - p[k], dy = p[k + 4] - p[k + 1], t = clamp(((x - p[k]) * dx + (y - p[k + 1]) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1), q = (x - p[k] - t * dx) ** 2 + (y - p[k + 1] - t * dy) ** 2;
    if (q < best) { best = q; r = { e, s: lerp(e.s[i], e.s[i + 1], t), d: Math.sqrt(q) }; }
  }
  return r;
}
const pose = { x: 0, y: 0, z: 0, a: 0 };
function at(e, s, dir = 1, lat = 0, o = pose) {       // 도로 위 s미터 지점, lat는 진행방향 오른쪽
  let i = 0; while (i < e.n - 2 && e.s[i + 1] < s) i++;
  const p = e.p, k = i * 3, t = clamp((s - e.s[i]) / (e.s[i + 1] - e.s[i] || 1), 0, 1); let dx = p[k + 3] - p[k], dy = p[k + 4] - p[k + 1]; const m = Math.hypot(dx, dy) || 1; dx *= dir / m; dy *= dir / m;
  o.x = lerp(p[k], p[k + 3], t) + dy * lat; o.y = lerp(p[k + 1], p[k + 4], t) - dx * lat; o.z = lerp(p[k + 2], p[k + 5], t); o.a = Math.atan2(dy, dx); return o;
}

/* ---------- 장면 ---------- */
const SKY = new THREE.Color().setRGB(.5, .6, .72), renderer = new THREE.WebGLRenderer({ canvas: ui.gl, antialias: true, powerPreference: 'high-performance' });
let ratio = Math.min(devicePixelRatio || 1, 1.75); renderer.setPixelRatio(ratio);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .9;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .4, 16000); scene.fog = new THREE.FogExp2(SKY, .00021);
const sun = new THREE.DirectionalLight('#fff0d8', 4.6), SUN = new THREE.Vector3(.551, .749, .369).normalize(); sun.castShadow = true; { const q = MOBILE ? 1536 : 2560; sun.shadow.mapSize.set(q, q); }
Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 1, far: 520 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .25;
scene.add(sun, sun.target);

const V = (x, y, z) => new THREE.Vector3(x, z, -y);
function resize() { const w = ui.gl.clientWidth, h = ui.gl.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }

const FAR = []; let farT = 0;      // 멀리 있는 도로 표시와 소품은 그리지 않는다. 땅은 늘 그린다
function cullFar() { if (T - farT < .4 && farT) return; farT = T || .001; for (const [m, r] of FAR) { const c = m.isInstancedMesh ? m.boundingSphere : m.geometry.boundingSphere; m.visible = Math.hypot(c.center.x - car.x, c.center.z + car.y) - c.radius < r; } }
class Geo {            // 정점 배열을 모아 한 번에 버퍼로 만든다
  constructor() { this.p = []; this.c = []; this.u = []; this.n = []; this.i = []; this.k = []; }
  v(x, y, z, r, g, b, u = 0, v = 0, nx = 0, ny = 0, nz = 1) { this.p.push(x, z, -y); this.c.push(r, g, b); this.u.push(u, v); this.n.push(nx, nz, -ny); return this.p.length / 3 - 1; }
  q(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  mesh(mat, o = {}) {
    if (!this.i.length) return; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); if (this.k.length) g.setAttribute('k', new THREE.Float32BufferAttribute(this.k, this.k.length / (this.p.length / 3))); g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.castShadow = !!o.cast; m.receiveShadow = o.recv !== false; m.matrixAutoUpdate = false; scene.add(m); g.computeBoundingSphere(); if (!ready && !this.k.length && g.boundingSphere.radius < 420) FAR.push([m, o.cast ? (MOBILE ? 950 : 1500) : (MOBILE ? 700 : 1000)]); return m;
  }
}
const CH = 350, chunk = (m, x, y) => { const k = Math.floor(x / CH) + ',' + Math.floor(y / CH); let g = m.get(k); if (!g) m.set(k, g = new Geo()); return g; };
const col = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const ANI = Math.min(8, renderer.capabilities.getMaxAnisotropy());
function tex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANI; return t; }
const lam = o => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
const TT = (n, srgb = true) => { const t = TX[n]; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANI; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, metalness: 0, ...o });
// 셰이더에 월드 좌표와 값 노이즈를 더한다. body는 색을 정하는 조각
const NOISE = 'float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}\n';
function inject(m, { vert = '', head = '', body = '', color = true, uni = {}, end = '' }) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;' + head.replaceAll('/*v*/', '')).replace('#include <fog_vertex>', '#include <fog_vertex>\n{vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nwp=(modelMatrix*q).xyz;}' + vert);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;' + NOISE + head.replace(/attribute[^;]+;/g, '')).replace(color ? '#include <color_fragment>' : '#include <map_fragment>', body).replace('#include <dithering_fragment>', '#include <dithering_fragment>' + end);
  }; m.customProgramCacheKey = () => body + vert + end; return m;
}

function noiseTex(a, b) { return tex(256, 256, (g, w, h) => { const d = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = a + (b - a) * Math.random(); d.data.set([v, v, v, 255], i * 4); } g.putImageData(d, 0, 0); }); }

let waterTex;
const unsky = v => { const q = Math.min(.985, Math.pow(v, 2.2)); return q / (1 - q); };
function buildSky() {            // 사진 하늘을 밝기로 되돌려 조명과 반사에 쓴다. 아래쪽은 땅 색으로 바꾼다
  const w = 1024, h = 512, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(TX.sky.image, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, o = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = (y * w + x) * 4, t = ((h - 1 - y) * w + x) * 4, el = 90 - (y + .5) / h * 180, bl = 6 + 7 * rand(Math.floor(x / 26)) * (rand(Math.floor(x / 26) + 40) > .45 ? 1 : .3);      // 지평선의 건물 윤곽
    if (el < bl) { const f = el > 0 ? .5 : .62 - .2 * clamp(-el / 40, 0, 1), k = el > 0 ? [.24, .25, .26] : [.3, .295, .28]; for (let i = 0; i < 3; i++) o[t + i] = k[i] * f * 1.5; } else for (let i = 0; i < 3; i++) o[t + i] = Math.min(9, unsky(d[s + i] / 255)); o[t + 3] = 1;
  }
  const t = new THREE.DataTexture(o, w, h, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true;
  const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromEquirectangular(t).texture; p.dispose(); t.dispose();
  const S = TX.sky; S.wrapS = THREE.RepeatWrapping; S.generateMipmaps = false; S.minFilter = THREE.LinearFilter;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(15000, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { m: { value: S }, h: { value: SKY }, s: { value: SUN } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 d;uniform sampler2D m;uniform vec3 h,s;' + NOISE + `float fb(vec2 p){float a=0.,k=.5;for(int i=0;i<5;i++){a+=k*vn(p);p=p*2.1+3.7;k*=.5;}return a;}
      void main(){vec3 n=normalize(d);float e=max(n.y,.004);vec2 u=vec2(atan(n.z,n.x)/6.2831853+.5,asin(e)/3.1415927+.5),q=n.xz/(e+.22)*5.;
      vec2 w=vec2(fb(q*2.6),fb(q*2.6+9.))-.5;u+=w*vec2(.007,.011);vec3 c=texture2D(m,u).rgb;c=pow(c,vec3(2.2));c=c/(1.-min(c,vec3(.985)));
      float g=dot(c,vec3(.333)),cl=smoothstep(.12,.45,1.-(c.b-c.r)/(g+.05));c*=1.+cl*(fb(q*7.)-.5)*.42;c=mix(c,c*vec3(.72,.88,1.12),1.-cl);
      c=min(c,vec3(5.));float a=dot(n,s);c+=vec3(1.,.93,.8)*pow(max(a,0.),2600.)*14.;c=mix(h,c,smoothstep(-.005,.13,n.y));gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }));
  sky.renderOrder = -1; sky.onBeforeRender = () => { sky.position.copy(cam.position); sky.updateMatrixWorld(); }; sky.frustumCulled = false; scene.add(sky);
}
function buildTerrain() {
  buildSky();
  const { nx, ny, g: G, x0, y0 } = grid, S = 47, u = { tg: { value: TT('grass') }, tc: { value: TT('canopy') }, ts: { value: TT('soil') }, tk: { value: TT('concrete') }, ta: { value: TT('asphalt') } };
  // k = 숲, 풀, 밭, 도시. 거리에 따라 숲 바닥에서 수관 무늬로 넘어간다
  const mat = inject(std({ roughness: 1, envMapIntensity: .75 }), { uni: u, head: 'attribute vec4 k;varying vec4 vk;/*v*/uniform sampler2D tg,tc,ts,tk,ta;', vert: 'vk=k;', body: `
    vec2 p=wp.xz;float far=smoothstep(60.,320.,length(cameraPosition-wp)),n1=vn(p*.045),n2=vn(p*.21),n3=vn(p*.9);
    vec3 g=texture2D(tg,p/4.3).rgb,g2=texture2D(tg,p/31.).rgb;g=mix(g,g2,.35+.35*far)*mix(vec3(.85,1.,.7),vec3(1.35,1.2,.75),n1)*1.25;
    vec3 so=texture2D(ts,p/3.7).rgb,cr=mix(so*1.25,g*1.1,smoothstep(.35,.7,vn(p*vec2(.05,.35))));
    vec3 fo=mix(mix(so*.75,g*.6,n2),texture2D(tc,p/62.).rgb*1.05,far);
    vec3 co=texture2D(tk,p/9.).rgb*mix(.72,.95,n1),as=texture2D(ta,p/6.).rgb*.95,ur=mix(co,as,smoothstep(.42,.5,vn(p*.028+7.)));float tw=step(-760.,p.x)*step(p.x,160.)*step(-620.,p.y)*step(p.y,480.);ur=mix(ur,mix(so,g,.6),smoothstep(.66,.74,n2*.6+n1*.4)*(1.-tw));ur=mix(ur,mix(as*1.12,co*.95,smoothstep(.45,.55,vn(p*.02+3.))*.6),tw*.85);
    vec4 w=vk+(n3-.5)*.35*step(.02,vk)*step(vk,vec4(.98));w=max(w,0.);w=pow(w,vec4(2.5));w/=dot(w,vec4(1.))+1e-4;
    diffuseColor.rgb=fo*w.x+g*w.y+cr*w.z+ur*w.w;diffuseColor.rgb*=vColor;` + hole });
  const nrm = (i, j) => { const l = H[j * nx + Math.max(0, i - 1)], r = H[j * nx + Math.min(nx - 1, i + 1)], d = H[Math.max(0, j - 1) * nx + i], u = H[Math.min(ny - 1, j + 1) * nx + i], a = l - r, b = d - u, m = Math.hypot(a, b, 2 * G); return [a / m, b / m, 2 * G / m]; };
  const WT = [[0, 1, 0, 0], [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [0, .4, .6, 0]];
  const built = (x, y) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of wallHash.get(key(x + a * CELL, y + b * CELL)) || []) if (s[5] - s[4] > 6 || Math.hypot(s[0] - x, s[1] - y) < 16) return true; return false; };        // 건물이 없는 빈 땅은 풀밭과 흙으로
  for (let J = 0; J < ny - 1; J += S) for (let I = 0; I < nx - 1; I += S) {
    const m = new Geo(), w = Math.min(S, nx - 1 - I), h = Math.min(S, ny - 1 - J);
    for (let j = J; j <= J + h; j++) for (let i = I; i <= I + w; i++) { const wet = water[j * nx + i], f = wet ? .5 : 1, x = x0 + i * G, y = y0 + j * G; m.v(x, y, H[j * nx + i], f, f, f, 0, 0, ...nrm(i, j)); m.k.push(...WT[wet ? 5 : LC[j * nx + i] === 4 && !built(x, y) ? 5 : LC[j * nx + i]]); }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i, b = a + 1, c = a + w + 1, d = c + 1; m.i.push(a, b, c, b, d, c); }
    m.mesh(mat);
  }
  // 멀리 보이는 실제 산세(팔공산 방향 포함)
  const f = W.far, m = new Geo(), x1 = x0 + (nx - 1) * G, y1 = y0 + (ny - 1) * G;
  for (let j = 0; j < f.n; j++) for (let i = 0; i < f.n; i++) {
    const x = f.x0 + i * f.g, y = f.y0 + j * f.g, k = j * f.n + i; let z = FARH[k]; const lo = clamp((z - 45) / 45, 0, 1), out = Math.max(x0 - x, x - x1, y0 - y, y - y1); z -= out < 20 ? 60 : 3;
    const a = FARH[j * f.n + Math.max(0, i - 1)] - FARH[j * f.n + Math.min(f.n - 1, i + 1)], b = FARH[Math.max(0, j - 1) * f.n + i] - FARH[Math.min(f.n - 1, j + 1) * f.n + i], l = Math.hypot(a, b, 2 * f.g); m.v(x, y, z, lo, lo, lo, 0, 0, a / l, b / l, 2 * f.g / l);
  }
  for (let j = 0; j < f.n - 1; j++) for (let i = 0; i < f.n - 1; i++) { const a = j * f.n + i; m.i.push(a, a + 1, a + f.n, a + 1, a + f.n + 1, a + f.n); }
  m.mesh(inject(std({ roughness: 1, envMapIntensity: .7 }), { uni: u, head: 'uniform sampler2D tg,tc,ts,tk,ta;', body: `vec2 p=wp.xz;float n=vn(p*.012),b=step(.5,vn(p*.035))*.5+vn(p*.05)*.5;vec3 fo=mix(texture2D(tc,p/150.).rgb,texture2D(tc,p/610.).rgb,.5)*mix(.8,1.15,n);
    vec3 ci=mix(vec3(.2,.2,.19),vec3(.42,.41,.38),b)*mix(.8,1.1,n);ci=mix(ci,texture2D(tg,p/90.).rgb,smoothstep(.55,.7,vn(p*.004)));diffuseColor.rgb=mix(ci,fo,smoothstep(.15,.5,vColor.r+(n-.5)*.4));` }), { recv: false }).frustumCulled = false;
  waterTex = TT('water_n', false); waterTex.repeat.set(1, 1); const wm = new THREE.MeshStandardMaterial({ color: '#1d3a3c', roughness: .07, metalness: .05, normalMap: waterTex, normalScale: new THREE.Vector2(.32, .32), envMapIntensity: 1.35, transparent: true, opacity: .94 });
  for (const [, r, holes] of W.water) {
    const o = [], hs = holes.map(h => { const a = []; for (let i = 0; i < h.length; i += 2) a.push(new THREE.Vector2(h[i], h[i + 1])); return a; }); for (let i = 0; i < r.length; i += 3) o.push(new THREE.Vector2(r[i], r[i + 1]));
    const g = new Geo(); let zz = 1e9; for (let i = 0; i < r.length; i += 3) { g.v(r[i], r[i + 1], r[i + 2], 1, 1, 1, r[i] / 14, r[i + 1] / 14); zz = Math.min(zz, r[i + 2]); } for (const h of hs) for (const q of h) g.v(q.x, q.y, zz, 1, 1, 1, q.x / 14, q.y / 14);
    for (const f of THREE.ShapeUtils.triangulateShape(o, hs)) g.i.push(...f); g.mesh(wm);
  }
}

/* 도로 */
function offs(e) {           // 각 점의 오른쪽 법선
  if (e.o) return e.o; const o = e.o = new Float32Array(e.n * 2), p = e.p;
  for (let i = 0; i < e.n; i++) { const a = Math.max(0, i - 1) * 3, b = Math.min(e.n - 1, i + 1) * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], m = Math.hypot(dx, dy) || 1; o[i * 2] = dy / m; o[i * 2 + 1] = -dx / m; } return o;
}
function ribbon(g, e, l, r, up, c, s0 = 0, s1 = e.L, tile = 6) {
  if (s1 - s0 < .2) return; const o = offs(e), p = e.p, st = []; let prev = -1;
  const put = (i, t) => { const j = Math.min(i + 1, e.n - 1), x = lerp(p[i * 3], p[j * 3], t), y = lerp(p[i * 3 + 1], p[j * 3 + 1], t), z = lerp(p[i * 3 + 2], p[j * 3 + 2], t) + up, ox = lerp(o[i * 2], o[j * 2], t), oy = lerp(o[i * 2 + 1], o[j * 2 + 1], t);
    const a = g.v(x + ox * l, y + oy * l, z, ...c, (x + ox * l) / tile, (y + oy * l) / tile), b = g.v(x + ox * r, y + oy * r, z, ...c, (x + ox * r) / tile, (y + oy * r) / tile); if (prev >= 0) g.q(prev, prev + 1, b, a); prev = a; };
  for (let i = 0; i < e.n; i++) { const s = e.s[i], nx = i < e.n - 1 ? e.s[i + 1] : 1e9; if (s >= s0 && s <= s1) put(i, 0); if (i < e.n - 1) { if (s < s0 && nx > s0) put(i, (s0 - s) / (nx - s)); if (s < s1 && nx > s1) put(i, (s1 - s) / (nx - s)); } }
}
const isJ = k => nodes.get(k).length > 2;
// 인도: 연석을 세워 올리고, 다른 도로와 만나는 곳은 비운다
const BRICK = [1, .7, .58], brick = inTown;      // 이시아폴리스와 팔공로의 붉은 벽돌 인도(기사 사진과 항공사진에서 확인)
function sidewalk(g, e, h) {
  const o = offs(e), p = e.p, wd = 2.4, n = Math.max(1, Math.round(e.L / 3));
  for (const sd of [-1, 1]) { let prev = null;
    for (let q = 0; q <= n; q++) {
      const s = e.L * q / n; let i = 0; while (i < e.n - 2 && e.s[i + 1] < s) i++; const t = clamp((s - e.s[i]) / (e.s[i + 1] - e.s[i] || 1), 0, 1), L = k => lerp(p[i * 3 + k], p[i * 3 + 3 + k], t), ox = lerp(o[i * 2], o[i * 2 + 2], t) * sd, oy = lerp(o[i * 2 + 1], o[i * 2 + 3], t) * sd, x = L(0), y = L(1), z = L(2);
      let ok = true; for (const f of [.3, 1.3, 2.3]) if (inRoad(x + ox * (h + f), y + oy * (h + f), z, e)) { ok = false; break; }
      if (!ok) { prev = null; continue; }
      const v = s / 2.4, W1 = brick(x, y) ? BRICK : [1, 1, 1], r = [[h, .04, 0, -ox, -oy, 0], [h, .17, .05, -ox, -oy, 0], [h, .17, .05, 0, 0, 1], [h + wd, .17, 1, 0, 0, 1], [h + wd, -.3, 1, ox, oy, 0]].map(([d, dz, u, a, b, c], j) => g.v(x + ox * d, y + oy * d, z + dz, ...W1, u, v + (j < 2 ? .02 : 0), a, b, c));
      if (prev) for (const [a, b] of [[0, 1], [2, 3], [3, 4]]) sd < 0 ? g.q(prev[a], r[a], r[b], prev[b]) : g.q(prev[a], prev[b], r[b], r[a]); prev = r;
    } }
}
function inRoad(x, y, z, me) { for (const [e, i] of segHash.get(key(x, y)) || []) { if (e === me) continue; const p = e.p, k = i * 3, dx = p[k + 3] - p[k], dy = p[k + 4] - p[k + 1], t = clamp(((x - p[k]) * dx + (y - p[k + 1]) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1); if (Math.hypot(x - p[k] - t * dx, y - p[k + 1] - t * dy) < e.w / 2 + .15 && Math.abs(lerp(p[k + 2], p[k + 5], t) - z) < 3) return true; } return false; }
function buildRoads() {
  const A = new Map(), S = new Map(), M = new Map(), D = new Map(), asp = [.62, .6, .62, .64, .7, .8, .86, .95, .92].map(v => [v, v, v]), white = [.8, .8, .78], yel = [.78, .5, .08], conc = [.8, .79, .76];
  const trim = k => { const l = nodes.get(k); if (l.length < 3) return 0; return Math.max(...l.map(q => q.e.w)) / 2 + 1.5; };
  for (const e of R) {
    const mx = e.p[(e.n >> 1) * 3], my = e.p[(e.n >> 1) * 3 + 1], h = e.w / 2, major = e.c <= 4, a = chunk(A, mx, my), m = chunk(M, mx, my);
    ribbon(a, e, -h, h, .06, asp[e.c]);
    if (e.c >= 2 && e.c <= 5 && !e.link && !isUnder(e) && !crossing(e)) sidewalk(chunk(S, mx, my), e, h);
    const lk = e.link ? 10 : 0, t0 = trim(e.a) + lk, t1 = e.L - trim(e.b) - lk, line = (x, c, w = .14) => ribbon(m, e, x - w / 2, x + w / 2, .1, c, t0, t1), dash = x => { for (let s = Math.ceil(t0 / 8) * 8; s + 3 < t1; s += 8) ribbon(m, e, x - .07, x + .07, .1, white, s, s + 3); };
    if (e.c <= 5 && t1 - t0 > 4) {
      if (major || e.link) { line(-h + .25, white); line(h - .25, white); }
      if (e.one) { const n = Math.max(1, Math.floor(e.w / 3.05)); for (let i = 1; i < n; i++) dash(-h + e.w * i / n); }
      else if (e.w >= 5.5) { if (e.w >= 9) { line(-.17, yel); line(.17, yel); const n = Math.floor(h / 2.8); for (let i = 1; i < n; i++) { dash(-h * i / n); dash(h * i / n); } } else line(0, yel); }
    }
    // 고가·옹벽 측면
    if (e.el) { const o = offs(e), g = chunk(D, mx, my), p = e.p;
      for (let i = 0; i < e.n - 1; i++) if (e.el[i] || e.el[i + 1]) for (const sd of [-1, 1]) {
        const w = sd * (h + .3), P = [i, i + 1].map(j => { const x = p[j * 3] + o[j * 2] * w, y = p[j * 3 + 1] + o[j * 2 + 1] * w, z = p[j * 3 + 2], gap = z - terr(x, y); return [x, y, z, gap < 4 ? Math.max(.2, gap + .6) : 1.3, o[j * 2] * sd, o[j * 2 + 1] * sd, gap]; });
        const mid = (e.s[i] + e.s[i + 1]) / 2, rail = P[0][6] > 1.8 && P[1][6] > 1.8 && !(isJ(e.a) && mid < 14) && !(isJ(e.b) && mid > e.L - 14), up = rail ? .85 : .02;
        const f = P.map(q => [g.v(q[0], q[1], q[2] - q[3], ...conc, (q[0] + q[1]) / 6, (q[2] - q[3]) / 6, q[4], q[5], 0), g.v(q[0], q[1], q[2] + up, ...conc, (q[0] + q[1]) / 6, (q[2] + up) / 6, q[4], q[5], 0)]); g.q(f[0][0], f[1][0], f[1][1], f[0][1]);
        if (sd > 0) { const u = P.map((q, j) => { const k = i + j; return [g.v(q[0], q[1], q[2] - q[3] + .02, ...conc, 0, 0, 0, 0, -1), g.v(p[k * 3] - o[k * 2] * w, p[k * 3 + 1] - o[k * 2 + 1] * w, q[2] - q[3] + .02, ...conc, 0, 0, 0, 0, -1)]; }); if (P[0][6] > 4) g.q(u[0][0], u[1][0], u[1][1], u[0][1]); }
      } }
  }
  for (const [, l] of nodes) {         // 교차부를 원판으로 메운다
    const q = l.reduce((a, b) => a.e.w > b.e.w ? a : b), e = q.e, i = (q.d > 0 ? 0 : e.n - 1) * 3, r = e.w / 2, x = e.p[i], y = e.p[i + 1], z = e.p[i + 2] + .06, g = chunk(A, x, y), c = asp[e.c], o = g.v(x, y, z, ...c, x / 6, y / 6);
    for (let k = 0; k <= 14; k++) { const a = k / 14 * TAU, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r, v = g.v(px, py, z, ...c, px / 6, py / 6); if (k) g.i.push(o, v - 1, v); }
  }
  for (const [x, y, a, w, z] of W.crosswalks) { const g = chunk(M, x, y), dx = Math.cos(a), dy = Math.sin(a), n = Math.floor(w / .95); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * .95, v = [[-2, -.24], [2, -.24], [2, .24], [-2, .24]].map(([s, t]) => g.v(x + dx * s - dy * (o + t), y + dy * s + dx * (o + t), z + .11, ...white)); g.q(...v); } }
  for (const s of W.signals) for (const p of s.ap) { const e = R[p[0]], g = chunk(M, p[3], p[4]), dx = p[5], dy = p[6], h = e.w / 2 - .3, z = p[1] > 0 ? at(e, e.L - p[2]).z : at(e, p[2]).z, l = e.one ? -h : .3; g.q(...[[-.25, l], [-.25, h], [.25, h], [.25, l]].map(([f, r]) => g.v(p[3] + dx * f + dy * r, p[4] + dy * f - dx * r, z + .11, ...white))); }
  const F = new Map(), FB = new Map(), path = [.75, .66, .52]; for (const f of W.foot) { const e = { p: f, n: f.length / 3, s: [0] }; for (let i = 1; i < e.n; i++) e.s[i] = e.s[i - 1] + Math.hypot(f[i * 3] - f[i * 3 - 3], f[i * 3 + 1] - f[i * 3 - 2]); e.L = e.s[e.n - 1]; const b = brick(f[0], f[1]); ribbon(chunk(b ? FB : F, f[0], f[1]), e, b ? -1.6 : -1, b ? 1.6 : 1, .12, b ? [.68, .44, .36] : path); }
  const off = (n, o) => std({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 4, ...o }), V2 = v => new THREE.Vector2(v, v);
  const road = inject(off(2, { map: TT('asphalt'), normalMap: TT('asphalt_n', false), normalScale: V2(.8), roughness: .88 }), { body: 'float a1=vn(wp.xz*.06),a2=vn(wp.xz*.35);diffuseColor.rgb*=vColor*mix(.78,1.16,a1)*mix(.93,1.07,a2);float pt=smoothstep(.79,.8,vn(floor(wp.xz*.11)+.5));diffuseColor.rgb*=1.-.16*pt;' });
  const paint = inject(off(3, { transparent: true, roughness: .7 }), { body: 'diffuseColor.rgb*=vColor*mix(.8,1.,vn(wp.xz*.5));diffuseColor.a=.93-.55*smoothstep(.55,.9,vn(wp.xz*9.)*.6+vn(wp.xz*1.3)*.5);' });
  const mats = [std({ side: THREE.DoubleSide, map: TT('paver'), normalMap: TT('paver_n', false), normalScale: V2(.7) }), off(1, { map: TT('soil') }), road, paint, std({ side: THREE.DoubleSide, map: TT('concrete') })];
  const fb = off(1, { map: TT('concrete') }); for (const g of FB.values()) g.mesh(fb);
  [S, F, A, M, D].forEach((m, i) => { for (const g of m.values()) g.mesh(mats[i], { cast: i === 4 }); });
  const pi = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ map: TT('concrete'), roughness: .95 }), W.pillars.length || 1), mt = new THREE.Matrix4();
  W.pillars.forEach(([x, y, a, b, w], i) => { const k = Math.min(2.2, w * .3); mt.makeScale(k, b - a, k).setPosition(x, (a + b) / 2, -y); pi.setMatrixAt(i, mt); }); pi.castShadow = pi.receiveShadow = true; scene.add(pi);
}

/* 건물: 바닥 모양은 데이터, 벽은 종류별 재질. k = 땅에서의 높이(아래쪽 때와 그늘) */
const wallMat = n => inject(new THREE.MeshStandardMaterial({ vertexColors: true, map: TT(n), normalMap: TT(n + '_n', false), roughnessMap: TT(n + '_m', false), metalnessMap: TX[n + '_m'], roughness: 1, metalness: 1, envMapIntensity: 1.1, side: n === 'panel' || n === 'gable' || n === 'tsg' || n === 'was' || n === 'mp' ? THREE.DoubleSide : THREE.FrontSide }), { head: 'attribute float k;varying float vk;', vert: 'vk=k;',
  body: 'float tm=texture2D(roughnessMap,vRoughnessMapUv).r,n1=vn(vec2(wp.x+wp.z,wp.y)*.13),n2=vn(vec2(wp.x-wp.z,wp.y*.4)*.8);diffuseColor.rgb*=mix(vec3(1.),vColor*mix(.86,1.06,n1)*mix(.95,1.03,n2),tm);diffuseColor.rgb*=mix(.5,1.,smoothstep(-.4,3.2,vk));' });
const SETS = { apt: [12, 11.6, 4, 2], gable: [12, 11.6, 4, 4], office: [12, 15.2, 4, 8], villa: [10, 12.4, 4, 1], house: [10, 6.2, 2, 1], panel: [8, 8, 2, 8], shop: [16, 3.8, 1, 4], ts: [12, 11.6, 4, 1], wa: [12, 11.6, 4, 1], was: [12, 11.6, 4, 3], tsg: [12, 11.6, 4, 3], cw: [12, 14.4, 4, 8], mp: [8, 8, 2, 3], ht: [9.2, 11.6, 4, 1], strip: [12, 14.4, 4, 4], dot: [20, 20, 1, 1], mall: [12, 11, 1, 3] };   // 폭, 높이, 층수, 가로 칸 수
function buildBuildings() {
  const TINT = { apt: ['#fffaf0', '#f3ead9', '#eef0ee', '#fff6e6'], office: ['#ffffff', '#d9dcdc', '#efe6d6', '#c7ced2'], villa: ['#e9c9ae', '#c98a68', '#e8ddcc', '#d8d6d0', '#b27a5e', '#cfb79c'], house: ['#fff8ea', '#efe3cd', '#e3e6e4', '#f2dcc2'], panel: ['#dfe6ea', '#a9bccb', '#e6e2d8', '#b6c6b2', '#8d9aa6'], shop: ['#ffffff'] };
  for (const k in TINT) TINT[k] = TINT[k].map(col); TINT.gable = TINT.apt; const HEX = new Map(), hex = h => { let c = HEX.get(h); if (!c) HEX.set(h, c = col(h)); return c; };
  const ROOF = [[.62, .62, .6], [.36, .5, .4], [.4, .56, .44], [.66, .64, .6], [.5, .52, .54]], TILE = ['#7a4030', '#3f5a73', '#4a4c4e', '#6d3a2a'].map(col), L = {}, roofs = new Map(), skirts = new Map(), tiles = new Map(); for (const n in SETS) L[n] = new Map();
  const box = (g, x, y, z, w, d, h, a, c) => { const ca = Math.cos(a), sa = Math.sin(a), B = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([p, q]) => [x + (p * ca - q * sa) / 2, y + (p * sa + q * ca) / 2]); for (let i = 0; i < 4; i++) { const A = B[i], D = B[(i + 1) % 4], l = Math.hypot(D[0] - A[0], D[1] - A[1]) || 1, nx = (D[1] - A[1]) / l, ny = (A[0] - D[0]) / l; g.q(...[[A, 0], [D, 0], [D, h], [A, h]].map(([q, e]) => g.v(q[0], q[1], z + e, ...c, (q[0] + q[1]) / 6, e / 6, nx, ny, 0))); } g.q(...B.map(q => g.v(q[0], q[1], z + h, ...c, q[0] / 6, q[1] / 6))); };
  BLD.forEach((b, id) => {
    const [, st, ht, fl, z, nm, r, lk = []] = b, [fs, ss, wt, bf, bt, rt] = lk; if (fs === 'LM') return; const n = r.length / 2, cx = r[0], cy = r[1], kind = st === 0 ? 'apt' : st === 1 ? 'office' : st === 3 ? 'panel' : fl >= 3 ? 'villa' : 'house', low = kind === 'house', shop = (!fs || bf < 0) && (st === 1 || (st === 2 && fl >= 3)) && fl > 1, fh = st === 0 ? 2.9 : st === 1 ? 3.8 : 3.1, gz = z + .5, z1 = shop ? gz + 3.8 : gz, flat = !(low && n === 4 && rand(id + 3) > .35), par = flat ? (st === 3 ? .3 : 1) : 0;
    const floors = Math.max(1, fl - (shop ? 1 : 0)), top = st === 3 || (fs && st) ? z + ht : z1 + floors * fh, tint = k => { if (wt && k !== 'shop') return hex(wt); const t = TINT[k] || TINT.shop; return t[Math.floor(rand(id) * t.length)]; }, du = Math.floor(rand(id + 1) * 8), dv = Math.floor(rand(id + 2) * 4); let big = 0, ba = 0;
    const wall = (set, i, a, c, base, free, own) => { const g = chunk(L[set], cx, cy), [tw, th, tf, tb] = SETS[set], j = (i + 1) % n, x = r[i * 2], y = r[i * 2 + 1], X = r[j * 2], Y = r[j * 2 + 1], len = Math.hypot(X - x, Y - y); if (len < .05) return; const nx = (Y - y) / len, ny = (x - X) / len, bay = tw / tb, k = (free ? len / bay : Math.max(1, Math.round(len / bay))) / tb, u0 = (du + i * 3) % tb / tb, v0 = dv % tf / tf, ti = own ? hex(own) : tint(set);
      g.q(...[[x, y, a, 0], [X, Y, a, k], [X, Y, c, k], [x, y, c, 0]].map(([p, o, h, s]) => { const v = g.v(p, o, h, ...ti, u0 + s, v0 + (h - base) / th, nx, ny, 0); g.k.push(h - gz); return v; })); };
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, dx = r[j * 2] - r[i * 2], dy = r[j * 2 + 1] - r[i * 2 + 1], len = Math.hypot(dx, dy); if (len > big) { big = len; ba = Math.atan2(dy, dx); }
      const narrow = st === 0 ? len < 11.5 : len < 3, set = narrow && !(fs && st) ? ss || 'gable' : fs || kind, free = narrow || st === 3 || !!fs && !!st, zb = z1 + Math.max(0, bf || 0) * fh; if (bf > 0) wall(set, i, z1, Math.min(zb, top), z1, free, bt); if (zb < top) wall(set, i, zb, top, z1, free); if (narrow || st === 3) wall(set, i, z, z1, z1, true); else if (!shop) wall('gable', i, z, z1, z1, true);
      if (shop) { wall(len < 3 ? 'gable' : 'shop', i, gz, z1, gz, len < 3); wall('gable', i, z, gz, gz, true); } if (par) wall(st === 3 ? 'panel' : 'gable', i, top, top + par, top, true);
      if (len > .5) { const g = chunk(skirts, cx, cy), nx = dy / len, ny = -dx / len, e = 2.6, P = [[r[i * 2], r[i * 2 + 1], .62], [r[j * 2], r[j * 2 + 1], .62], [r[j * 2] + nx * e, r[j * 2 + 1] + ny * e, 0], [r[i * 2] + nx * e, r[i * 2 + 1] + ny * e, 0]]; g.q(...P.map(([x, y, a]) => { const v = g.v(x, y, terr(x, y) + .05, 0, 0, 0); g.k.push(a); return v; })); }
    }
    const o = []; let mx = 0, my = 0; for (let i = 0; i < n; i++) { o.push(new THREE.Vector2(r[i * 2], r[i * 2 + 1])); mx += r[i * 2] / n; my += r[i * 2 + 1] / n; }
    if (!flat) {           // 작은 주택은 모임지붕
      const g = chunk(tiles, cx, cy), c = TILE[Math.floor(rand(id + 9) * 4)], l0 = o[0].distanceTo(o[1]), l1 = o[1].distanceTo(o[2]), q = l0 > l1 ? [o[0], o[1], o[2], o[3]] : [o[1], o[2], o[3], o[0]], C = new THREE.Vector2(mx, my), sh = Math.min(l0, l1), rh = Math.min(2.4, sh * .32), E = q.map(p => p.clone().sub(C).multiplyScalar(1 + .9 / (p.distanceTo(C) || 1)).add(C)), mid = (a, b) => a.clone().add(b).multiplyScalar(.5), a = mid(q[3], q[0]), d = mid(q[1], q[2]), ln = a.distanceTo(d) || 1, k = Math.min(.45, sh * .42 / ln), A = a.clone().lerp(d, k), D = d.clone().lerp(a, k);
      const face = (...P) => { const e1 = P[1], e0 = P[0], e2 = P[2], ux = e1[0] - e0[0], uy = e1[1] - e0[1], uz = e1[2] - e0[2], vx = e2[0] - e0[0], vy = e2[1] - e0[1], vz = e2[2] - e0[2]; let N = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const m = Math.hypot(...N) || 1; N = N.map(w => w / m); const l = Math.hypot(ux, uy) || 1, I = P.map(p => g.v(...p, ...c, ((p[0] - e0[0]) * ux + (p[1] - e0[1]) * uy) / l / 1.2, (p[2] - top) * 1.6, ...N)); for (let i = 2; i < I.length; i++) g.i.push(I[0], I[i - 1], I[i]); }, t3 = (p, h) => [p.x, p.y, top + h];
      face(t3(E[0], -.1), t3(E[1], -.1), t3(D, rh), t3(A, rh)); face(t3(E[2], -.1), t3(E[3], -.1), t3(A, rh), t3(D, rh)); face(t3(E[1], -.1), t3(E[2], -.1), t3(D, rh)); face(t3(E[3], -.1), t3(E[0], -.1), t3(A, rh)); return;
    }
    const rc = rt ? hex(rt) : ROOF[Math.floor(rand(id + 9) * 5)], rg = chunk(roofs, cx, cy), k = rg.p.length / 3; for (const q of o) rg.v(q.x, q.y, top, ...rc, q.x / 9, q.y / 9); for (const f of THREE.ShapeUtils.triangulateShape(o, [])) rg.i.push(...f.map(v => v + k));
    const inside = (x, y) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) if (o[i].y > y !== o[j].y > y && x < (o[j].x - o[i].x) * (y - o[i].y) / (o[j].y - o[i].y) + o[i].x) c = !c; return c; };
    if (st === 0 && fl > 9) { if (inside(mx, my)) { box(rg, mx, my, top, 7, 5, 3.6, ba, [.95, .92, .86]); box(rg, mx, my, top + 3.6, 3, 3, 1.4, ba, [.8, .8, .78]); } }
    else if (big > 7) for (let i = 0; i < 4; i++) { const a = rand(id * 5 + i) * 6.3, d = big * .28 * rand(id * 7 + i), x = mx + Math.cos(a) * d, y = my + Math.sin(a) * d; if (inside(x, y) && inside(x + 1, y + 1) && inside(x - 1, y - 1)) i === 0 && st !== 3 ? box(rg, x, y, top, 3, 3.4, 2.5, ba, [.88, .85, .8]) : box(rg, x, y, top, 1.1, .8, 1, ba, [.86, .87, .87]); }
  });
  for (const k in L) { const m = wallMat(k); for (const g of L[k].values()) g.mesh(m, { cast: true }); }
  const rm = std({ map: TT('concrete') }); for (const g of roofs.values()) g.mesh(rm, { cast: true });
  const tm = std({ roughness: .75, side: THREE.DoubleSide, map: tex(64, 64, (g, w) => { const l = g.createLinearGradient(0, 0, w, 0); l.addColorStop(0, '#777'); l.addColorStop(.35, '#fff'); l.addColorStop(1, '#999'); g.fillStyle = l; g.fillRect(0, 0, w, w); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 56, w, 8); }) }); tm.map.repeat.set(4, 2); for (const g of tiles.values()) g.mesh(tm, { cast: true });
  const sm = inject(new THREE.MeshBasicMaterial({ color: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, side: THREE.DoubleSide }), { head: 'attribute float k;varying float vk;', vert: 'vk=k;', body: 'diffuseColor.a=vk*vk*1.3;' }); for (const g of skirts.values()) g.mesh(sm, { recv: false });
}
function merge(parts) { const g = new Geo(); for (const [geo, c, mt] of parts) { const q = geo.index ? geo.toNonIndexed() : geo; if (mt) q.applyMatrix4(mt); q.computeVertexNormals(); const p = q.attributes.position, n = q.attributes.normal, k = g.p.length / 3; for (let i = 0; i < p.count; i++) { g.p.push(p.getX(i), p.getY(i), p.getZ(i)); g.n.push(n.getX(i), n.getY(i), n.getZ(i)); g.c.push(...c); g.i.push(k + i); } } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); b.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3)); return b; }
const T3 = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
/* 나무: 가까우면 잎 사진을 붙인 3D, 멀면 그 3D를 찍은 그림 한 장 */
const treeChunks = [], KIND = [], NEAR = MOBILE ? 60 : 95, NEARN = MOBILE ? 70 : 170, uNear = { value: NEAR };
function treeGeo(kind, seed) {
  const pine = kind === 'pine', wood = new Geo(), leaf = new Geo(); let q = seed; const rn = () => rand(q++ * 1.37);
  const tube = (a, b, r0, r1) => { const d = b.clone().sub(a).normalize(), u = new THREE.Vector3(Math.abs(d.z) > .9 ? 1 : 0, 0, Math.abs(d.z) > .9 ? 0 : 1).cross(d).normalize(), v = d.clone().cross(u), P = []; for (let i = 0; i <= 6; i++) { const t = i / 6 * TAU, n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t)); P.push([wood.v(a.x + n.x * r0, a.y + n.y * r0, a.z + n.z * r0, .8, .8, .8, i / 3, 0, n.x, n.y, n.z), wood.v(b.x + n.x * r1, b.y + n.y * r1, b.z + n.z * r1, .8, .8, .8, i / 3, a.distanceTo(b) / 1.5, n.x, n.y, n.z)]); } for (let i = 0; i < 6; i++) wood.q(P[i][0], P[i + 1][0], P[i + 1][1], P[i][1]); };
  const N = (x, y, z) => new THREE.Vector3(x, y, z), Ht = pine ? 9.5 : 7.6, base = pine ? 2.6 : 2.3, C = N(0, 0, pine ? 5.6 : 5), card = (p, dir, s, sh) => { const d = dir.clone().normalize(), side = N(rn() - .5, rn() - .5, rn() * .4 - .2).cross(d).normalize().multiplyScalar(s * .5), up = d.multiplyScalar(s), n = p.clone().addScaledVector(up, .5).sub(C); n.z = n.z * .7 + 1.1; n.normalize(); const A = p.clone().sub(side), B = p.clone().add(side); leaf.q(...[[A, 0, 0], [B, 1, 0], [B.clone().add(up), 1, 1], [A.clone().add(up), 0, 1]].map(([w, a, b]) => leaf.v(w.x, w.y, w.z, sh, sh, sh, a, b, n.x, n.y, n.z))); };
  const bend = N(rn() * .5 - .25, rn() * .5 - .25, 0), at = t => N(bend.x * t * t * 2, bend.y * t * t * 2, t * Ht * .93); for (let i = 0; i < 5; i++) tube(at(i / 5), at((i + 1) / 5), .19 * (1 - i / 5.6), .19 * (1 - (i + 1) / 5.6));
  const nb = pine ? 30 : 25; for (let i = 0; i < nb; i++) {
    const t = lerp(base / Ht, .97, (i + rn() * .7) / nb), a = i * 2.4 + rn(), len = pine ? lerp(2.5, .5, (t - .25) / .75) * (.75 + rn() * .5) : 2.9 * Math.sin(clamp((t - .16) / .84, .08, .97) * Math.PI) ** .6 * (.75 + rn() * .4), o = at(t), d = N(Math.cos(a), Math.sin(a), pine ? .12 : .5 + t * .5).normalize(), e = o.clone().addScaledVector(d, len); tube(o, e, .05, .015);
    const m = pine ? 5 : 6; for (let j = 0; j < m; j++) { const f = (j + .6) / m, p = o.clone().addScaledVector(d, len * f * .85), sp = d.clone().add(N((rn() - .5) * 1.9, (rn() - .5) * 1.9, (rn() - .2) * (pine ? .8 : 1.2))); card(p, sp, (pine ? 1.5 : 1.75) * (.75 + rn() * .5), lerp(.5, 1.08, clamp(p.clone().sub(C).length() / 3.2, 0, 1)) * (.85 + rn() * .3)); }
  }
  const mk = g => { const b = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', g.p, 3], ['color', g.c, 3], ['uv', g.u, 2], ['normal', g.n, 3]]) b.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); b.setIndex(g.i); return b; }; return [mk(wood), mk(leaf), Ht + (pine ? 1 : 1.2)];
}
function shoot([wood, leaf, h], lm, wm, bg) {            // 원거리용 그림을 실행할 때 한 번 찍는다
  const rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 }), sc = new THREE.Scene(), c = new THREE.OrthographicCamera(-h / 2, h / 2, h, 0, .1, 60), b = m => new THREE.MeshBasicMaterial({ map: m.map, vertexColors: true, alphaTest: m.alphaTest, side: THREE.DoubleSide });
  sc.add(new THREE.Mesh(wood, b(wm)), new THREE.Mesh(leaf, b(lm))); c.position.set(0, 0, 30); c.updateMatrixWorld(); const old = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha(), tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(bg, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(sc, c); renderer.setRenderTarget(null); renderer.setClearColor(old, oa); renderer.toneMapping = tm; return rt.texture;
}
function buildTrees() {
  const wm = std({ map: TT('bark') }), t = [...W.trees], grey = c => new THREE.Color(c);
  // 숲에는 화면용 나무를 더 심는다
  const st = MOBILE ? 1 : 1; for (let j = 2; j < grid.ny - 2; j += st) for (let i = 2; i < grid.nx - 2; i += st) { const k = j * grid.nx + i; if (LC[k] !== 1 || water[k] || rand(k) > (MOBILE ? .5 : .85)) continue; const x = grid.x0 + (i + rand(k + .3) - .5) * grid.g, y = grid.y0 + (j + rand(k + .6) - .5) * grid.g, z = terr(x, y); if ((segHash.get(key(x, y)) || []).length || (wallHash.get(key(x, y)) || []).length) continue; t.push(x, y, z, 1.05 + rand(k + .9) * .55); }
  ['oak', 'aspen', 'pine'].forEach((n, i) => { const lm = new THREE.MeshStandardMaterial({ map: TT('leaf_' + n), vertexColors: true, alphaTest: .42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .75, envMapIntensity: .75, color: ['#c9d6a8', '#e6d9a0', '#b9cfa4'][i] });
    // 잎 뒷면도 바깥 법선으로 밝히고, 햇빛이 비쳐 보이는 느낌을 더한다
    lm.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;float faceDirection=1.;').replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*vec3(.16,.17,.06);\n#include <opaque_fragment>'); };
    const g = treeGeo(n, i * 100 + 7), im = shoot(g, lm, wm, grey(['#3d4f22', '#8a6d1e', '#2c3c1c'][i])), wood = new THREE.InstancedMesh(g[0], wm, NEARN), leaf = new THREE.InstancedMesh(g[1], lm, NEARN); for (const m of [wood, leaf]) { m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); } KIND.push({ h: g[2], im, wood, leaf, list: [] }); });
  const kindOf = i => t[i + 3] === .75 ? (rand(i) < .55 ? 1 : 0) : rand(i) < .5 ? 2 : rand(i) < .93 ? 0 : 1, M = [new Map(), new Map(), new Map()]; for (let i = 0; i < t.length; i += 4) { const k = kindOf(i), s = t[i + 3] === .75 ? .8 : t[i + 3] * .95, o = { x: t[i], y: t[i + 1], z: t[i + 2] - .1, s: s * (.85 + .3 * rand(i + 4)), a: rand(i + 1) * 6.28, c: .8 + .4 * rand(i + 2), k }; push(M[k], Math.floor(o.x / 400) + ',' + Math.floor(o.y / 400), o); push(treeHash, key(o.x, o.y), o); }
  M.forEach((m, k) => { const K = KIND[k], q = new THREE.PlaneGeometry(K.h, K.h); q.translate(0, K.h / 2, 0);
    const bm = new THREE.MeshLambertMaterial({ map: K.im, alphaTest: .3, alphaToCoverage: true, side: THREE.DoubleSide, color: ['#cfdcae', '#ecdfa6', '#bfd5aa'][k] });
    bm.onBeforeCompile = s => { s.uniforms.nr = uNear; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float nr;').replace('#include <project_vertex>', 'vec4 wc=instanceMatrix*vec4(0.,0.,0.,1.);float sc=length(instanceMatrix[1].xyz);vec2 dv=cameraPosition.xz-wc.xz;float dl=length(dv);dv/=max(dl,.01);vec3 W=wc.xyz+vec3(dv.y,0.,-dv.x)*transformed.x*sc+vec3(0.,transformed.y*sc,0.);if(dl<nr)W=vec3(0.,-9e3,0.);vec4 mvPosition=viewMatrix*vec4(W,1.);gl_Position=projectionMatrix*mvPosition;').replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal=normalize((viewMatrix*vec4(cameraPosition.x-instanceMatrix[3].x,40.+length(cameraPosition.xz-instanceMatrix[3].xz)*1.3,cameraPosition.z-instanceMatrix[3].z,0.)).xyz);').replace('#include <worldpos_vertex>', '#if defined(USE_SHADOWMAP)||NUM_SPOT_LIGHT_COORDS>0\nvec4 worldPosition=vec4(W,1.);\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 mc=texture2D(map,vMapUv);mc.a*=1.+clamp(log2(length(fwidth(vMapUv))*512.),0.,5.)*.28;diffuseColor*=mc;').replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*vec3(.26,.3,.3);\n#include <opaque_fragment>').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;float faceDirection=1.;'); };
    for (const l of m.values()) { const b = new THREE.InstancedMesh(q, bm, l.length), c = new THREE.Color(); l.forEach((o, i) => { b.setMatrixAt(i, T3(o.x, o.z, -o.y, o.s, o.s, o.s)); b.setColorAt(i, c.setScalar(o.c)); }); b.computeBoundingSphere(); b.boundingSphere.radius += 12; b.receiveShadow = false; scene.add(b); treeChunks.push(b); } });
}
const treeHash = new Map(); let treeAt = [1e9, 0];
function nearTrees(force) {
  const x = cam.position.x, y = -cam.position.z; if (!force && Math.hypot(x - treeAt[0], y - treeAt[1]) < 5) return; treeAt = [x, y]; const all = []; for (let i = -Math.ceil(NEAR / CELL); i <= Math.ceil(NEAR / CELL); i++) for (let j = -Math.ceil(NEAR / CELL); j <= Math.ceil(NEAR / CELL); j++) for (const o of treeHash.get(key(x + i * CELL, y + j * CELL)) || []) { const d = Math.hypot(o.x - x, o.y - y); if (d < NEAR + 5) all.push([d, o]); }
  all.sort((a, b) => a[0] - b[0]); const n = [0, 0, 0], c = new THREE.Color(); let lim = NEAR; for (const [d, o] of all) { const K = KIND[o.k]; if (n[o.k] >= NEARN) { lim = Math.min(lim, d); break; } const m = T3(o.x, o.z, -o.y, o.s, o.s, o.s, 0, o.a); K.wood.setMatrixAt(n[o.k], m); K.leaf.setMatrixAt(n[o.k], m); K.leaf.setColorAt(n[o.k]++, c.setScalar(o.c)); }
  uNear.value = lim; KIND.forEach((K, i) => { K.wood.count = K.leaf.count = n[i]; K.wood.instanceMatrix.needsUpdate = K.leaf.instanceMatrix.needsUpdate = true; if (K.leaf.instanceColor) K.leaf.instanceColor.needsUpdate = true; });
}
/* 가로등, 전봇대와 전선(위치는 추정) */
function buildPoles() {
  const lamp = [], pole = [], wire = [], clear = (x, y, z) => { if (inRoad(x, y, z, null)) return false; for (const s of wallHash.get(key(x, y)) || []) { const dx = s[2] - s[0], dy = s[3] - s[1], t = clamp(((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1); if (Math.hypot(x - s[0] - t * dx, y - s[1] - t * dy) < .5) return false; } return true; };
  for (const e of R) { if (e.link || e.L < 24 || isUnder(e) || crossing(e)) continue; const major = e.c >= 1 && e.c <= 4, alley = e.c === 5 || e.c === 6; if (!major && !alley || alley && inTown(e.p[0], e.p[1])) continue; let prev = null; const gap = major ? 32 : 30;
    for (let s = 12; s < e.L - 6; s += gap) for (const d of major && !e.one ? [1, -1] : [1]) { const p = at(e, s, d, e.w / 2 + (major ? .75 : .35)); if (!clear(p.x, p.y, p.z)) { prev = null; continue; } if (major) lamp.push(T3(p.x, p.z, -p.y, 1, 1, 1, 0, p.a)); else { pole.push(T3(p.x, p.z, -p.y, 1, 1, 1, 0, p.a)); if (prev) for (const [h, o] of [[7.9, .7], [7.9, 0], [7.9, -.7], [6.4, .12], [6.1, .12], [5.8, .12]]) { let q = null; for (let i = 0; i <= 6; i++) { const t = i / 6, w = V(lerp(prev.x, p.x, t) + Math.sin(p.a) * o, lerp(prev.y, p.y, t) - Math.cos(p.a) * o, lerp(prev.z, p.z, t) + h - 2.2 * t * (1 - t)); if (q) wire.push(...q.toArray(), ...w.toArray()); q = w; } } prev = { ...p }; } } }
  const steel = [.42, .44, .45], conc = [.5, .49, .46], dark = [.06, .06, .065], inst = (g, l) => { if (!l.length) return; const m = new THREE.InstancedMesh(g, std({ roughness: .6, metalness: .2 }), l.length); l.forEach((q, i) => m.setMatrixAt(i, q)); m.computeBoundingSphere(); m.castShadow = true; scene.add(m); };
  inst(merge([[new THREE.CylinderGeometry(.06, .11, 8.6, 8), steel, T3(0, 4.3, 0)], [new THREE.CylinderGeometry(.045, .05, 2.3, 6), steel, T3(0, 8.75, -1.05, 1, 1, 1, Math.PI / 2 - .12)], [new THREE.BoxGeometry(.28, .09, .75), [.5, .5, .5], T3(0, 8.9, -2.3)], [new THREE.CylinderGeometry(.17, .19, .4, 8), steel, T3(0, .2, 0)]]), lamp);
  inst(merge([[new THREE.CylinderGeometry(.12, .19, 8.6, 10), conc, T3(0, 4.3, 0)], [new THREE.BoxGeometry(.09, .09, 1.7), steel, T3(0, 7.8, 0)], [new THREE.CylinderGeometry(.24, .24, .8, 10), [.4, .42, .42], T3(.34, 6.9, 0)], [new THREE.BoxGeometry(.3, .5, .22), [.6, .6, .57], T3(-.24, 5.7, 0)], [new THREE.CylinderGeometry(.197, .2, 1.4, 10), [.75, .6, .08], T3(0, 1, 0)], [new THREE.BoxGeometry(.06, .2, .06), dark, T3(0, 7.95, .7)], [new THREE.BoxGeometry(.06, .2, .06), dark, T3(0, 7.95, -.7)]]), pole);
  if (wire.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#15171a', transparent: true, opacity: .75 }))); }
}

/* ---------- 신호등 ---------- */
const OFF = [new THREE.Color('#2a0c0c'), new THREE.Color('#2a220a'), new THREE.Color('#0b2418'), new THREE.Color('#0b2418')], ON = ['#ff2a1f', '#ffb400', '#12e68a', '#12e68a'].map(h => new THREE.Color(h));
const SEQ = [['G', 14], ['Y', 3], ['L', 7], ['Y', 3]];          // 직진, 황색, 좌회전, 황색(주기는 추정)
let sigA = [], sigMesh, showEst = true, sigTime = 0;
function phase(s, ax) {
  if (s.ped) { const t = (sigTime + s.off) % 36; return t < 22 ? 'G' : t < 25 ? 'Y' : 'R'; }
  const half = 27, t = (sigTime + s.off) % 54, a = t < half ? 0 : 1; if (a !== ax) return 'R'; let u = t % half; for (const [c, d] of SEQ) { if (u < d) return c; u -= d; } return 'R';
}
function buildSignals() {
  W.signals.forEach((s, i) => { s.off = rand(i) * 54; s.id = i; for (const p of s.ap) { const e = R[p[0]], a = { s, e, d: p[1], sb: p[2], x: p[3], y: p[4], dx: p[5], dy: p[6], ax: p[7], px: p[8], py: p[9], arm: clamp(e.w / 2 + p[11], 2.5, 7), now: '' }; e.sig[a.d] = a; sigA.push(a); } });
  const n = sigA.length, steel = col('#8d9499'), blk = col('#15181a'), mat = std({ roughness: .5, metalness: .3 }), P = merge([[new THREE.CylinderGeometry(.11, .15, 6.4, 8), steel, T3(0, 3.2, 0)], [new THREE.CylinderGeometry(.3, .34, .5, 8), steel, T3(0, .25, 0)]]), A = merge([[new THREE.BoxGeometry(1, .13, .13), steel, T3(.5, 0, 0)]]), B = merge([[new THREE.BoxGeometry(1.95, .62, .3), blk, T3(0, 0, 0)], [new THREE.BoxGeometry(2.1, .06, .55), blk, T3(0, .32, .12)]]);
  const arrow = new THREE.Shape(); [[-.17, 0], [0, .17], [0, .06], [.17, .06], [.17, -.06], [0, -.06], [0, -.17]].forEach((q, i) => arrow[i ? 'lineTo' : 'moveTo'](...q));
  const I = (g, m, k = n) => { const o = new THREE.InstancedMesh(g, m, k); o.frustumCulled = false; scene.add(o); return o; }, basic = () => new THREE.MeshBasicMaterial({ toneMapped: false, fog: false });
  sigMesh = { pole: I(P, mat), arm: I(A, mat), box: I(B, mat), lamp: I(new THREE.CircleGeometry(.19, 16), basic(), n * 3), arrow: I(new THREE.ShapeGeometry(arrow), basic()), tag: I(new THREE.PlaneGeometry(.9, .45), new THREE.MeshLambertMaterial({ map: tex(128, 64, g => { g.fillStyle = '#ffd400'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#111'; g.font = '900 40px "Gothic A1",sans-serif'; g.textAlign = 'center'; g.fillText('추정', 64, 47); }) })) };
  sigMesh.pole.castShadow = sigMesh.arm.castShadow = sigMesh.box.castShadow = true; placeSignals();
}
function placeSignals() {
  const m = new THREE.Matrix4(), l = new THREE.Matrix4(), z0 = new THREE.Matrix4().makeScale(0, 0, 0), M = sigMesh;
  sigA.forEach((a, i) => {
    const on = a.s.ok || showEst, z = roadAt(a.px, a.py, a.e.p[2], 6) ? hit.z : terr(a.px, a.py), yaw = Math.atan2(a.dy, a.dx) - Math.PI / 2; a.z = z;       // 로컬 +z가 다가오는 차를 본다
    m.makeRotationY(yaw).setPosition(a.px, z, -a.py); const put = (q, k, t) => q.setMatrixAt(k, on ? l.multiplyMatrices(m, t) : z0);
    put(M.pole, i, T3(0, 0, 0)); put(M.arm, i, T3(0, 6.1, 0, -a.arm, 1, 1)); put(M.box, i, T3(-a.arm + .4, 5.75, .1)); for (const [k, x] of [[0, -.7], [1, -.23], [2, .7]]) put(M.lamp, i * 3 + k, T3(-a.arm + .4 + x, 5.75, .27)); put(M.arrow, i, T3(-a.arm + .63, 5.75, .27));
    M.tag.setMatrixAt(i, on && !a.s.ok ? l.multiplyMatrices(m, T3(0, 2.6, .18)) : z0); a.now = '';
  });
  for (const k in M) M[k].instanceMatrix.needsUpdate = true;
}
function tickSignals(dt) {
  sigTime += dt; let ch = false;
  sigA.forEach((a, i) => { const p = phase(a.s, a.ax); if (p === a.now) return; a.now = p; ch = true; const M = sigMesh; M.lamp.setColorAt(i * 3, p === 'R' || p === 'L' ? ON[0] : OFF[0]); M.lamp.setColorAt(i * 3 + 1, p === 'Y' ? ON[1] : OFF[1]); M.lamp.setColorAt(i * 3 + 2, p === 'G' ? ON[3] : OFF[3]); M.arrow.setColorAt(i, p === 'L' ? ON[2] : OFF[2]); });
  if (ch) sigMesh.lamp.instanceColor.needsUpdate = sigMesh.arrow.instanceColor.needsUpdate = true;
}
const active = a => a && (a.s.ok || showEst);

/* 간판, 정류장 */
const labels = [];
function buildLabels() {
  const mk = (txt, bg, x, y, z) => labels.push({ txt, bg, x, y, z, s: null });
  for (const [n, x, y, z] of W.places) labels.push({ txt: n, bg: '#23364a', x, y, z, s: null, wall: true });
  for (const b of BLD) if (b[5] && isNaN(b[5]) && b[2] < 40) { let x = 0, y = 0; for (let i = 0; i < b[6].length; i += 2) { x += b[6][i]; y += b[6][i + 1]; } const n = b[6].length / 2; (/^\d+동?$/.test(b[5]) || mk(b[5], '#23364a', x / n, y / n, b[4] + b[2] + 2)); }
  for (const d of W.dest) mk(d[0], '#00643c', d[2], d[3], terr(d[2], d[3]) + 14);
  for (const [x, y, , z, n] of W.busstops) if (n) mk('버스 ' + n, '#1f64b4', x, y, z + 4.3);
  stops({ list: W.busstops, merge, col, tex, std, scene, big: ([x, y, , z]) => roadAt(x, y, z, 6) && hit.e.c === 3 });
}
const SIGNS = [['#f4f3ee', '#1d2a44'], ['#1f3f6e', '#fff'], ['#b3261e', '#fff'], ['#f4f3ee', '#a3201a'], ['#22252a', '#f0dcae'], ['#17614a', '#fff']];
function wallSign(l) {               // 실제 상호를 벽에 붙인 간판으로 그린다(모양은 임의)
  let b = null, bd = 6; for (const s of wallHash.get(key(l.x, l.y)) || []) { const dx = s[2] - s[0], dy = s[3] - s[1], L = Math.hypot(dx, dy), t = clamp(((l.x - s[0]) * dx + (l.y - s[1]) * dy) / (L * L + 1e-9), 0, 1), d = Math.hypot(l.x - s[0] - t * dx, l.y - s[1] - t * dy) - Math.min(L, 6) * .05; if (d < bd && L > 2) { bd = d; b = [s, dx / L, dy / L, t, L]; } }
  const [bg, fg] = SIGNS[Math.floor(rand(l.x) * SIGNS.length)], c = document.createElement('canvas'), g = c.getContext('2d'), f = '700 76px "Gothic A1","Malgun Gothic",sans-serif'; g.font = f; const w = c.width = Math.ceil(g.measureText(l.txt).width) + 70; c.height = 128; g.font = f; g.fillStyle = bg; g.fillRect(0, 0, w, 128); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 6; g.strokeRect(0, 0, w, 128); g.fillStyle = fg; g.fillText(l.txt, 35, 91);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANI; const face = new THREE.MeshStandardMaterial({ map: t, roughness: .45, emissive: '#fff', emissiveMap: t, emissiveIntensity: .12 }), side = new THREE.MeshStandardMaterial({ color: '#777', roughness: .6 }); let h = 1, W0 = w / 128; if (b && W0 > b[4] * .94) { h = b[4] * .94 / W0; W0 *= h; }
  const m = new THREE.Mesh(new THREE.BoxGeometry(W0, h, .22), [side, side, side, side, face, side]); if (b) { const [s, dx, dy, tt, L] = b, u = clamp(tt * L, W0 / 2, Math.max(W0 / 2, L - W0 / 2)); m.position.copy(V(s[0] + dx * u + dy * .15, s[1] + dy * u - dx * .15, Math.min(l.z, s[5] - .7))); m.rotation.y = Math.atan2(dy, dx); } else m.position.copy(V(l.x, l.y, l.z)); scene.add(m); return m;
}
function labelSprite(l) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), f = '700 34px "Gothic A1","Malgun Gothic",sans-serif'; g.font = f; const w = c.width = Math.ceil(g.measureText(l.txt).width) + 32; c.height = 56; g.font = f; g.fillStyle = l.bg; g.beginPath(); g.roundRect(0, 0, w, 56, 10); g.fill(); g.fillStyle = '#fff'; g.fillText(l.txt, 16, 40);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false })); s.scale.set(w / 56 * 1.5, 1.5, 1); s.position.copy(V(l.x, l.y, l.z)); scene.add(s); return s;
}
function tickLabels() { for (const l of labels) { const d = Math.hypot(l.x - car.x, l.y - car.y), v = d < (l.bg === '#00643c' ? 420 : l.wall ? 160 : 90); if (v && !l.s) l.s = l.wall ? wallSign(l) : labelSprite(l); if (l.s) { l.s.visible = v; if (v && !l.wall) { const k = .8 + d / 90; l.s.scale.set(l.s.material.map.image.width / 56 * k, k, 1); } } } for (const m of treeChunks) { const c = m.boundingSphere.center; m.visible = Math.hypot(c.x - car.x, -c.z - car.y) < (MOBILE ? 1700 : 2600); } }

/* ---------- 차 ---------- */
// 다른 차: 단면을 이어 만든 승용차와 SUV. 0=도장, 1=유리, 2=나머지
function trafficGeo(suv) {
  const out = [new Geo(), new Geo(), new Geo()], lp = (T, x) => { for (let i = 1; i < T.length; i++) if (x >= T[i][0]) { const [a, b] = [T[i - 1], T[i]], t = clamp((x - b[0]) / (a[0] - b[0]), 0, 1), s = t * t * (3 - 2 * t); return lerp(b[1], a[1], s); } return T[T.length - 1][1]; };
  const top = suv ? [[2.3, .74], [2.05, .98], [1.1, 1.1], [.6, 1.12], [-2, 1.13], [-2.3, 1.06]] : [[2.38, .62], [2.1, .8], [1.1, .95], [.6, .97], [-1.6, 1.02], [-2.2, 1.0], [-2.38, .88]], wid = suv ? [[2.3, .72], [2, .87], [1, .94], [-1.7, .94], [-2.3, .84]] : [[2.38, .66], [2.05, .84], [1.1, .92], [-1.5, .92], [-2.1, .86], [-2.38, .74]], bot = [[2.4, .36], [1.9, .24], [-1.9, .24], [-2.4, .4]], F = top[0][0], B = top[top.length - 1][0];
  const skin = (sts, ring, classify, m) => { const P = sts.map(ring), nr = P[0].length, N = P.map(() => Array.from({ length: nr }, () => [0, 0, 0])); for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < nr - 1; j++) { const a = P[i][j], b = P[i + 1][j], c = P[i][j + 1], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const [p, q] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]) for (let k = 0; k < 3; k++) N[p][q][k] += n[k]; }
    for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < nr - 1; j++) { const Q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], c = [0, 1, 2].map(k => Q.reduce((s, [p, q]) => s + P[p][q][k], 0) / 4), [g, color] = classify(...c), G = out[g], I = Q.map(([p, q]) => { const n = N[p][q], l = Math.hypot(...n) || 1, v = P[p][q]; return G.v(v[0], v[1], v[2], ...color, 0, 0, n[0] / l, n[1] / l, n[2] / l); }); G.i.push(I[0], I[1], I[2], I[0], I[2], I[3]); } };
  const W1 = [1, 1, 1], gl = [.02, .026, .032], bk = [.015, .015, .016], S = []; for (let i = 0; i <= 44; i++) { const t = i / 44; S.push(lerp(F, B, t - Math.sin(t * TAU) * .085)); }
  const body = x => { const w = lp(wid, x), z1 = lp(top, x), z0 = lp(bot, x), e = Math.min(1, Math.sqrt(Math.max(0, Math.min(F - x, x - B)) * 6 + .02)), o = []; for (let j = 0; j <= 26; j++) { const a = Math.PI * (j / 26), c = Math.cos(a), s = Math.sin(a), zz = Math.pow(s, .42); o.push([x + (x > 0 ? -1 : 1) * (1 - e) * .0, Math.sign(c) * Math.pow(Math.abs(c), .36) * w * lerp(.82, 1, e) * (1 - .1 * Math.pow(Math.abs(zz * 2 - 1), 3)), lerp(z0, z1, zz)]); } return o; };
  const lampZ = suv ? [.76, .92] : [.64, .79], tail = suv ? [.8, 1.0] : [.74, .92];
  const cls = (x, y, z) => { if (z < .36) return [2, bk]; if (x > F - .32 && Math.abs(y) > .42 && z > lampZ[0] && z < lampZ[1]) return [2, [.75, .78, .8]]; if (x > F - .14 && Math.abs(y) < .42 && z > .42 && z < .68) return [2, bk]; if (x < B + .2 && z > tail[0] && z < tail[1] && Math.abs(y) > .3) return [2, [.5, .01, .012]]; if (x < B + .14 && z < .5) return [2, bk]; return [0, W1]; };
  skin(S, body, cls); for (const x of [F, B]) { const o = body(x), G = out[0], n = x > 0 ? 1 : -1, c = W1, I = o.map(v => G.v(...v, ...c, 0, 0, n, 0, 0)), m = G.v(x, 0, .62, ...c, 0, 0, n, 0, 0); for (let i = 0; i < I.length - 1; i++) n > 0 ? G.i.push(m, I[i], I[i + 1]) : G.i.push(m, I[i + 1], I[i]); }
  const gz = suv ? 1.09 : .95, zt = suv ? [[1.12, 1.1], [.35, 1.62], [-.4, 1.7], [-1.75, 1.66], [-2.12, 1.3], [-2.2, 1.1]] : [[1.2, .95], [.2, 1.38], [-.35, 1.46], [-1, 1.42], [-1.95, 1.0]], GF = zt[0][0], GB = zt[zt.length - 1][0], gs = []; for (let i = 0; i <= 26; i++) gs.push(lerp(GF, GB, i / 26));
  const lin = (T, x) => { for (let i = 1; i < T.length; i++) if (x >= T[i][0]) { const t = (x - T[i][0]) / (T[i - 1][0] - T[i][0]); return lerp(T[i][1], T[i - 1][1], t); } return T[T.length - 1][1]; }, zr = x => (lin(zt, x - .08) + lin(zt, x) + lin(zt, x + .08)) / 3;
  skin(gs, x => { const h = Math.max(.01, zr(x) - gz), o = []; for (let j = 0; j <= 22; j++) { const a = Math.PI * j / 22, c = Math.cos(a), s = Math.pow(Math.sin(a), .5), z = gz + h * s; o.push([x, Math.sign(c) * Math.pow(Math.abs(c), .4) * lerp(.86, .62, (z - gz) / .55) * lerp(.92, 1, clamp(h * 3, 0, 1)), z]); } return o; }, (x, y, z) => { const h = zr(x) - gz, f = (z - gz) / Math.max(.05, h), sidey = Math.abs(y) > .52; if (f > .9 && x < (suv ? .3 : .12) && x > (suv ? -1.85 : -1.05)) return [0, W1]; if (sidey && (x < (suv ? -1.7 : -1.28) || x > (suv ? .82 : .85) || (x < -.36 && x > -.46))) return [0, W1]; if (f > .8 && sidey) return [0, W1]; return [1, gl]; });
  const parts = merge([1.42, -1.38].flatMap(x => [.8, -.8].flatMap(y => [[new THREE.CylinderGeometry(.41, .41, .28, 22), bk, T3(x, .37, y * 1.02, 1, 1, 1, Math.PI / 2)], [new THREE.CylinderGeometry(.335, .335, .31, 22), [.02, .02, .021], T3(x, .335, y * 1.02, 1, 1, 1, Math.PI / 2)], [new THREE.CylinderGeometry(.215, .23, .32, 12), [.42, .43, .45], T3(x, .335, y * 1.02, 1, 1, 1, Math.PI / 2)], [new THREE.CylinderGeometry(.07, .07, .33, 8), [.12, .12, .12], T3(x, .335, y * 1.02, 1, 1, 1, Math.PI / 2)]])).concat([[new THREE.BoxGeometry(.03, .13, .5), [.85, .85, .83], T3(B - .02, .6, 0)], [new THREE.BoxGeometry(.03, .12, .5), [.85, .85, .83], T3(F + .01, .46, 0)], [new THREE.BoxGeometry(.05, .2, 1.05), bk, T3(F - .005, suv ? .62 : .52, 0)], [new THREE.BoxGeometry(.05, .1, 1.1), bk, T3(B + .01, .38, 0)], [new THREE.BoxGeometry(.2, .15, .22), bk, T3(.72, gz + .1, .93)], [new THREE.BoxGeometry(.2, .15, .22), bk, T3(.72, gz + .1, -.93)]]));
  const geo = G => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(G.n, 3)); b.setAttribute('color', new THREE.Float32BufferAttribute(G.c, 3)); b.setIndex(G.i); return b; }, G = out[2], k = G.p.length / 3, pa = parts.attributes; G.p.push(...pa.position.array); G.n.push(...pa.normal.array); G.c.push(...pa.color.array); for (let i = 0; i < pa.position.count; i++) G.i.push(k + i); return out.map(geo);
}
let wheels = [], tailMat, spin = 0;
function playerCar() {
  const g = new THREE.Group(), paint = new THREE.MeshPhysicalMaterial({ color: '#060607', metalness: .3, roughness: .3, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.15, side: THREE.DoubleSide }), M = { paint, glass: std({ roughness: .04, metalness: .6, envMapIntensity: 1.3, side: THREE.DoubleSide }), trim: std({ roughness: .42, metalness: .35, side: THREE.DoubleSide }), lamp: std({ roughness: .25, emissive: '#ffffff', emissiveIntensity: .35, side: THREE.DoubleSide }) }; M.wheel = M.trim; tailMat = M.lamp;
  M.lamp.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=vColor;'); };
  for (const [k, d] of CARD) { const P = new Int16Array(bytes(d.p).buffer), N = new Int8Array(bytes(d.n).buffer), C = bytes(d.c), b = new THREE.BufferGeometry(), I = d.w ? new Uint32Array(bytes(d.i).buffer) : new Uint16Array(bytes(d.i).buffer); b.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P, v => v / 8000), 3)); b.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(N, v => v / 127), 3)); b.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(C, v => (v / 255) ** 2), 3)); b.setIndex(new THREE.BufferAttribute(I, 1)); const m = new THREE.Mesh(b, M[k]); m.castShadow = true; m.receiveShadow = k !== 'glass'; if (d.at) { m.position.set(...d.at); m.rotation.order = 'YXZ'; m.userData.f = d.at[0] > 0; wheels.push(m); } g.add(m); }
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -20, map: tex(128, 64, (c, w, h) => { const d = c.createImageData(w, h); for (let i = 0; i < w * h; i++) { const x = Math.abs((i % w + .5) / w * 2 - 1), y = Math.abs((Math.floor(i / w) + .5) / h * 2 - 1); d.data[i * 4 + 3] = 215 * (1 - smooth(.62, 1, x)) * (1 - smooth(.45, 1, y)); } c.putImageData(d, 0, 0); }) })); sh.rotation.x = -Math.PI / 2; sh.position.set(-.06, .05, 0); g.add(sh); return g;
}
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const car = { x: 0, y: 0, z: 0, a: 0, v: 0, st: 0, vz: 0, pitch: 0, roll: 0, e: null, on: true }, keys = { up: 0, down: 0, left: 0, right: 0, brake: 0 };
let carMesh, aiMesh, ai = [];
function placeOn(e, s, dir) { const p = at(e, s, dir, e.one ? 0 : laneMid(e)); Object.assign(car, { x: p.x, y: p.y, z: p.z, a: p.a, v: 0, st: 0, vz: 0, e }); safe = [e, s, dir]; }
let safe = null, bump = 0, fresh = false, trap = 0;
function ground(x, y, z) { const e = roadAt(x, y, z); car.on = !!e; if (e) { car.e = e; return hit.z + .06; } const d = deckAt(x, y, z); if (d !== null) { car.on = true; return d; } return terr(x, y); }
// 방향을 누르지 않으면 차로를 따라간다. 안내선이 있으면 안내선으로, 없으면 가장 곧은 길로 이어 간다. 급한 모퉁이 앞에서는 속도를 줄인다
let lane = null;
const along = (e, x, y) => { let b = 1e18, r = 0; const p = e.p; for (let i = 0; i < e.n - 1; i++) { const k = i * 3, dx = p[k + 3] - p[k], dy = p[k + 4] - p[k + 1], t = clamp(((x - p[k]) * dx + (y - p[k + 1]) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1), q = (x - p[k] - t * dx) ** 2 + (y - p[k + 1] - t * dy) ** 2; if (q < b) { b = q; r = lerp(e.s[i], e.s[i + 1], t); } } along.d = Math.sqrt(b); return r; };
function nextLane({ e, d }) {
  if (route) for (let i = 0; i < route.length - 1; i++) if (route[i][0] === e && (route[i][2] >= route[i][1] ? 1 : -1) === d) { const [q, a, b] = route[i + 1]; if (q !== e) return { e: q, d: b > a || !a ? 1 : -1, on: true }; }
  const h = at(e, d > 0 ? e.L : 0, d).a; let best = 1.9, r = null;
  for (const { e: q, d: k } of nodes.get(d > 0 ? e.b : e.a)) { if (q === e || k < 0 && q.one) continue; const c = Math.abs(wrap(at(q, k > 0 ? Math.min(6, q.L) : Math.max(0, q.L - 6), k).a - h)) + (q.name === e.name ? 0 : .15) + Math.max(0, q.c - e.c) * .12; if (c < best) { best = c; r = { e: q, d: k }; } }
  return r;
}
const laneAt = (l, m, lat) => { let { e, d } = l, s = l.s + d * m, n = l; for (let i = 0; i < 12; i++) { const over = d > 0 ? s - e.L : -s; if (over <= 0) break; const q = nextLane(n); if (!q) { s = clamp(s, 0, e.L); break; } n = q; e = q.e; d = q.d; s = d > 0 ? over : e.L - over; } const hi = Math.max(.3, e.w / 2 - 1.5), on = route && route.some(r => r[0] === e); return at(e, s, d, on ? (e.one ? 0 : laneMid(e)) : clamp(lat, e.one ? -hi : Math.min(hi, 1.4), hi)); };
function follow(c, dt) {
  for (let i = 0; lane && i < 6; i++) { lane.s = along(lane.e, c.x, c.y); if (lane.d > 0 ? lane.s < lane.e.L - .2 : lane.s > .2) break; const q = nextLane(lane); if (!q) { lane = null; break; } lane = q; lane.s = q.d > 0 ? 0 : q.e.L; }
  if (lane) { along(lane.e, c.x, c.y); if (along.d > lane.e.w / 2 + 4) lane = null; }
  if (!lane) { if (!roadAt(c.x, c.y, c.z, 1)) return null; const t = Math.cos(at(hit.e, hit.s).a - c.a); if (Math.abs(t) < .6 || t < 0 && hit.e.one) return null; lane = { e: hit.e, d: t > 0 ? 1 : -1, s: hit.s }; }
  const o = at(lane.e, lane.s, lane.d), lat = (c.x - o.x) * Math.sin(o.a) - (c.y - o.y) * Math.cos(o.a), la = 4.5 + c.v * .5;
  const far = laneAt(lane, 6 + c.v * 1.5, lat).a, end = laneAt(lane, 12 + c.v * 1.5, lat).a, bend = Math.max(Math.abs(wrap(far - c.a)), Math.abs(wrap(end - c.a))), cap = bend > 1.1 ? 6.5 : bend > .6 ? 10 : 99; if (c.v > cap) c.v -= Math.min(c.v - cap, 13 * dt);
  const q = laneAt(lane, la, lat), g = wrap(Math.atan2(q.y - c.y, q.x - c.x) - c.a), D = Math.max(3, Math.hypot(q.x - c.x, q.y - c.y)); if (Math.abs(g) > 1.7) { lane = null; return null; }
  return clamp(Math.atan(2.7 * 2 * Math.sin(g) / D), -.55, .55);
}
function tickCar(dt) {
  const k = keys, c = car, off = !c.on, max = off ? 11 : 45;
  if (k.up) c.v += (c.v < -.5 ? 11 : 6.4 * (1 - Math.max(0, c.v) / max)) * dt; else if (!k.down) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), (1.1 + c.v * c.v * .0016) * dt);
  if (k.down) c.v = c.v > .3 ? c.v - 11 * dt : Math.max(-7, c.v - 4 * dt); if (k.brake) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 15 * dt); if (off && c.v > max) c.v -= 9 * dt;
  const help = !k.left && !k.right && c.v > 1 ? follow(c, dt) : (lane = null), want = help !== null ? help : (k.left - k.right) * lerp(.58, .085, clamp(Math.abs(c.v) / 30, 0, 1)); c.st += clamp(want - c.st, -2.2 * dt, 2.2 * dt);
  c.a = wrap(c.a + c.v * Math.tan(c.st) / 2.7 * dt);
  let nx = c.x + Math.cos(c.a) * c.v * dt, ny = c.y + Math.sin(c.a) * c.v * dt; const was = c.on;
  for (const f of [1.25, -1.25]) {       // 건물 충돌
    const px = nx + Math.cos(c.a) * f, py = ny + Math.sin(c.a) * f;
    for (const s of wallHash.get(key(px, py)) || []) { if (c.z > s[5] || c.z + 1 < s[4]) continue; const dx = s[2] - s[0], dy = s[3] - s[1], t = clamp(((px - s[0]) * dx + (py - s[1]) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1), ox = px - s[0] - t * dx, oy = py - s[1] - t * dy, d = Math.hypot(ox, oy); if (d < 1.05 && d > 1e-4) { const p = 1.05 - d; nx += ox / d * p; ny += oy / d * p; crash(); c.v *= Math.abs(c.v) > 3 ? -.18 : .9; } }
  }
  let g = ground(nx, ny, c.z); const lim = 14; nx = clamp(nx, grid.x0 + lim, grid.x0 + (grid.nx - 1) * grid.g - lim); ny = clamp(ny, grid.y0 + lim, grid.y0 + (grid.ny - 1) * grid.g - lim);
  if (g - c.z > 1.1 || (was && !c.on && c.z - g > .9)) {
    crash(); g = ground(c.x, c.y, c.z);
    if (c.on && hit.e) { const e = hit.e, p = at(e, hit.s), d = Math.hypot(p.x - c.x, p.y - c.y) || 1, turn = wrap(p.a - c.a), t = Math.abs(turn) > Math.PI / 2 ? wrap(turn + Math.PI) : turn; c.x += (p.x - c.x) / d * .12; c.y += (p.y - c.y) / d * .12; c.a = wrap(c.a + clamp(t, -1, 1) * 3 * dt); c.v *= 1 - 2.5 * dt; }   // 난간을 따라 미끄러진다
    else c.v *= -.2;
  } else { c.x = nx; c.y = ny; }   // 옹벽, 난간
  if (g < c.z - .25) { c.vz -= 9.8 * dt; c.z = Math.max(g, c.z + c.vz * dt); } else { c.z += (g - c.z) * Math.min(1, 18 * dt); c.vz = 0; }
  const zf = c.on ? (roadAt(c.x + Math.cos(c.a) * 1.4, c.y + Math.sin(c.a) * 1.4, c.z) ? hit.z : c.z - .06) - (roadAt(c.x - Math.cos(c.a) * 1.4, c.y - Math.sin(c.a) * 1.4, c.z) ? hit.z : c.z - .06) : terr(c.x + Math.cos(c.a) * 1.4, c.y + Math.sin(c.a) * 1.4) - terr(c.x - Math.cos(c.a) * 1.4, c.y - Math.sin(c.a) * 1.4);
  c.pitch += (Math.atan(clamp(zf / 2.8, -.4, .4)) - c.pitch) * Math.min(1, 7 * dt); c.roll += (c.v * c.v * Math.tan(c.st) / 2.7 * .006 - c.roll) * Math.min(1, 6 * dt); bump = Math.max(0, bump - dt);
  trap = !c.on && (k.up || k.down) && Math.abs(c.v) < 1.2 ? trap + dt : 0; if (trap > 2) { trap = 0; toast('길을 벗어나 도로로 돌아왔습니다'); reset(); }
  if (!c.on && isWater(c.x, c.y) && terr(c.x, c.y) > c.z - 1) { toast('물에 빠져 도로로 돌아왔습니다', 'bad'); reset(); }
  if (c.on) { roadAt(c.x, c.y, c.z); if (hit.e && hit.e.c < 9) { const p = at(hit.e, hit.s); safe = [hit.e, hit.s, Math.cos(p.a - c.a) >= 0 || hit.e.one ? 1 : -1]; } }
  checkSignal();
}
let lastCrash = 0; function crash() { if (Math.abs(car.v) > 4 && T - lastCrash > 2) { lastCrash = T; toast('쾅! 부딪혔습니다', 'bad'); } bump = .3; }
function reset() { if (safe) placeOn(...safe); camSnap = true; }

/* 신호 준수 확인. 우회전은 적색에 일시정지 후 가능(정차 확인) */
let near = null, pend = null, slow = 0; const score = { red: 0, ok: 0 };
function checkSignal() {
  const c = car; if (Math.abs(c.v) < .8) slow = T; let best = null, bd = 70; const cx = Math.cos(c.a), cy = Math.sin(c.a);
  for (const a of sigA) { if (!active(a) || a.dx * cx + a.dy * cy < .75) continue; const f = (a.x - c.x) * a.dx + (a.y - c.y) * a.dy, l = (c.x - a.x) * a.dy - (c.y - a.y) * a.dx; if (Math.abs(l) > a.e.w / 2 + 1 || Math.abs(a.z - c.z) > 6) continue; const g = f - 2.2; if (g > 0 && g < bd) { bd = g; best = a; } if (g <= 0 && a.g > 0 && a.g < 4 && c.v > 0) { if (a.now === 'R') pend = { a, h: c.a, t: T, stop: T - slow < 4 }; else if (a.now !== 'Y') score.ok++; } a.g = g; a.gt = T; }
  for (const a of sigA) if (a.gt !== T) a.g = 0;
  near = best;
  if (pend && (T - pend.t > 4 || Math.hypot(c.x - pend.a.x, c.y - pend.a.y) > pend.a.s.r + 14)) { const right = wrap(c.a - pend.h) < -.7; if (!right) { score.red++; toast('신호 위반! 적색 신호에 통과했습니다', 'bad'); } else if (!pend.stop) { score.red++; toast('우회전 전에 일시정지해야 합니다', 'bad'); } pend = null; }
}

/* 다른 차 */
const NAI = 26, PAINT = ['#c9cac6', '#0c0d0f', '#5d6266', '#a4a8ab', '#132a4a', '#5a1010', '#24272a', '#bdbdb8'].map(h => new THREE.Color(h));
const isBus = i => i % 9 === 4, half = c => c.bus ? 5.6 : 2.4;      // 아홉 대 가운데 한 대꼴로 시내버스
const BUSBLUE = new THREE.Color('#1673c8');
const outs = (e, d) => nodes.get(d > 0 ? e.b : e.a).filter(q => !(q.e === e) && !(q.d < 0 && q.e.one) && q.e.c <= 6);
function spawn(c, r0 = 130) { for (let k = 0; k < 40; k++) { const e = R[Math.floor(Math.random() * R.length)]; if (e.c < 1 || e.c > (c.bus ? 4 : 5) || e.L < (c.bus ? 30 : 12) || c.bus && e.link) continue; const s = Math.random() * e.L, d = e.one || Math.random() < .5 ? 1 : -1, p = at(e, s, d), q = Math.hypot(p.x - car.x, p.y - car.y); if (q < r0 || q > 520 || ai.some(o => o !== c && o.e === e && Math.abs(o.s - s) < 8 + half(c) + half(o) - 4.8 + 4)) continue; const n = Math.max(1, Math.floor(e.w / (e.one ? 1 : 2) / 3.05)); Object.assign(c, { e, s, d, v: 6, lane: Math.random(), x: p.x, y: p.y, z: p.z, a: p.a, n, next: null, stuck: 0, on: true }); return; } c.on = false; }
const latOf = c => { const e = c.e, half = e.one ? e.w : e.w / 2 - parkEdge(e), n = Math.max(1, Math.floor(half / 3.05)), i = Math.min(n - 1, Math.floor(c.lane * n)); return (e.one ? -e.w / 2 : 0) + half * (i + .5) / n; };
const tmp = { x: 0, y: 0, z: 0, a: 0 };
function tickAI(dt) {
  for (const c of ai) {
    if (!c.on || Math.hypot(c.x - car.x, c.y - car.y) > 620 || c.stuck > 25) { spawn(c); if (!c.on) continue; }
    if (!c.next) { const o = outs(c.e, c.d); if (o.length) { const a0 = at(c.e, c.d > 0 ? c.e.L : 0, c.d, 0, tmp).a; let b = null, bs = -9; for (const q of o) { const a = at(q.e, q.d > 0 ? 0 : q.e.L, q.d, 0, tmp).a, t = Math.cos(a - a0) * 1.6 + Math.random() * 1.6 - q.e.c * (c.bus ? 1 : .15); if (Math.cos(a - a0) > -.6 && t > bs) { bs = t; b = q; } } c.next = b || 'end'; } else c.next = 'end'; }
    const left = c.d > 0 ? c.e.L - c.s : c.s; let gap = 60, want = clamp(c.e.lim / 3.6 * .88, 4, 20); const cx = Math.cos(c.a), cy = Math.sin(c.a);
    if (c.next !== 'end' && left < 22) { const a = at(c.next.e, c.next.d > 0 ? 0 : c.next.e.L, c.next.d, 0, tmp).a; want = Math.min(want, lerp(4.5, want, clamp((Math.cos(a - c.a) - .3) / .6, 0, 1))); }
    const g = c.e.sig[c.d]; if (active(g)) { const q = left - g.sb - .2 - half(c); if (q > -.5 && (g.now === 'R' || (g.now === 'L') || (g.now === 'Y' && q > c.v * 1.2))) gap = Math.min(gap, q); }
    for (const o of [car, ...ai]) { if (o === c || o.on === false && o !== car) continue; const dx = o.x - c.x, dy = o.y - c.y, f = dx * cx + dy * cy; if (f < 1 || f > 30 || Math.abs(o.z - c.z) > 3) continue; if (Math.abs(dx * cy - dy * cx) < 1.7) gap = Math.min(gap, f - .8 - half(c) - half(o)); }
    want = Math.min(want, Math.sqrt(Math.max(0, gap - .4) * 2 * 3)); c.v += clamp(want - c.v, -8 * dt, 2.6 * dt); if (c.v < .05) c.v = 0; c.stuck = c.v < .3 ? c.stuck + dt : 0; c.s += c.d * c.v * dt;
    if (c.d > 0 ? c.s > c.e.L : c.s < 0) { if (c.next === 'end') { spawn(c, 180); continue; } const over = c.d > 0 ? c.s - c.e.L : -c.s; c.e = c.next.e; c.d = c.next.d; c.s = c.d > 0 ? over : c.e.L - over; c.next = null; }
    const p = at(c.e, c.s, c.d, latOf(c)), m = Math.min(1, (3 + c.v * .5) * dt), ox = c.x, oy = c.y; const far = Math.hypot(p.x - c.x, p.y - c.y) > 14; c.x = far ? p.x : lerp(c.x + Math.cos(p.a) * c.v * dt, p.x, m); c.y = far ? p.y : lerp(c.y + Math.sin(p.a) * c.v * dt, p.y, m); c.z += (p.z + .06 - c.z) * Math.min(1, 10 * dt); const mv = Math.hypot(c.x - ox, c.y - oy) > .02 ? Math.atan2(c.y - oy, c.x - ox) : c.a; c.a = wrap(c.a + clamp(wrap(mv - c.a), -2.6 * dt, 2.6 * dt));
    const dx = car.x - c.x, dy = car.y - c.y; if (Math.abs(car.z - c.z) < 2) for (const f of [1.1, -1.1]) for (const h of c.bus ? [4.4, 2.2, 0, -2.2, -4.4] : [1.1, -1.1]) { const qx = dx + Math.cos(car.a) * f - cx * h, qy = dy + Math.sin(car.a) * f - cy * h, d = Math.hypot(qx, qy); if (d < 1.9 && d > .01) { car.x += qx / d * (1.9 - d) * .6; car.y += qy / d * (1.9 - d) * .6; crash(); car.v *= .7; c.v = 0; } }
  }
}
const mA = new THREE.Matrix4(), eA = new THREE.Euler(0, 0, 0, 'YZX'), qA = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), vA = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
function drawCars() {
  carMesh.position.set(car.x, car.z, -car.y); carMesh.rotation.set(car.roll, car.a, car.pitch, 'YZX');
  spin -= car.v / .356 / 60; for (const w of wheels) w.rotation.set(0, w.userData.f ? car.st : 0, spin % TAU); tailMat.emissiveIntensity = keys.down || keys.brake ? 2.2 : .35;
  ai.forEach((c, i) => { if (c.on) { eA.set(0, c.a, Math.atan2(c.gz || 0, 1), 'YZX'); mA.compose(vA.set(c.x, c.z, -c.y), qA.setFromEuler(eA), one); } aiMesh.forEach((m, k) => m.setMatrixAt(i, c.on && (k / 3 | 0) === (c.bus ? 2 : i % 3 === 0 ? 1 : 0) ? mA : zero)); }); for (const m of aiMesh) m.instanceMatrix.needsUpdate = true;
}

/* ---------- 길 안내 ---------- */
let goal = null, route = null, routeMesh = null, rt = 0; const stamps = new Set();
function findRoute(skip = []) {      // skip: 막다른 일방통행이라 길이 이어지지 않은 도로. 옆 도로에서 다시 찾는다
  if (!goal) return setRoute(null); const st = !skip.length && roadAt(car.x, car.y, car.z, 3) ? { e: hit.e, s: hit.s } : nearestRoad(car.x, car.y, q => !skip.includes(q)); if (!st) return setRoute(null); const { e, s } = st, face = Math.cos(at(e, s).a - car.a) >= 0, dist = new Map(), prev = new Map(), heap = [], done = new Set();
  if (e === goal.e && (!e.one || goal.s >= s)) return setRoute([[e, s, goal.s]]);
  const add = (n, d, q) => { if (d < (dist.get(n) ?? 1e18)) { dist.set(n, d); prev.set(n, q); let i = heap.push([d, n]) - 1; while (i && heap[(i - 1) >> 1][0] > heap[i][0]) { const p = (i - 1) >> 1;[heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break;[heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r; };
  const cost = q => q.L / Math.max(4, q.lim) * 50 * (q.c > 7 ? 2 : 1);
  add(e.b, e.L - s + (face ? 0 : 150), [e, s, e.L, null]); if (!e.one) add(e.a, s + (face ? 150 : 0), [e, s, 0, null]);
  let end = null, bd = 1e18; const g = goal.e;
  while (heap.length) { const [d, n] = pop(); if (done.has(n)) continue; if (d >= bd) break; done.add(n); if (n === g.a && d + goal.s < bd) { bd = d + goal.s; end = [n, 0]; } if (n === g.b && !g.one && d + g.L - goal.s < bd) { bd = d + g.L - goal.s; end = [n, g.L]; } for (const { e: q, d: k } of nodes.get(n)) { if (k < 0 && q.one) continue; add(k > 0 ? q.b : q.a, d + cost(q) + (q === prev.get(n)[0] ? 200 : 0), k > 0 ? [q, 0, q.L, n] : [q, q.L, 0, n]); } }
  if (!end) return skip.length < 4 ? findRoute([...skip, e]) : setRoute(null); const out = [[g, end[1], goal.s]]; let n = end[0]; for (let i = 0; i < 2000; i++) { const p = prev.get(n); out.unshift(p); if (p[3] === null) break; n = p[3]; } setRoute(out);
}
let routeLen = 0;
function setRoute(r) {
  route = r; if (routeMesh) { scene.remove(routeMesh); routeMesh.geometry.dispose(); routeMesh = null; } routeLen = 0; if (!r) return; const g = new Geo(), c = col('#1d7bff');
  for (const [e, a, b] of r) { const d = b >= a ? 1 : -1, l = e.one ? 0 : d * laneMid(e); ribbon(g, e, l - .55, l + .55, .13, c, Math.min(a, b), Math.max(a, b)); routeLen += Math.abs(b - a); } routeMesh = g.mesh(routeMat, { recv: false });
}
const routeMat = new THREE.MeshBasicMaterial({ color: '#1d7bff', transparent: true, opacity: .6, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 });
function setGoal(g) { goal = g; findRoute(); drawDest(); if (g && !route) toast('그곳까지 이어지는 길을 찾지 못했습니다', 'bad'); }
const destGoal = i => { const d = W.dest[i]; return { i, name: d[0], e: R[d[4]], s: d[5], x: d[6], y: d[7] }; };
function tickGoal(dt) {
  if (!goal) return; const d = Math.hypot(goal.x - car.x, goal.y - car.y); if (d < 16 && Math.abs(car.v) < 4) { if (goal.i != null) { stamps.add(goal.i); save(); toast(goal.name + ' 도착! 스탬프 ' + stamps.size + '/' + W.dest.length, 'good'); let n = W.dest.map((_, i) => i).filter(i => !stamps.has(i)).sort((a, b) => Math.hypot(W.dest[a][6] - car.x, W.dest[a][7] - car.y) - Math.hypot(W.dest[b][6] - car.x, W.dest[b][7] - car.y))[0]; setGoal(n == null ? null : destGoal(n)); } else { toast('목적지에 도착했습니다', 'good'); setGoal(null); } return; }
  rt += dt; if (rt > 1.5) { rt = 0; findRoute(); }
}

/* ---------- 지도 그림 ---------- */
const MS = .5; let base; const mX = x => (x - grid.x0) * MS, mY = y => ((grid.ny - 1) * grid.g - (y - grid.y0)) * MS;
function buildMap() {
  base = document.createElement('canvas'); base.width = (grid.nx - 1) * grid.g * MS; base.height = (grid.ny - 1) * grid.g * MS; const g = base.getContext('2d'), C = ['#dfe3d2', '#bfd3aa', '#cfe0b4', '#e6e0c2', '#e6e4de', '#e0d8c4'], k = grid.g * MS;
  for (let j = 0; j < grid.ny - 1; j++) for (let i = 0; i < grid.nx - 1; i++) { g.fillStyle = C[LC[j * grid.nx + i]]; g.fillRect(i * k, base.height - (j + 1) * k, k + .6, k + .6); }
  g.fillStyle = '#8fbfdc'; for (const w of W.water) { g.beginPath(); for (let i = 0; i < w[1].length; i += 3) g.lineTo(mX(w[1][i]), mY(w[1][i + 1])); g.closePath(); for (const h of w[2]) { for (let i = 0; i < h.length; i += 2) g[i ? 'lineTo' : 'moveTo'](mX(h[i]), mY(h[i + 1])); g.closePath(); } g.fill('evenodd'); }
  g.fillStyle = '#b5b2ab'; for (const b of BLD) { g.beginPath(); for (let i = 0; i < b[6].length; i += 2) g.lineTo(mX(b[6][i]), mY(b[6][i + 1])); g.fill(); }
  g.lineCap = g.lineJoin = 'round'; for (const ps of [0, 1]) for (let c = 8; c >= 0; c--) { g.strokeStyle = ps ? (c < 2 ? '#f0a04b' : c < 4 ? '#ffd873' : '#fff') : '#8d8a83'; for (const e of R) if (e.c === c) { g.lineWidth = Math.max(1.6, e.w * MS) + (ps ? 0 : 1.6); g.beginPath(); for (let i = 0; i < e.n; i++) g.lineTo(mX(e.p[i * 3]), mY(e.p[i * 3 + 1])); g.stroke(); } }
}
function overlay(g, k, names) {     // k: 화면 1px에 해당하는 지도 단위
  if (route) { g.strokeStyle = '#0b57c4'; g.lineWidth = 5 * k; g.lineCap = 'round'; g.beginPath(); for (const [e, a, b] of route) { let p = at(e, a); g.moveTo(mX(p.x), mY(p.y)); const d = b > a ? 1 : -1; for (let i = d > 0 ? 0 : e.n - 1; i >= 0 && i < e.n; i += d) if ((e.s[i] - a) * d > 0 && (b - e.s[i]) * d > 0) g.lineTo(mX(e.p[i * 3]), mY(e.p[i * 3 + 1])); p = at(e, b); g.lineTo(mX(p.x), mY(p.y)); } g.stroke(); }
  for (const s of W.signals) if (s.ok || showEst) { g.beginPath(); g.arc(mX(s.x), mY(s.y), 5 * k, 0, TAU); if (s.ok) { g.fillStyle = '#d8232a'; g.fill(); } g.strokeStyle = s.ok ? '#fff' : '#d8232a'; g.lineWidth = 1.8 * k; g.stroke(); }
  W.dest.forEach((d, i) => { const x = mX(d[6]), y = mY(d[7]); g.fillStyle = stamps.has(i) ? '#7a857f' : '#00643c'; g.beginPath(); g.arc(x, y, 8 * k, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2 * k; g.stroke(); if (names) {
      g.font = `700 ${14 * k}px "Gothic A1",sans-serif`; const w = g.measureText(d[0]).width, h = 17 * k;       // 겹치지 않는 자리를 고른다
      const at4 = [[x + 12 * k, y + 5 * k], [x - w - 12 * k, y + 5 * k], [x - w / 2, y + 25 * k], [x - w / 2, y - 13 * k]], free = ([a, b]) => names.every(q => a > q[0] + q[2] || a + w < q[0] || b - h > q[1] || b < q[1] - h), p = at4.find(free) || at4[0];
      names.push([p[0], p[1], w]); g.lineWidth = 4 * k; g.lineJoin = 'round'; g.strokeText(d[0], ...p); g.fillStyle = '#10201a'; g.fillText(d[0], ...p);
    } });
  if (goal) { g.strokeStyle = '#0b57c4'; g.lineWidth = 4 * k; g.beginPath(); g.arc(mX(goal.x), mY(goal.y), 13 * k, 0, TAU); g.stroke(); }
}
const arrow = (g, k) => { g.beginPath(); g.moveTo(0, -13 * k); g.lineTo(9 * k, 10 * k); g.lineTo(0, 5 * k); g.lineTo(-9 * k, 10 * k); g.closePath(); g.fillStyle = '#d8232a'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2.5 * k; g.stroke(); };
const mg = ui.mini.getContext('2d');
function drawMini() { const z = 1.7 - Math.min(.7, Math.abs(car.v) * .03), r = Math.PI / 2 - car.a; mg.setTransform(1, 0, 0, 1, 0, 0); mg.fillStyle = '#c9d6c2'; mg.fillRect(0, 0, 440, 440); mg.translate(220, 260); mg.scale(z * 1, z * 1); mg.rotate(-r); mg.translate(-mX(car.x), -mY(car.y)); mg.drawImage(base, 0, 0); overlay(mg, 1.8 / z, null); mg.setTransform(1, 0, 0, 1, 220, 260); arrow(mg, 1.8); mg.save(); mg.setTransform(1, 0, 0, 1, 220, 220); mg.rotate(-r); mg.fillStyle = '#10201a'; mg.font = '900 32px "Gothic A1",sans-serif'; mg.textAlign = 'center'; mg.textBaseline = 'middle'; mg.translate(0, -194); mg.rotate(r); mg.fillText('N', 0, 0); mg.restore(); mg.textAlign = 'start'; mg.textBaseline = 'alphabetic'; }
let bigT = null;
function drawBig() { const c = ui.big, d = devicePixelRatio || 1; c.width = c.clientWidth * d; c.height = c.clientHeight * d; const top = 70 * d, s = Math.min(c.width / base.width, (c.height - top) / base.height), ox = (c.width - base.width * s) / 2, oy = top + (c.height - top - base.height * s) / 2, g = c.getContext('2d'); g.fillStyle = '#c9d6c2'; g.fillRect(0, 0, c.width, c.height); g.setTransform(s, 0, 0, s, ox, oy); g.imageSmoothingQuality = 'high'; g.drawImage(base, 0, 0); overlay(g, d / s, W.dest.map(d => [mX(d[6]) - 9, mY(d[7]) + 8, 18])); g.translate(mX(car.x), mY(car.y)); g.rotate(Math.PI / 2 - car.a); arrow(g, d / s); bigT = { s, ox, oy, d }; }

/* ---------- 화면 표시와 입력 ---------- */
let T = 0, run = false, camMode = 0, camSnap = true, toastT;
function toast(t, c = '') { ui.toast.textContent = t; ui.toast.className = 'on ' + c; clearTimeout(toastT); if (c !== 'wait') toastT = setTimeout(() => ui.toast.className = '', 2600); }
const last = {}, set = (k, v, f) => { if (last[k] !== v) { last[k] = v; f(v); } };     // 값이 바뀔 때만 DOM을 고친다
const NAME = ['고속도로', '간선도로', '주요 도로', '주요 도로', '도로', '소로', '골목길', '골목길', '진입로'];
function hud() {
  const k = Math.round(Math.abs(car.v) * 3.6), e = car.on && car.e; set('k', k, v => ui.kmh.textContent = v); set('r', e ? e.name || NAME[e.c] + ' (이름 없음)' : '도로 밖', v => ui.road.textContent = v); set('l', e ? e.lim : last.l || 50, v => ui.limit.textContent = v); set('o', !!e && k > e.lim + 5, v => ui.dash.classList.toggle('over', v));
  set('g', goal ? goal.name + '까지 ' + (route ? routeLen > 950 ? (routeLen / 1000).toFixed(1) + 'km' : Math.round(routeLen / 10) * 10 + 'm' : '길 없음') : '', v => ui.goal.textContent = v);
  set('s', near ? near.now + (near.s.ok ? 1 : 0) : '', v => { ui.light.hidden = !v; if (v) { ui.light.firstElementChild.style.background = { R: '#ff3b30', Y: '#ffc400', G: '#19d27a', L: '#19d27a' }[v[0]]; ui.light.lastElementChild.textContent = { R: '정지', Y: '황색, 정지 준비', G: '직진', L: '좌회전' }[v[0]] + (v[1] === '1' ? '' : ' (추정 신호등)'); } });
}
const KEY = 'drive-' + window.REGION; function save() { try { localStorage.setItem(KEY, JSON.stringify([...stamps])); } catch { } }
function drawDest() { ui.cnt.textContent = `스탬프 ${stamps.size}/${W.dest.length}`; ui.dest.replaceChildren(...W.dest.map((d, i) => { const l = document.createElement('li'), b = document.createElement('button'), s = document.createElement('small'), m = document.createElement('em'); b.append(d[0], s, m); s.textContent = d[1]; m.textContent = stamps.has(i) ? '스탬프 완료' : goal?.i === i ? '안내 중' : ''; b.dataset.i = i; if (goal?.i === i) b.className = 'sel'; l.append(b); return l; })); }
function play(on) { run = on; ui.menu.hidden = on; ui.hud.hidden = !on; ui.map.hidden = true; camSnap = true; for (const k in keys) keys[k] = 0; if (on) { ui.go.textContent = '이어서 운전'; if (!ready) toast('출발 준비 중', 'wait'); } else drawDest(); }
function bigMap(on) { ui.map.hidden = !on; run = !on; if (on) drawBig(); }
let ac, osc, gain, snd = false;
function sound() { snd = !snd; if (!ac) { ac = new AudioContext(); osc = ac.createOscillator(); osc.type = 'sawtooth'; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; gain = ac.createGain(); gain.gain.value = 0; osc.connect(f).connect(gain).connect(ac.destination); osc.start(); } ui['b-snd'].textContent = snd ? '소리 끄기' : '소리 켜기'; }
function bind() {
  const K = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'brake' };
  $(window).on('keydown', ({ originalEvent: e }) => { const k = K[e.code]; if (k && run) { keys[k] = 1; e.preventDefault(); return; } if (e.repeat || !W) return; if (e.code === 'KeyM' && ui.menu.hidden) bigMap(ui.map.hidden); else if (e.code === 'KeyC' && run) nextCam(); else if (e.code === 'KeyR' && run) reset(); else if (e.code === 'Escape') { if (!ui.map.hidden) bigMap(false); else play(!run); } })
    .on('keyup', ({ originalEvent: e }) => { const k = K[e.code]; if (k) keys[k] = 0; }).on('blur', () => { for (const k in keys) keys[k] = 0; }).on('resize', () => { resize(); if (!ui.map.hidden) drawBig(); });
  $('#go').on('click', () => { if (!goal) setGoal(destGoal([...W.dest.keys()].find(i => !stamps.has(i)) ?? 0)); face(); play(true); }); $('#dest').on('click', 'button', function () { setGoal(destGoal(+this.dataset.i)); face(); play(true); });
  $('#b-map').on('click', () => bigMap(true)); $('#mapx').on('click', () => bigMap(false)); $('#b-cam').on('click', nextCam); $('#b-reset').on('click', reset); $('#b-menu').on('click', () => play(false)); $('#b-snd').on('click', sound); $('#btns button').on('click', function () { this.blur(); });
  $('#est').on('change', function () { showEst = this.checked; placeSignals(); });
  $('#big').on('click', ({ originalEvent: e }) => { const r = ui.big.getBoundingClientRect(), x = ((e.clientX - r.left) * bigT.d - bigT.ox) / bigT.s / MS + grid.x0, y = (grid.ny - 1) * grid.g - ((e.clientY - r.top) * bigT.d - bigT.oy) / bigT.s / MS + grid.y0, i = W.dest.findIndex(d => Math.hypot(d[6] - x, d[7] - y) < 45), n = nearestRoad(x, y, q => q.c > 0); if (i >= 0) setGoal(destGoal(i)); else if (n && n.d < 120) { const p = at(n.e, n.s); setGoal({ name: n.e.name || '지정한 곳', e: n.e, s: n.s, x: p.x, y: p.y }); } drawBig(); });
  $('#touch button').on('pointerdown', function (e) { keys[this.dataset.k] = 1; this.setPointerCapture(e.originalEvent.pointerId); }).on('pointerup pointercancel', function () { keys[this.dataset.k] = 0; }).on('contextmenu', e => e.preventDefault());
}
function face() { if (fresh && route) { const [e, a, b] = route[0]; placeOn(e, a, b >= a || e.one ? 1 : -1); findRoute(); } fresh = false; }     // 첫 출발은 안내 방향을 보고 선다
function nextCam() { camMode = (camMode + 1) % 3; camSnap = true; }
const cp = new THREE.Vector3(), ct = new THREE.Vector3(), cw = new THREE.Vector3(), cl = new THREE.Vector3(); let orbit = -.75, ca = 0;
function camera(dt) {
  const c = car; let k = camSnap ? 1 : 1 - Math.exp(-7 * dt);
  if (!run && ui.map.hidden) { orbit += dt * .03; const m = Math.min(innerWidth * .45, 440) / innerWidth; cw.copy(V(c.x + Math.cos(orbit) * 330, c.y + Math.sin(orbit) * 330, c.z + 150)); cl.copy(V(c.x, c.y, c.z + 20)); cp.copy(cw); ct.copy(cl); cam.fov = 50; if (innerWidth > 800) cam.setViewOffset(innerWidth, innerHeight, -innerWidth * m / 2, 0, innerWidth, innerHeight); }
  else {
    if (cam.view) cam.clearViewOffset(); ca = camSnap ? c.a : wrap(ca + wrap(c.a - ca) * (1 - Math.exp(-5 * dt))); const fx = Math.cos(ca), fy = Math.sin(ca), sp = Math.abs(c.v);
    if (camMode === 1) { k = 1; cw.copy(V(c.x + Math.cos(c.a) * .25, c.y + Math.sin(c.a) * .25, c.z + 1.55)); cl.copy(V(c.x + Math.cos(c.a) * 20, c.y + Math.sin(c.a) * 20, c.z + 1.3 + Math.sin(c.pitch) * 20)); }
    else if (camMode === 2) { cw.copy(V(c.x - fx * 22, c.y - fy * 22, c.z + 55)); cl.copy(V(c.x + fx * 14, c.y + fy * 14, c.z)); }
    else { const b = (cam.aspect < 1 ? 8.2 : 6.7) + sp * .06; cw.copy(V(c.x - fx * b, c.y - fy * b, c.z + 2.45)); cl.copy(V(c.x + fx * 7, c.y + fy * 7, c.z + 1.15 + Math.sin(c.pitch) * 5)); }
    cp.y = lerp(cp.y, cw.y, k); cp.x = cw.x; cp.z = cw.z; ct.y = lerp(ct.y, cl.y, k); ct.x = cl.x; ct.z = cl.z; cam.fov = 62 + Math.min(12, sp * .35); camSnap = false;
  }
  carMesh.visible = !(run && camMode === 1); if (window.game.look) { cp.copy(V(...game.look[0])); ct.copy(V(...game.look[1])); } cam.position.copy(cp); cam.lookAt(ct); cam.updateProjectionMatrix();
  const S = 190 / sun.shadow.mapSize.x, q = V(c.x + Math.cos(ca) * 45, c.y + Math.sin(ca) * 45, c.z); q.x = Math.round(q.x / S) * S; q.z = Math.round(q.z / S) * S; sun.target.position.copy(q); sun.position.copy(q).addScaledVector(SUN, 260);
}

const T0 = () => T % 1e4;
let ready = false, acc = 0, fr = 0, prevT = 0, slowT = 0, slowN = 0; const STEP = 1 / 60;
function step(dt) { acc += Math.min(dt, .1); while (acc >= STEP) { acc -= STEP; T += STEP; tickSignals(STEP); if (run) tickCar(STEP); tickAI(STEP); if (run) tickGoal(STEP); } }
function draw(dt) { drawCars(); camera(dt); nearTrees(); cullFar(); waterTex.offset.set(T0() * .012, T0() * .007); if (fr % 12 === 0) tickLabels(); if (run) { if (fr % 3 === 0) { hud(); drawMini(); } if (gain) { osc.frequency.value = 42 + Math.abs(car.v) % 14 * 7; gain.gain.value = snd ? .035 + keys.up * .03 : 0; } } else if (gain) gain.gain.value = 0; renderer.render(scene, cam); fr++; }
function loop(t) {
  requestAnimationFrame(loop); const dt = Math.min((t - prevT) / 1000, .25); prevT = t; if (!ui.map.hidden) return; if (!run && MOBILE) return; step(dt); draw(dt);      // 휴대폰 메뉴 배경은 정지 화면
  if (dt < .2) { slowT += dt; if (++slowN === 90) { const a = slowT / 90; if (a > .024 && ratio > .7) { ratio = Math.max(.7, ratio * .82); renderer.setPixelRatio(ratio); resize(); if (ratio < 1 && sun.shadow.mapSize.x > 1024 && MOBILE) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; } } slowT = slowN = 0; } }   // 느리면 해상도를 낮춘다
}
const FACTS = [['도로', '모양, 이름, 일방통행은 OpenStreetMap 데이터입니다. 팔공로와 이시아폴리스 큰길의 폭은 항공사진을 보고 눈대중으로 잡았고(추정), 나머지 도로의 차로 수와 폭, 일부 제한속도는 등급으로 추정했습니다.'], ['건물', ''], ['신호등', ''], ['지형', '산과 언덕은 공개 고도 데이터입니다. 도로 주변은 매끈하게 다듬었고, 고가와 지하차도 깊이는 추정입니다. 팔공로 지하차도의 덮개와 가운데 녹지는 항공사진을 보고 만들었고, 북쪽 입구 위치는 추정입니다.'], ['버스정류장', '위치는 지도 데이터이고, 모양은 대구 정류장이 나온 신문 기사 사진을 보고 직접 만들었습니다. 정류장마다 다른 모양은 반영하지 못했고, 유리 승강장은 큰길에만 두었습니다(추정). 노선 번호는 넣지 않았습니다.'], ['여행지·상호', 'Overture Maps 장소 데이터입니다. 폐업이나 이전이 반영되지 않았을 수 있습니다.'], ['내 차', '테슬라 모델 Y(2025, 주니퍼)의 공식 길이, 너비, 높이, 축거에 맞춰 직접 그렸습니다. 세부 곡선과 램프 모양은 추정이고, 테슬라가 만든 자료가 아닙니다.'], ['나무·전봇대·다른 차', '실사에 가깝게 보이도록 임의로 배치했습니다. 하늘과 재질 사진도 봉무동에서 찍은 것이 아닙니다.']];
// 지도에 기록된 담장과 울타리. 높이와 모양은 추정
function fences(addWall) {
  if (!W.walls?.length) return; const A = new Map(), B = new Map(), P = new Map(), c = [.74, .73, .69], cap = [.6, .59, .56], w1 = [1, 1, 1], gr = [.42, .45, .44];
  for (const [solid, , p] of W.walls) { let u = 0; const h = solid ? 2.7 : 2.4; for (let i = 0; i + 3 < p.length; i += 3) {
    const [x, y, z, X, Y, Z] = p.slice(i, i + 6), l = Math.hypot(X - x, Y - y); if (l < .1) continue; const nx = (Y - y) / l, ny = (x - X) / l, t = solid ? .14 : 0, g = chunk(solid ? A : B, x, y), f = P => solid ? P / 3 : P / 2.4;
    for (const s of solid ? [1, -1] : [1]) { const q = [[x, y, z - .6, u], [X, Y, Z - .6, u + l], [X, Y, Z + h, u + l], [x, y, z + h, u]].map(([a, b, d, v], k) => g.v(a + nx * t * s, b + ny * t * s, d, ...(solid ? c : w1), f(v), k < 2 ? 0 : f(h + .6), nx * s, ny * s, 0)); g.q(...q); }
    if (solid) g.q(g.v(x - nx * .2, y - ny * .2, z + h, ...cap), g.v(X - nx * .2, Y - ny * .2, Z + h, ...cap), g.v(X + nx * .2, Y + ny * .2, Z + h, ...cap), g.v(x + nx * .2, y + ny * .2, z + h, ...cap));
    else { const k = chunk(P, x, y), n = Math.max(1, Math.round(l / 3)); for (let j = 0; j < n; j++) { const a = lerp(x, X, j / n), b = lerp(y, Y, j / n), d = lerp(z, Z, j / n); for (const [ex, ey] of [[.05, 0], [0, .05]]) k.q(k.v(a - ex, b - ey, d - .4, ...gr, 0, 0, ey * 20, ex * 20, 0), k.v(a + ex, b + ey, d - .4, ...gr, 0, 0, ey * 20, ex * 20, 0), k.v(a + ex, b + ey, d + h + .1, ...gr, 0, 0, ey * 20, ex * 20, 0), k.v(a - ex, b - ey, d + h + .1, ...gr, 0, 0, ey * 20, ex * 20, 0)); } }
    addWall([x, y, X, Y, Math.min(z, Z) - 1, Math.max(z, Z) + h]); u += l; } }
  const net = tex(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#8f9a96'; g.lineWidth = 2.2; g.beginPath(); for (let i = -128; i <= 256; i += 16) { g.moveTo(i, 0); g.lineTo(i + 128, 128); g.moveTo(i, 0); g.lineTo(i - 128, 128); } g.stroke(); });
  const D = THREE.DoubleSide, M = [std({ map: TT('concrete'), side: D }), std({ map: net, transparent: true, depthWrite: false, side: D, roughness: .6 }), std({ side: D, roughness: .6, metalness: .3 })];
  [A, B, P].forEach((m, i) => { for (const g of m.values()) g.mesh(M[i], { cast: !i }); });
}
function start(hot) {
  buildTerrain(); buildRoads(); buildBuildings(); if (BM) landmarks({ Geo, tex, std, col, rand }); buildTrees(); buildPoles(); buildSignals(); buildLabels(); buildMap();
  carMesh = playerCar(); scene.add(carMesh);
  const am = [new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .36, metalness: .3, clearcoat: 1, clearcoatRoughness: .06, side: THREE.DoubleSide }), std({ roughness: .05, metalness: .55, envMapIntensity: 1.2, side: THREE.DoubleSide }), std({ roughness: .4, metalness: .25, side: THREE.DoubleSide })];
  aiMesh = [...[false, true].flatMap(trafficGeo), ...busGeo({ merge, col })].map((g, i) => { const m = new THREE.InstancedMesh(g, am[i % 3], NAI); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; });
  const s = (BM ? nearestRoad(-213, 48, e => e.c === 3 || e.c === 4) : nearestRoad(...START[window.REGION], e => e.c > 0 && e.c < 5)) || { e: R[0], s: 0 }; placeOn(s.e, s.s, 1); fresh = !hot?.car;
  if (hot?.car) Object.assign(car, hot.car, { e: null, v: 0 }); try { for (const i of hot?.st || JSON.parse(localStorage.getItem(KEY) || '[]')) if (W.dest[i]) stamps.add(i); } catch { }
  const addWall = w => { const seen = new Set(), k = Math.ceil(Math.hypot(w[2] - w[0], w[3] - w[1]) / 8) + 1; for (let j = 0; j <= k; j++) for (const [ox, oy] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { const kk = key(lerp(w[0], w[2], j / k) + ox, lerp(w[1], w[3], j / k) + oy); if (!seen.has(kk)) { seen.add(kk); push(wallHash, kk, w); } } };
  if (BM) underpass({ Geo, std, col, tex, TT, addWall });
  fences(addWall); if (BM) street({ Geo, tex, std, col, rand, R, at, terr, aiGeo: aiMesh.slice(0, 6).map(m => m.geometry), aiMat: am, paint: PAINT, scene, MOBILE, addWall });
  for (let i = 0; i < NAI; i++) { ai.push({ on: false, bus: isBus(i) }); spawn(ai[i], 40); aiMesh[6].setColorAt(i, BUSBLUE); for (const k of [0, 3]) aiMesh[k].setColorAt(i, PAINT[Math.floor(rand(i + 5) * PAINT.length)]); }
  if (hot?.goal != null) setGoal(destGoal(hot.goal)); else if (window.REGION === 'bokhyeon') setGoal(destGoal(0));
  const ok = W.signals.filter(q => q.ok).length, fl = BLD.filter(b => b[0] === 0).length, rg = BLD.filter(b => b[0] === 1).length;
  if (window.REGION === 'bokhyeon') FACTS.push(['복현동 가는 길', '봉무동을 벗어난 남쪽 구간은 지도 데이터로 자동으로 만들었습니다. 건물 외벽은 실제 모습이 아니고, 도로 폭과 대부분의 건물 높이, 신호등은 추정입니다. 공항 담장은 위치만 지도에 기록된 것이고 높이와 모양은 추정입니다.']);
  if (!BM) { FACTS[0][1] = '모양, 이름, 일방통행은 OpenStreetMap 데이터입니다. 차로 수와 폭은 도로 등급과 양방향 간격으로 추정했습니다.'; FACTS[1][1] = `${BLD.length.toLocaleString()}동의 위치와 바닥 모양은 지도 데이터입니다. 높이나 층수가 기록된 건물은 ${fl.toLocaleString()}동이고 나머지 높이는 추정입니다. 외벽은 종류별로 만든 재질이며 실제 모습이 아닙니다.`; } else
  FACTS[1][1] = `${BLD.length.toLocaleString()}동의 위치와 바닥 모양은 지도 데이터입니다. 층수가 기록된 건물은 ${fl}동, 단지의 공개 층수 범위로 맞춘 아파트는 ${rg}동이고, 나머지 높이는 추정입니다. 주요 건물 ${BLD.filter(b => b[7]).length}동은 대구시 3D지도를 눈으로 보고 색, 창문 배치, 지붕을 비슷하게 다시 그렸고, 그중 ${BLD.filter(b => b[7] && !b[7][0]).length}동은 지붕이나 벽 색만 맞췄습니다. 대구텍스타일콤플렉스와 DGB혁신센터는 신문 기사 사진도 보고 모양을 따로 만들었습니다. 롯데아울렛의 탑과 광장, 주차장과 갓길 주차 자리는 항공사진을 보고 배치했고 세워 둔 차는 임의입니다. 실제와 똑같지는 않으며 높이와 색은 눈으로 잡은 추정입니다. 나머지 건물의 외벽과 1층 출입구는 종류별로 만든 재질이고, 업종을 모르는 곳에는 간판 글자를 넣지 않았습니다. 벽에 붙은 상호는 Overture Maps에 기록된 곳만 표시합니다.`;
  FACTS[2][1] = `교차로·횡단보도 ${ok}곳은 OpenStreetMap에 신호가 기록된 곳입니다. ${W.signals.length - ok}곳은 도로 등급으로 추정했고, 기둥 위치와 신호 주기는 모두 추정입니다.`;
  for (const [a, b] of FACTS) { const r = ui.facts.insertRow(); r.insertCell().textContent = a; r.insertCell().textContent = b; }
  for (const m of scene.children) if (m.isInstancedMesh && m.frustumCulled && m.geometry.index?.count > 900) { if (!m.boundingSphere) m.computeBoundingSphere(); if (m.boundingSphere.radius < 420) FAR.push([m, MOBILE ? 180 : 320]); }      // 주차된 차처럼 면이 많은 것
  drawDest(); bind(); resize(); tickSignals(0); const open = () => { ready = true; ui.load.hidden = true; ui.go.disabled = false; if (run) toast('출발!'); };
  window.claude?.hot?.snapshot(() => ({ car: { x: car.x, y: car.y, z: car.z, a: car.a }, st: [...stamps], goal: goal?.i }));
  window.game = { laneMid, car, keys, ai, step, draw, play, setGoal, destGoal, renderer, R, sigA, nearestRoad, placeOn, at, score, get W() { return W; }, get route() { return route; }, cam: m => { camMode = m; camSnap = true; }, get goal() { return goal; } };
  ui.gl.addEventListener('webglcontextlost', () => window.fail('그래픽 메모리 부족'));
  if (window.noLoop) return open();
  // 셰이더를 뒤에서 준비하고 첫 화면을 그린 다음에 버튼을 보여 준다. 그래야 누르자마자 반응한다
  ui.load.querySelector('span').textContent = '화면을 준비하는 중'; drawCars(); camera(0);
  Promise.race([renderer.compileAsync(scene, cam), new Promise(r => setTimeout(r, 12000))]).catch(() => { }).then(() => { draw(.01); requestAnimationFrame(() => setTimeout(() => { open(); requestAnimationFrame(t => { prevT = t; loop(t); }); })); });
}
load().then(d => { prepare(d); const h = window.claude?.hot; h?.ready ? h.ready(start) : start(h?.data ?? {}); }).catch(e => { console.error(e); window.fail(e.message); });
