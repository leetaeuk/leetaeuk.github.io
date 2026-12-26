// 전국 드라이브 대구판: 대구 전체를 500m 칸으로 나눠 두고, 달리는 곳 둘레의 칸만 불러와 그리고 멀어지면 비운다.
// 지도 좌표는 (x=동, y=북, z=높이) 미터이고 three.js 좌표는 (x, z, -y)이다. 원점은 봉무동 이시아폴리스.
import * as THREE from 'three';
import { landmarks } from './landmark.js?v=7fb4be79';
import { stopKit, busGeo } from './stops-city.js?v=22be055d';
import { underpass, isUnder, hole, crossing, deckAt } from './under.js?v=cd3b58f3';
import { street, inTown, parkEdge } from './street.js?v=539202cf';
const $ = window.jQuery, TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
const rand = s => { s = Math.sin(s * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const ui = {}; for (const e of document.querySelectorAll('[id]')) ui[e.id] = e;   // DOM은 한 번만 찾는다

const MOBILE = matchMedia('(pointer: coarse)').matches;
const TS = 500, NEARR = MOBILE ? 650 : 900, LOWR = MOBILE ? 1400 : 2000, DROP = LOWR + 400;      // 자세히 그리는 거리, 간단히 그리는 거리, 비우는 거리
const TX = {}, IMG = ['apt', 'gable', 'office', 'villa', 'house', 'panel', 'shop', 'ts', 'wa', 'was', 'tsg', 'cw', 'mp', 'ht', 'strip', 'dot', 'mall', 'shop2', 'brs', 'vg', 'vgs', 'ho', 't9', 't9s', 'al', 'a8', 'a1', 'ab', 'ac', 'sc', 'hk', 'ch', 'br0', 'st0', 'sg', 'cd', 'gf', 'os', 'ob', 'dk'].flatMap(n => [n, n + '_n', n + '_m']).concat(['asphalt', 'asphalt_n', 'paver', 'paver_n', 'concrete', 'canopy', 'canopy_n', 'water_n', 'grass', 'soil', 'leaf_oak', 'leaf_aspen', 'leaf_pine', 'bark', 'sky']);
/* ---------- 자료 ---------- */
async function image(n) {
  for (let i = 0; i < 2; i++) try { return await Promise.race([new THREE.TextureLoader().loadAsync('img/' + n + '.webp?v=5424a52b'), new Promise((_, no) => setTimeout(no, 15000))]); } catch { }
  const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = n.endsWith('_n') ? '#8080ff' : n.endsWith('_m') ? '#ffd000' : '#b8b4aa'; g.fillRect(0, 0, 4, 4); return new THREE.CanvasTexture(c);
}
// gzip 풀기. DecompressionStream이 없는 옛 브라우저(iOS 16.3까지)에서는 직접 푼다
function inflate(b) {
  let p = 10, n = 0, hold = 0; const f = b[3]; if (f & 4) p += 2 + b[p] + b[p + 1] * 256; if (f & 8) while (b[p++]); if (f & 16) while (b[p++]); if (f & 2) p += 2;
  const e = b.length, out = new Uint8Array(b[e - 4] | b[e - 3] << 8 | b[e - 2] << 16 | b[e - 1] << 24), bits = k => { while (n < k) { hold |= b[p++] << n; n += 8; } const v = hold & (1 << k) - 1; hold >>>= k; n -= k; return v; }; let o = 0;
  const tree = L => { const c = new Uint16Array(16), at = new Uint16Array(16), s = new Uint16Array(L.length); for (const l of L) c[l]++; c[0] = 0; for (let i = 1; i < 16; i++) at[i] = at[i - 1] + c[i - 1]; L.forEach((l, i) => { if (l) s[at[l]++] = i; }); return { c, s }; };
  const sym = t => { let code = 0, first = 0, i = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const c = t.c[l]; if (code - c < first) return t.s[i + code - first]; i += c; first = first + c << 1; code <<= 1; } throw Error('gzip'); };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  for (let last = 0; !last;) { last = bits(1); const kind = bits(2); if (!kind) { hold = n = 0; const l = b[p] | b[p + 1] << 8; p += 4; out.set(b.subarray(p, p + l), o); o += l; p += l; continue; }
    let lt, dt; if (kind === 1) { lt = tree(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); dt = tree(Array(30).fill(5)); } else { const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = Array(19).fill(0), L = []; for (let i = 0; i < nc; i++) cl[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = bits(3); const ct = tree(cl); while (L.length < nl + nd) { const v = sym(ct); if (v < 16) L.push(v); else { const x = v === 16 ? L[L.length - 1] : 0; for (let k = v === 16 ? 3 + bits(2) : v === 17 ? 3 + bits(3) : 11 + bits(7); k--;) L.push(x); } } lt = tree(L.slice(0, nl)); dt = tree(L.slice(nl)); }
    for (;;) { const v = sym(lt); if (v < 256) out[o++] = v; else if (v === 256) break; else { const i = v - 257, l = LB[i] + bits(i < 8 || i === 28 ? 0 : (i >> 2) - 1), q = sym(dt), d = DB[q] + bits(q < 4 ? 0 : (q >> 1) - 1); for (let k = 0; k < l; k++, o++) out[o] = out[o - d]; } } }
  return out;
}
const gunzip = async b => window.DecompressionStream && !window.noDS ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(inflate(b));
// 칸은 2km 네모(4x4칸)마다 한 파일로 묶여 있다. 받은 묶음은 최근 것만 남긴다
const packs = new Map(); function packOf(i, j) {
  const k = (i >> 2) + '_' + (j >> 2); let p = packs.get(k); if (p) packs.delete(k); else { p = fetch(DIR + 'p/' + k + '.bin?' + C.v).then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }); p.catch(() => packs.delete(k)); }
  packs.set(k, p); if (packs.size > 16) packs.delete(packs.keys().next().value); return p;
}
async function tileText(i, j) { const b = await packOf(i, j), L = new Uint32Array(b, 0, 16), n = (i & 3) + 4 * (j & 3); let o = 64; for (let k = 0; k < n; k++) o += L[k]; return gunzip(new Uint8Array(b, o, L[n])); }
const eras = new Map(); function eraOf(i, j) {
  const k = (i >> 2) + '_' + (j >> 2); let p = eras.get(k); if (p) eras.delete(k); else p = fetch(DIR + 'e/' + k + '.bin?' + C.v).then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }).then(gunzip).then(s => s.split('\n')).catch(() => (eras.delete(k), []));
  eras.set(k, p); if (eras.size > 40) eras.delete(eras.keys().next().value); return p.then(l => l[(i & 3) + 4 * (j & 3)] || '');
}
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const SEAR = window.REGION !== 'daegu', DIR = SEAR ? window.REGION + '/' : 'city/';      // 지역마다 자료 폴더만 다르다
let C, G, W, CARD, CARS15, OX = 0, OY = 0, CUR = null;            // 대구 전체 자료, 길찾기 그래프, 지금 만드는 칸의 원점과 물체 목록
async function load() {
  const files = [[DIR + 'city.json?v=' + ({'city': '690551f1', 'yeosu': '9663d7b4', 'busan': '5b998cd8', 'seoul': '1b9ab76e'}[DIR.split('/')[0]] || ''), { yeosu: 604e3, busan: 1862e3, seoul: 3000e3 }[window.REGION] || 1610e3], ['car2.json?v=932783eb', 1300e3], ['cars.json?v=d6d50842', 2340e3]], total = files.reduce((s, f) => s + f[1], 0); let got = 0;
  const texs = Promise.all(IMG.map(async n => { TX[n] = await image(n); }));
  const data = await Promise.all(files.map(async ([f]) => {
    const r = await fetch(f); if (!r.ok) throw Error(f + ' ' + r.status); if (!r.body) return r.json(); const rd = r.body.getReader(), parts = [];
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; ui.load.querySelector('i').style.width = Math.min(100, got / total * 100) + '%'; }
    return JSON.parse(await new Blob(parts).text());
  }));
  ui.load.querySelector('span').textContent = '재질과 하늘을 불러오는 중'; await texs; return data;
}
const segHash = new Map(), wallHash = new Map(), treeHash = new Map(), fillHash = new Map(), RL = new Map(), nodes = new Map(), tiles = new Map(), CELL = 20;
const key = (x, y) => (Math.floor(x / CELL) + 5000) * 20000 + Math.floor(y / CELL) + 5000, tk = (i, j) => (i + 500) * 2000 + j + 500;
const push = (m, k, v) => { const a = m.get(k); a ? a.push(v) : m.set(k, [v]); };
function prepare([city, cars, cars15]) { CARS15 = cars15;
  CARD = cars; C = city; W = { dest: city.dest }; C.has = new Set(); for (let i = 0; i < C.tiles.length; i += 2) C.has.add(tk(C.tiles[i], C.tiles[i + 1]));
  const I = (s, T) => new T(bytes(s).buffer); G = { nid: I(C.nid, Uint32Array), nx: I(C.nx, Int32Array), ny: I(C.ny, Int32Array), a: I(C.ga, Uint32Array), b: I(C.gb, Uint32Array), id: I(C.gi, Uint32Array), L: I(C.gl, Uint16Array), c: I(C.gc, Uint8Array), v: I(C.gv, Uint8Array), n: I(C.gn, Uint16Array), at: new Map() };
  C.far.H = I(C.far.h, Uint16Array); const N = C.nn, n = G.id.length, head = new Uint32Array(N + 1);
  for (let k = 0; k < n; k++) { G.at.set(G.id[k], k); head[G.nid[G.a[k]] + 1]++; if (!(G.c[k] & 16)) head[G.nid[G.b[k]] + 1]++; } for (let i = 0; i < N; i++) head[i + 1] += head[i];
  const adj = new Uint32Array(head[N]), at = head.slice(); for (let k = 0; k < n; k++) { adj[at[G.nid[G.a[k]]]++] = k * 2; if (!(G.c[k] & 16)) adj[at[G.nid[G.b[k]]]++] = k * 2 + 1; }
  Object.assign(G, { head, adj, D: new Float64Array(N), st: new Uint32Array(N), P: new Array(N), gen: 0 }); C.nid = C.nx = C.ny = C.ga = C.gb = C.gi = C.gl = C.gc = C.gv = C.gn = C.far.h = null;
}
// 아직 불러오지 않은 도로의 요약(길찾기와 큰 지도에 쓴다)
const stubOf = id => { const k = G.at.get(id); if (k == null) return null; const a = G.a[k], b = G.b[k]; return { id, stub: 1, a: G.nid[a], b: G.nid[b], c: G.c[k] & 15, one: G.c[k] >> 4 & 1, L: G.L[k] / 10, lim: G.v[k], name: G.n[k] === 65535 ? '' : C.names[G.n[k]], P: [G.nx[a], G.ny[a], G.nx[b], G.ny[b]] }; };
const roadOf = id => RL.get(id) || stubOf(id);

/* ---------- 칸 불러오기와 비우기 ---------- */
const tdist = (t, x, y) => Math.hypot(Math.max(t.x0 - x, 0, x - t.x0 - TS), Math.max(t.y0 - y, 0, y - t.y0 - TS));
let inflight = 0, routeDirty = false, sigDirty = false, lowDirty = true, nearR = [], jobNow = null, wantT = -9;
function want() {              // 차 앞쪽을 먼저 부른다
  const x = car.x, y = car.y, ax = x + Math.cos(car.a) * car.v * 6, ay = y + Math.sin(car.a) * car.v * 6, need = [], r = Math.ceil(LOWR / TS) + 1, ci = Math.floor(x / TS), cj = Math.floor(y / TS);
  for (const t of tiles.values()) { t.d0 = tdist(t, x, y); t.d = Math.min(t.d0, tdist(t, ax, ay)); if (t.d0 > DROP) drop(t); else if (t.near && t.d0 > NEARR + 200) unnear(t); }
  for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) { const k = tk(i, j); if (tiles.has(k) || !C.has.has(k)) continue; const t = { k, i, j, x0: i * TS, y0: j * TS }; t.d0 = tdist(t, x, y); t.d = Math.min(t.d0, tdist(t, ax, ay)); if (t.d0 < LOWR) need.push(t); }
  need.sort((a, b) => a.d - b.d); for (const t of need) { if (inflight >= 8) break; fetchTile(t); }
  nearR = []; for (const t of tiles.values()) if (t.ok && t.d0 < 420) for (const e of t.R) if (e.c > 0 && e.c < 6 && e.L > 12) nearR.push(e);
}
async function fetchTile(t) {
  tiles.set(t.k, t); inflight++; t.low = []; t.near = null;
  try { const [s, e] = await Promise.all([tileText(t.i, t.j), eraOf(t.i, t.j)]); if (!t.dead) { t.era = e; t.raw = s; } } catch { t.fail = (t.fail || 0) + 1; setTimeout(() => { if (!t.dead) { tiles.delete(t.k); t.dead = true; } }, 1500); }     // 잠시 뒤 다시 부른다
  inflight--;
}
const wipe = l => { for (const m of l) { scene.remove(m); if (m.isInstancedMesh) m.dispose(); if (!m.userData.shared) m.geometry.dispose(); } l.length = 0; };
function unhash(H, l, t) { for (const k of l) { const a = H.get(k); if (!a) continue; const b = a.filter(q => (q.t || q[0].t) !== t); b.length ? H.set(k, b) : H.delete(k); } l.clear(); }
function unnear(t) { if (!t.near) return; wipe(t.near); t.near = null; unhash(treeHash, t.kt, t); unhash(fillHash, t.kf, t); for (const l of t.labels) killLabel(l); t.labels = []; if (t.lowB) t.lowB.visible = true; if (t.sg.length) { for (const a of t.sg) delete a.e.sig[a.d]; t.sg = []; sigDirty = true; } t.nearOk = false; }
function drop(t) {
  t.dead = true; tiles.delete(t.k); unnear(t); wipe(t.low); if (LT === t) LT = null; if (!t.R) return; lowDirty = routeDirty = true;
  unhash(segHash, t.ks, t); unhash(wallHash, t.kw, t); if (t.kp) unhash(parkHash, t.kp, t); for (const e of t.R) { RL.delete(e.id); for (const n of [e.a, e.b]) { const a = nodes.get(n)?.filter(q => q.e !== e); a?.length ? nodes.set(n, a) : nodes.delete(n); } }
}
const around = (t, f) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = tk(t.i + a, t.j + b); if (C.has.has(k) && !f(tiles.get(k))) return false; } return true; };
// 일을 잘게 나눠 화면 사이사이에 한다. 가까운 칸부터 자료 등록, 간단한 모습, 자세한 모습 순서
function pick() {
  let b = null, bs = 1e9, f = null; for (const t of tiles.values()) { let s, g; if (t.raw) { s = t.d; g = reg; } else if (t.ok && !t.lowOk) { s = t.d + 250; g = lowJob; } else if (t.lowOk && !t.near && t.d < NEARR && around(t, q => q?.ok)) { s = t.d + 100; g = nearJob; } else continue; if (s < bs) { bs = s; b = t; f = g; } }
  if (!b && BMS === 0 && Math.hypot(car.x + 200, car.y) < 1700 && [-2, -1, 0].every(i => [-1, 0, 1].every(j => tiles.get(tk(i, j))?.ok))) { BMS = 1; return { t: { x0: 0, y0: 0 }, g: bongmu(), out: BMG }; }
  return b && { t: b, g: f(b), out: null };
}
function pump(ms) {
  const t0 = performance.now(); let n = 0;
  do { if (!jobNow && !(jobNow = pick())) break; const j = jobNow; OX = j.t.x0; OY = j.t.y0; let r; CUR = j; try { r = j.t.dead ? { done: true } : j.g.next(); } catch (e) { console.error(e); r = { done: true }; if (j.t.near) j.t.nearOk = true; else j.t.lowOk = true; } finally { CUR = null; OX = OY = 0; } if (r.done) { if (j.t.dead) { j.out && wipe(j.out); if (j.tmp) wipe(j.tmp); } jobNow = null; } n++; } while (performance.now() - t0 < ms);
  return n;
}
function add(m, far) { m.matrixAutoUpdate = false; m.updateMatrix(); m.updateMatrixWorld(true); if (far) m.userData.far = far; scene.add(m); if (CUR) { CUR.out ||= []; CUR.out.push(m); m.visible = false; } return m; }
const show = l => { for (const m of l) m.visible = true; };
const near2 = (x, y, r) => { for (const t of tiles.values()) if (tdist(t, x, y) < r && !t.nearOk) return false; const i = Math.floor(x / TS), j = Math.floor(y / TS); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = tk(i + a, j + b); if (C.has.has(k) && !tiles.has(k) && tdist({ x0: (i + a) * TS, y0: (j + b) * TS }, x, y) < r) return false; } return true; };

function* reg(t) {               // 도로, 벽, 지형을 등록한다
  const d = t.d_ = JSON.parse(t.raw), { x0, y0 } = t, N = d.n || []; t.raw = null; yield;
  for (let h = d.h, k = 1; k < 1849; k++) h[k] += k < 43 ? h[k - 1] : k % 43 ? h[k - 1] + h[k - 43] - h[k - 44] : h[k - 43];      // 이웃과의 차이로 적힌 높이를 되돌린다
  t.H = Float32Array.from(d.h, v => v / 50 + d.o); t.C = Uint8Array.from(d.c, c => c.charCodeAt(0) - 48); d.h = d.c = null; t.ks = new Set(); t.kw = new Set(); t.kt = new Set(); t.kf = new Set(); t.labels = []; t.sg = []; t.R = [];
  const P3 = q => { const o = new Array(q.length); for (let i = 0; i < q.length; i += 3) { o[i] = x0 + q[i] / 10; o[i + 1] = y0 + q[i + 1] / 10; o[i + 2] = q[i + 2] / 100; } return o; }, P2 = q => q.map((v, i) => (i % 2 ? y0 : x0) + v / 10); t.P3 = P3; t.P2 = P2; let c = 0;
  for (const r of d.r || []) {
    const p = P3(r[10]), n = p.length / 3, s = new Float32Array(n); for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2]);
    const e = { id: r[0], a: r[1], b: r[2], c: r[3], one: r[4], w: r[5], lim: r[6], limReal: r[7], link: r[8], name: r[9] < 0 ? '' : N[r[9]], p, n, s, L: s[n - 1], el: r[11], dp: r[12], f: r[13], bk: r[14], tf: r[15], tb: r[16], src: r[17], t0: (r[18] || 0) / 10, t1: (r[19] || 0) / 10, sig: {}, t }; t.R.push(e);
    for (let i = 0; i < n - 1; i++) { const h = e.w / 2 + 3, u0 = Math.floor((Math.min(p[i * 3], p[i * 3 + 3]) - h) / CELL), u1 = Math.floor((Math.max(p[i * 3], p[i * 3 + 3]) + h) / CELL), v0 = Math.floor((Math.min(p[i * 3 + 1], p[i * 3 + 4]) - h) / CELL), v1 = Math.floor((Math.max(p[i * 3 + 1], p[i * 3 + 4]) + h) / CELL); for (let x = u0; x <= u1; x++) for (let y = v0; y <= v1; y++) { const k = (x + 5000) * 20000 + y + 5000; push(segHash, k, [e, i]); t.ks.add(k); } }
    if (++c % 60 === 0) yield;
  }
  for (const e of t.R) { RL.set(e.id, e); push(nodes, e.a, { e, d: 1 }); push(nodes, e.b, { e, d: -1 }); } yield;
  t.B = (d.b || []).map(b => [b[0], b[1], b[2], b[3], b[4], b[5] < 0 ? '' : N[b[5]], P2(b[6]), b[7]]); if (t.era && t.era.length === t.B.length * 6) t.B.forEach((b, i) => { const k = t.era.charCodeAt(i * 6 + 5) - 35; if (k >= 0) b.rc = SATROOF[k > 57 ? k - 1 : k]; skin(b, t.era.substr(i * 6, 5)); }); t.era = null; d.b = d.r = null; c = 0;
  for (const b of t.B) { const q = b[6], n = q.length; for (let i = 0; i < n; i += 2) wallIn([q[i], q[i + 1], q[(i + 2) % n], q[(i + 3) % n], b[4], b[4] + b[2], b, i / 2], t); if (++c % 60 === 0) yield; }
  for (const b of t.B) if (aptOf(b)) { const q = b[6]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < q.length; i += 2) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); y0 = Math.min(y0, q[i + 1]); y1 = Math.max(y1, q[i + 1]); }      // 아파트 단지 둘레는 풀밭
    for (let j = Math.max(0, Math.ceil((y0 - 15 - t.y0) / 12.5)); j <= Math.min(40, (y1 + 15 - t.y0) / 12.5); j++) for (let i = Math.max(0, Math.ceil((x0 - 15 - t.x0) / 12.5)); i <= Math.min(40, (x1 + 15 - t.x0) / 12.5); i++) { const k = j * 41 + i; const X = t.x0 + i * 12.5, Y = t.y0 + j * 12.5, Z = terr(X, Y); if ((t.C[k] & 7) === 4 && !(t.C[k] & 8) && ![[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].some(([u, v]) => inRoad(X + u, Y + v, Z, null))) { t.C[k] = 2; (t.gr ||= []).push(k); } } }
  t.ok = true; routeDirty = lowDirty = true;
}
function wallIn(s, t) { if (t) s.t = t; const seen = new Set(), k = Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / 8) + 1; for (let j = 0; j <= k; j++) for (const [ox, oy] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { const kk = key(lerp(s[0], s[2], j / k) + ox, lerp(s[1], s[3], j / k) + oy); if (!seen.has(kk)) { seen.add(kk); push(wallHash, kk, s); if (t) t.kw.add(kk); } } }
function* lowJob(t) {
  const out = CUR.out = t.low; yield* terrainOf(t); yield* asphaltOf(t); yield* lowBuild(t); if (t.dead) return; show(out); if (t.lowB && t.near) t.lowB.visible = false; t.lowOk = true; lowDirty = true;
}
function* nearJob(t) {
  const out = CUR.out = t.near = []; yield* roadsOf(t); yield* buildingsOf(t); for (const [x, y, R, k] of ROTARY) if (x >= t.x0 && x < t.x0 + TS && y >= t.y0 && y < t.y0 + TS) rotary(x, y, R, t, k); for (const c of NET) if (c.x >= t.x0 && c.x < t.x0 + TS && c.y >= t.y0 && c.y < t.y0 + TS) golf(c); tents(t); for (const o of OVERP) if (o.a[0] >= t.x0 && o.a[0] < t.x0 + TS && o.a[1] >= t.y0 && o.a[1] < t.y0 + TS) overpass(o); yield* parkOf(t); parkAt[0] = 1e9; yield* treesOf(t); yield* polesOf(t); yield* thingsOf(t); mapOf(t); if (t.dead || t.near !== out) return;
  show(out); if (t.lowB) t.lowB.visible = false; t.nearOk = true;
}

// 지형 높이: 화면에 그리는 삼각형과 같은 분할로 보간. 불러오지 않은 곳은 250m 간격의 먼 지형
let LT = null; const tileAt = (x, y) => { if (LT && x >= LT.x0 && x < LT.x0 + TS && y >= LT.y0 && y < LT.y0 + TS) return LT; const t = tiles.get(tk(Math.floor(x / TS), Math.floor(y / TS))); return t?.H ? LT = t : null; };
function farH(x, y) { const f = C.far, u = clamp((x - f.x0) / f.g, 0, f.nx - 1.001), v = clamp((y - f.y0) / f.g, 0, f.ny - 1.001), i = u | 0, j = v | 0, k = j * f.nx + i, H = f.H; return lerp(lerp(H[k], H[k + 1], u - i), lerp(H[k + f.nx], H[k + f.nx + 1], u - i), v - j); }
function terr(x, y) {
  const t = tileAt(x, y); if (!t) return farH(x, y); const H = t.H, fx = (x - t.x0) / 12.5, fy = (y - t.y0) / 12.5, i = Math.min(39, fx | 0), j = Math.min(39, fy | 0), u = fx - i, v = fy - j, k = (j + 1) * 43 + i + 1, a = H[k], b = H[k + 1], c = H[k + 43], d = H[k + 44];
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
const isWater = (x, y) => { const t = tileAt(x, y); return t ? t.C[Math.round((y - t.y0) / 12.5) * 41 + Math.round((x - t.x0) / 12.5)] & 8 : 0; };
const hit = { e: null, i: 0, t: 0, d: 0, z: 0, s: 0 };
// 그 자리에서 달릴 도로. 넓은 길 안에 가려진 길 끝은 빼고, 겹친 노면은 눈에 보이는 가장 위의 높이를 쓴다
function roadAt(x, y, z, pad = .4) {
  let best = 1e9, top = -1e9; hit.e = null;
  for (const [e, i] of segHash.get(key(x, y)) || []) {
    const p = e.p, k = i * 3, dx = p[k + 3] - p[k], dy = p[k + 4] - p[k + 1], t = clamp(((x - p[k]) * dx + (y - p[k + 1]) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1);
    const d = Math.hypot(x - p[k] - t * dx, y - p[k + 1] - t * dy), o = d - e.w / 2; if (o > pad) continue;
    const h = lerp(p[k + 2], p[k + 5], t); if (Math.abs(h - z) > 2.6) continue;
    const s = lerp(e.s[i], e.s[i + 1], t); if (s < e.t0 || s > e.L - e.t1) continue;
    if (o < 0 && t > 0 && t < 1 && h > top && h - z < 1.3) top = h;
    const score = o + e.c * .05 + Math.max(0, Math.abs(h - z) - .4) * 40;      // 높이가 다른 길이 겹치면 지금 달리는 높이의 길을 고른다
    if (score < best) { best = score; hit.e = e; hit.i = i; hit.t = t; hit.d = d; hit.z = h; hit.s = s; }
  }
  if (hit.e && top > hit.z && top - hit.z < 1.3) hit.z = top;
  return hit.e;
}
function fillIn(f, t) { f.t = t; const X = [f[0], f[3], f[6]], Y = [f[1], f[4], f[7]], c = v => Math.floor(v / CELL); for (let i = c(Math.min(...X)); i <= c(Math.max(...X)); i++) for (let j = c(Math.min(...Y)); j <= c(Math.max(...Y)); j++) { const k = key((i + .5) * CELL, (j + .5) * CELL); push(fillHash, k, f); t.kf.add(k); } }
// 모퉁이를 채운 노면(삼각형)의 높이
function fillAt(x, y, z) {
  let b = null; for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of fillHash.get(key(x, y)) || []) {
    const D = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(D) < 1e-6) continue; const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / D, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / D; if (u < -.02 || v < -.02 || u + v > 1.02) continue;
    const h = u * az + v * bz + (1 - u - v) * cz; if (Math.abs(h - z) < 1.6 && (b === null || h > b)) b = h; }
  return b;
}
function nearestRoad(x, y, ok = () => true) {
  let best = 1e18, r = null;
  for (const e of RL.values()) if (ok(e)) for (let i = 0; i < e.n - 1; i++) {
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
// 차로: 진행 방향 차로 수 f, 반대 방향 b, 차로 폭 lw, 중앙선 위치 mid(도로 중심에서 오른쪽이 +)
function lanes(e) {
  if (e.ln) return e.ln; let f = e.f, b = e.bk, sh = e.c === 0 && !e.link ? 1.6 : .45; const h = e.w / 2, park = parkEdge(e);
  if (!f && !b) { sh = 0; if (e.one) f = Math.max(1, Math.floor(e.w / 3.05)); else f = b = e.w >= 9 ? Math.max(1, Math.floor((h - park) / 2.8)) : 1; }
  const lw = (e.w - 2 * sh - 2 * park) / (f + b), x0 = -h + sh + park; return e.ln = { f, b, lw, x0, mid: x0 + b * lw };
}
const laneLat = (e, d, i) => { const l = lanes(e), n = d > 0 ? l.f : l.b; i = Math.min(i, Math.max(0, n - 1)); return d > 0 ? l.mid + l.lw * (i + .5) : l.lw * (i + .5) - l.mid; };      // 1차로가 i=0
const laneMid = (e, d = 1) => { const l = lanes(e); return laneLat(e, d, (d > 0 ? l.f : l.b) >> 1); };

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
function freeArray() { this.array = null; }
// 정점은 칸의 원점을 빼고 담는다. 멀리 가도 소수점이 떨리지 않는다. uv: 무늬가 지도 좌표를 따르면 정수만큼 빼서 무늬를 잇는다
class Geo {
  constructor(uv = 0) { this.p = []; this.c = []; this.u = []; this.n = []; this.i = []; this.k = []; this.ox = OX; this.oy = OY; this.U = uv === 1 ? Math.round(OX / 6) : uv === 2 ? Math.round((OX + OY) / 6) : 0; this.V = uv === 1 ? Math.round(OY / 6) : 0; }
  v(x, y, z, r, g, b, u = 0, v = 0, nx = 0, ny = 0, nz = 1) { this.p.push(x - this.ox, z, this.oy - y); this.c.push(r, g, b); this.u.push(u - this.U, v - this.V); this.n.push(nx, nz, -ny); return this.p.length / 3 - 1; }
  q(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  mesh(mat, o = {}) {
    if (!this.i.length) return; const g = new THREE.BufferGeometry(), A = (n, a, s) => { const b = new THREE.Float32BufferAttribute(a, s); g.setAttribute(n, b); return b; }, l = [A('position', this.p, 3), A('color', this.c, 3), A('uv', this.u, 2), A('normal', this.n, 3)];
    if (this.k.length) l.push(A('k', this.k, this.k.length / (this.p.length / 3))); g.setIndex(this.i); l.push(g.index); g.computeBoundingSphere(); for (const b of l) b.onUpload(freeArray);        // 그래픽 메모리에 올린 뒤에는 사본을 버린다
    const m = new THREE.Mesh(g, mat); m.castShadow = !!o.cast; m.receiveShadow = o.recv !== false; m.position.set(this.ox, 0, -this.oy); return add(m, o.far);
  }
}
const _m = new THREE.Matrix4();
function inst(geo, mat, l, o = {}) {      // 같은 모양을 여러 개. l은 지도 좌표의 행렬
  if (!l.length) return; const m = new THREE.InstancedMesh(geo, mat, l.length); l.forEach((q, i) => { _m.copy(q); _m.elements[12] -= OX; _m.elements[14] += OY; m.setMatrixAt(i, _m); }); m.computeBoundingSphere(); if (o.pad) m.boundingSphere.radius += o.pad; m.castShadow = !!o.cast; m.receiveShadow = o.recv !== false; m.userData.shared = 1; m.position.set(OX, 0, -OY); return add(m, o.far);
}
const col = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const ANI = Math.min(8, renderer.capabilities.getMaxAnisotropy());
function tex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANI; return t; }
const TT = (n, srgb = true) => { const t = TX[n]; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANI; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, metalness: 0, ...o });
const NOISE = 'float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}\n';
function inject(m, { vert = '', head = '', body = '', color = true, uni = {}, end = '' }) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;' + head.replaceAll('/*v*/', '')).replace('#include <fog_vertex>', '#include <fog_vertex>\n{vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvec3 mo=modelMatrix[3].xyz;wp=mat3(modelMatrix)*q.xyz+vec3(mo.x-4000.*floor(mo.x/4000.+.5),mo.y,mo.z-4000.*floor(mo.z/4000.+.5));}' + vert);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;' + NOISE + head.replace(/attribute[^;]+;/g, '')).replace(color ? '#include <color_fragment>' : '#include <map_fragment>', body).replace('#include <dithering_fragment>', '#include <dithering_fragment>' + end);
  }; m.customProgramCacheKey = () => body + vert + end; return m;
}
function noiseTex(a, b) { return tex(256, 256, (g, w, h) => { const d = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = a + (b - a) * Math.random(); d.data.set([v, v, v, 255], i * 4); } g.putImageData(d, 0, 0); }); }
const unsky = v => { const q = Math.min(.985, Math.pow(v, 2.2)); return q / (1 - q); };
let waterTex;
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

/* 땅 */
const PORT = { value: Array.from({ length: 18 }, () => new THREE.Vector4(0, -9999, 0, 0)) }, portals = [];      // 가까운 터널 입구 6곳. 그 자리의 산비탈을 뚫는다
const CUT = 'for(int i=0;i<6;i++){vec4 a=pr[i*3],b=pr[i*3+1];vec2 d=wp.xz-a.xy;d-=4000.*floor(d/4000.+.5);float f=dot(d,b.xy);if(f>-3.&&f<b.z&&abs(dot(d,vec2(-b.y,b.x)))<b.w&&wp.y<a.z+a.w*f+6.1)discard;}';
let landMat, townMat, waterMat, farMat; const LANDW = [[0, 1, 0, 0], [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [0, .4, .6, 0], [0, 0, 0, 0]];
function landKit() {
  const u = { tg: { value: TT('grass') }, tc: { value: TT('canopy') }, ts: { value: TT('soil') }, tk: { value: TT('concrete') }, ta: { value: TT('asphalt') }, pr: PORT };
  const mk = (tw, cut) => inject(std({ roughness: 1, envMapIntensity: .75 }), { uni: u, head: 'attribute vec4 k;varying vec4 vk;/*v*/uniform sampler2D tg,tc,ts,tk,ta;uniform vec4 pr[18];', vert: 'vk=k;', body: `
    ${CUT}vec2 p=wp.xz;float far=smoothstep(60.,320.,length(vViewPosition)),n1=vn(p*.045),n2=vn(p*.21),n3=vn(p*.9);
    vec3 g=texture2D(tg,p/4.3).rgb,g2=texture2D(tg,p/31.).rgb;g=mix(g,g2,.35+.35*far)*mix(vec3(.85,1.,.7),vec3(1.35,1.2,.75),n1)*1.25;
    vec3 so=texture2D(ts,p/3.7).rgb,cr=mix(so*1.25,g*1.1,smoothstep(.35,.7,vn(p*vec2(.05,.35))));
    vec3 fo=mix(mix(so*.75,g*.6,n2),texture2D(tc,p/62.).rgb*1.05,far);
    vec3 co=texture2D(tk,p/9.).rgb*mix(.72,.95,n1),as=texture2D(ta,p/6.).rgb*.95,ur=mix(co*vec3(.80,.77,.71),as*1.08,smoothstep(.36,.44,vn(p*.028+7.)));float tw=${tw};ur=mix(ur,mix(so,g,.6),smoothstep(.55,.66,n2*.6+n1*.4)*(1.-tw));ur=mix(ur,mix(as*1.12,co*.95,smoothstep(.45,.55,vn(p*.02+3.))*.6),tw*.85);
    vec4 w=vk+(n3-.5)*.35*step(.02,vk)*step(vk,vec4(.98));w=max(w,0.);w=pow(w,vec4(2.5));w/=dot(w,vec4(1.))+1e-4;
    diffuseColor.rgb=mix(fo*w.x+g*w.y+cr*w.z+ur*w.w,vec3(.60,.49,.33)*(.86+.2*n1+.12*n3)*(.8+.6*so.g),smoothstep(.25,.65,1.-dot(vk,vec4(1.))));diffuseColor.rgb*=vColor;` + cut });
  landMat = mk('0.', ''); townMat = mk('step(-760.,p.x)*step(p.x,160.)*step(-620.,p.y)*step(p.y,480.)', hole);
  farMat = inject(std({ roughness: 1, envMapIntensity: .7 }), { uni: u, head: 'uniform sampler2D tg,tc,ts,tk,ta;', body: `vec2 p=wp.xz;float n=vn(p*.012),b=step(.5,vn(p*.035))*.5+vn(p*.05)*.5;vec3 fo=mix(texture2D(tc,p/150.).rgb,texture2D(tc,p/610.).rgb,.5)*mix(.8,1.15,n);
    vec3 ci=mix(vec3(.2,.2,.19),vec3(.42,.41,.38),b)*mix(.8,1.1,n);ci=mix(ci,texture2D(tg,p/90.).rgb,smoothstep(.55,.7,vn(p*.004)));diffuseColor.rgb=mix(ci,fo,smoothstep(.15,.5,vColor.r+(n-.5)*.4));` });
  waterTex = TT('water_n', false); waterTex.repeat.set(1, 1); waterMat = new THREE.MeshStandardMaterial({ color: '#1d3a3c', roughness: .07, metalness: .05, normalMap: waterTex, normalScale: new THREE.Vector2(.32, .32), envMapIntensity: 1.35, transparent: true, opacity: .94 });
}
function* terrainOf(t) {
  const m = new Geo(), H = t.H, { x0, y0 } = t, G = t.d_.g, S64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_', K = G && Array.from({ length: 441 }, (_, i) => { const v = S64.indexOf(G[i * 2]) << 6 | S64.indexOf(G[i * 2 + 1]); return [v >> 8, v >> 4 & 15, v & 15].map(a => .5 + a * .09); }), one = [1, 1, 1];
  const tone = K ? (i, j) => { const a = i >> 1, b = j >> 1, c = i & 1, d = j & 1, p = K[b * 21 + a], q = K[b * 21 + a + c], r = K[(b + d) * 21 + a], s = K[(b + d) * 21 + a + c]; return [0, 1, 2].map(n => (p[n] + q[n] + r[n] + s[n]) / 4); } : () => one;
  for (let j = 0; j <= 40; j++) for (let i = 0; i <= 40; i++) { const h = (j + 1) * 43 + i + 1, c = t.C[j * 41 + i], f = c & 8 && (c & 7) < 6 ? .5 : 1, a = H[h - 1] - H[h + 1], b = H[h - 43] - H[h + 43], l = Math.hypot(a, b, 25); const w = tone(i, j); m.v(x0 + i * 12.5, y0 + j * 12.5, H[h], f * w[0], f * w[1], f * w[2], 0, 0, a / l, b / l, 25 / l); m.k.push(...LANDW[c & 8 && (c & 7) < 6 ? 5 : c & 7]); }
  for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) { const a = j * 41 + i, b = a + 1, c = a + 41, d = c + 1; m.i.push(a, b, c, b, d, c); }
  m.mesh(x0 >= -1000 && x0 <= 500 && y0 >= -1000 && y0 <= 1000 ? townMat : landMat); yield;
  const g = new Geo(1); for (const [r3, holes] of t.d_.w || []) {
    const r = t.P3(r3), hs = holes.map(h => { const q = t.P2(h), a = []; for (let i = 0; i < q.length; i += 2) a.push(new THREE.Vector2(q[i], q[i + 1])); return a; }), o = [], k = g.p.length / 3; let zz = 1e9; for (let i = 0; i < r.length; i += 3) { o.push(new THREE.Vector2(r[i], r[i + 1])); zz = Math.min(zz, r[i + 2]); g.v(r[i], r[i + 1], r[i + 2], 1, 1, 1, r[i] / 14, r[i + 1] / 14); }
    for (const h of hs) for (const q of h) g.v(q.x, q.y, zz, 1, 1, 1, q.x / 14, q.y / 14); for (const f of THREE.ShapeUtils.triangulateShape(o, hs)) g.i.push(...f.map(v => v + k));
  } g.mesh(waterMat, { recv: false }); yield;
}
// 먼 산과 도시 윤곽: 차 둘레로 옮겨 다니는 거친 지형과 높은 건물 상자
let farMesh = [], farT = -99, farAt = [1e9, 0], skyMesh;
function farLand() {
  if (!lowDirty && Math.hypot(car.x - farAt[0], car.y - farAt[1]) < 700 || T - farT < 1 && farMesh.length) return; lowDirty = false; farT = T; farAt = [car.x, car.y]; for (const m of farMesh) { scene.remove(m); m.geometry.dispose(); } farMesh = [];
  const low = (i, j) => tiles.get(tk(i, j))?.lowOk, S1 = 1000, cx = Math.round(car.x / S1) * S1, cy = Math.round(car.y / S1) * S1, slope = (x, y, s) => { const a = farH(x - s, y) - farH(x + s, y), b = farH(x, y - s) - farH(x, y + s), l = Math.hypot(a, b, 2 * s); return [a / l, b / l, 2 * s / l]; }, o = [OX, OY]; OX = cx; OY = cy;
  for (const [g, r, inn] of [[250, 6000, 0], [1000, 14000, 5000]]) { const m = new Geo(), wa = new Geo(1), sea = C.sea ? (x, y) => { const k = wa.p.length / 3, a = g / 2; for (const [u, v] of [[-a, -a], [a, -a], [a, a], [-a, a]]) wa.v(x + u, y + v, .4, 1, 1, 1, (x + u) / 14, (y + v) / 14); wa.i.push(k, k + 1, k + 2, k, k + 2, k + 3); } : null, n = r * 2 / g; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = cx - r + i * g, y = cy - r + j * g; let z = farH(x, y); const lo = clamp((z - (C.sea ? 12 : 75)) / (C.sea ? 25 : 60), 0, 1); z -= C.sea && z <= 1 ? 14 : 3; m.v(x, y, z, lo, lo, lo, 0, 0, ...slope(x, y, g)); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, x = cx - r + (i + .5) * g, y = cy - r + (j + .5) * g; if (inn ? Math.max(Math.abs(x - cx), Math.abs(y - cy)) < 6000 : low(Math.floor(x / TS), Math.floor(y / TS))) continue; if (sea) { const h = [farH(x - g / 2, y - g / 2), farH(x + g / 2, y - g / 2), farH(x - g / 2, y + g / 2), farH(x + g / 2, y + g / 2)]; if (Math.min(...h) <= 1) sea(x, y); if (Math.max(...h) <= 1) continue; } m.i.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); } const q = m.mesh(farMat, { recv: false }); q.renderOrder = inn ? 1 : 0; farMesh.push(q); if (wa.i.length) farMesh.push(wa.mesh(waterMat, { recv: false })); }
  [OX, OY] = o;
  if (!skyMesh) { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, 0); skyMesh = new THREE.InstancedMesh(g, stripeMat(false), 3200); skyMesh.frustumCulled = false; skyMesh.matrixAutoUpdate = false; scene.add(skyMesh); for (let i = 0; i < 3200; i++) skyMesh.setColorAt(i, new THREE.Color(1, 1, 1)); }
  const q = C.tall, l = []; for (let i = 0; i < q.length; i += 8) { const d = Math.hypot(q[i] - car.x, q[i + 1] - car.y); if (d < 7000 && !low(Math.floor(q[i] / TS), Math.floor(q[i + 1] / TS))) l.push([d, i]); } if (l.length > 3200) l.sort((a, b) => a[0] - b[0]); let n = 0; const c = new THREE.Color();
  for (const [, i] of l.slice(0, 3200)) { const m = T3(q[i] - cx, q[i + 2] - 2, cy - q[i + 1], q[i + 3], q[i + 5] + 2, q[i + 4], 0, q[i + 6] / 100); skyMesh.setMatrixAt(n, m); const v = .55 + .3 * rand(i); skyMesh.setColorAt(n++, q[i + 7] ? c.setRGB(v * .8, v * .85, v * .9) : c.setRGB(v, v * .97, v * .9)); }
  skyMesh.count = n; skyMesh.position.set(cx, 0, -cy); skyMesh.updateMatrix(); skyMesh.updateMatrixWorld(true); skyMesh.instanceMatrix.needsUpdate = skyMesh.instanceColor.needsUpdate = true;
}
const stripeMat = vc => inject(new THREE.MeshLambertMaterial({ vertexColors: vc }), { body: '#include <color_fragment>\nif(abs(vNormal.y)<9.){float a=wp.y/3.,h=(wp.x+wp.z*.83)/3.4,k=1.-smoothstep(900.,2600.,length(vViewPosition));float w=smoothstep(.3,.36,fract(a))*(1.-smoothstep(.8,.86,fract(a)))*step(.35,fract(h));diffuseColor.rgb*=1.-w*.38*k*(1.-vk2);}totalEmissiveRadiance+=diffuseColor.rgb*vec3(.22,.25,.30);', head: 'varying float vk2;', vert: 'vk2=step(.7,abs(normal.y));' });
const ROOFS = [['#517d67', '#466f5d', '#5d8c74', '#4c7a5e', '#5f8f72', '#517d67', '#48796a', '#8f8a80', '#a39c92', '#7a746c', '#9b9c98', '#b5b0a6', '#dcdad4', '#eceae4', '#5a8fc0', '#6f665e'], ['#8f918f', '#a9a8a2', '#7d8a80', '#b0aca2'], ['#5b8fc4', '#a9b8c4', '#c9cdd0', '#8b9298', '#5f8a78', '#4a7fb8', '#d8dcde', '#93857a']], RC = new Map();
if (window.REGION === 'yeosu') ROOFS[0] = ['#6b5a4e', '#5c5049', '#77685b', '#55575a', '#8a8279', '#4f7a63', '#3f7a63', '#7c7a76', '#4a628a', '#665246', '#3f8a68', '#9b968c'];
const SATROOF = '3234323348324440363c444840513443553f5848374f4b4450593f4a55515a544d6454445860495c5e557b473e675a52545e646d634965675364625d444c878253476f635a7b5e536b6d5e6668695f75685c627c786d57706a657a695f935c4e7874636d766c78706b6b71798e655986716454619c7878737f776d6c84756a6d8e7a83769a7062847c75757b858e7b6da96754768e7e84837f6471a58d8378747a9c7f84909f8271b076668e8983819584988b7e8d8e8e717fb48288a3999289ab917e8ca291969696d37659c387707f8ebaa49b919098ac9f9f9dbe9f88b2a79ba6a9a78d9ec6e78b68a1aabbb5b1ace7a07b9cb1d6bcbbb9d8b79db6c3d7cec7c1dad7d3ecebea'.match(/.{6}/g).map(h => '#' + h);
const rgb = h => { let c = RC.get(h); if (!c) RC.set(h, c = col(h)); return c; }, roofOf = b => { const lk = b[7]; if (lk && lk[5]) return rgb(lk[5]); if (b.rc) return rgb(b.rc); const l = ROOFS[b[1] === 0 ? 1 : b[1] === 3 ? 2 : 0]; return rgb(l[Math.floor(rand(Math.round(b[6][0] * 7.3 + b[6][1] * 3.1) % 99991 + 9) * l.length)]); };
// 비닐하우스: 네 꼭짓점의 첫 변을 따라 둥근 지붕을 여러 줄 세운다
function vinyl(g, r, z, h, c) {
  const [ax, ay, bx, by, cx, cy, dx, dy] = r, L = Math.hypot(bx - ax, by - ay) || 1, n = Math.max(1, Math.round(L / 6.5)), S = 7, sx = (bx - ax) / L, sy = (by - ay) / L, ccw = sx * (dy - ay) - sy * (dx - ax) > 0, e = 1.3;
  const at = (s, t) => [lerp(lerp(ax, bx, s), lerp(dx, cx, s), t), lerp(lerp(ay, by, s), lerp(dy, cy, s), t)], quad = (...v) => ccw ? g.q(...v) : g.q(v[1], v[0], v[3], v[2]);
  for (let i = 0; i < n; i++) {
    const v = .88 + .2 * rand(ax + i * 3.7), C = c.map(q => q * v), P = [[i / n, 0, -1, 0]]; for (let k = 0; k <= S; k++) { const a = Math.PI * k / S; P.push([(i + (1 - Math.cos(a)) / 2) / n, e + (h - e) * Math.sin(a), -Math.cos(a), Math.sin(a)]); } P.push([(i + 1) / n, 0, 1, 0]);
    const ring = t => P.map(([s, y, o, u]) => { const [x, w] = at(s, t); return g.v(x, w, z + y, ...C, t * 8, s * n, sx * o, sy * o, u); }), A = ring(0), B = ring(1); for (let k = 0; k < P.length - 1; k++) quad(A[k], A[k + 1], B[k + 1], B[k]);
    for (const t of [0, 1]) { const f = t ? 1 : -1, nx = (ccw ? -sy : sy) * f, ny = (ccw ? sx : -sx) * f, E = P.map(([s, y]) => { const [x, w] = at(s, t); return g.v(x, w, z + y, ...C.map(q => q * .7), s * n, y / 4, nx, ny, 0); }); for (let k = 1; k < E.length - 1; k++) (t > 0) === ccw ? g.i.push(E[0], E[k], E[k + 1]) : g.i.push(E[0], E[k + 1], E[k]); }
  }
}
const LOWC = [[.8, .77, .7], [.62, .65, .67], [.62, .5, .4], [.6, .64, .66]];
let lowMat; function* lowBuild(t) {
  lowMat ||= stripeMat(true); const g = new Geo(); let c = 0;
  for (const b of t.B) { dress(b); const [, st, ht, fl, z, , r, lk] = b; if (lk && lk[0] === 'LM') continue; const n = r.length / 2, top = z + ht, id = r[0] * 1.3 + r[1] * .7, v = .8 + .35 * rand(id), C0 = lk && lk[2] ? rgb(lk[2]).map(q => q * .85) : (LOWC[st] || LOWC[2]).map(q => q * v), o = [];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, x = r[i * 2], y = r[i * 2 + 1], X = r[j * 2], Y = r[j * 2 + 1], l = Math.hypot(X - x, Y - y); o.push(new THREE.Vector2(x, y)); if (l < .3) continue; const nx = (Y - y) / l, ny = (x - X) / l; g.q(g.v(x, y, z, ...C0, 0, 0, nx, ny, 0), g.v(X, Y, z, ...C0, 0, 0, nx, ny, 0), g.v(X, Y, top, ...C0, 0, 0, nx, ny, 0), g.v(x, y, top, ...C0, 0, 0, nx, ny, 0)); }
    const k = g.p.length / 3, R0 = roofOf(b); for (const q of o) g.v(q.x, q.y, top, ...R0); for (const f of THREE.ShapeUtils.triangulateShape(o, [])) g.i.push(...f.map(q => q + k)); if (++c % 50 === 0) yield; }
  t.lowB = g.mesh(lowMat, { recv: false }) || null; yield;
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
const isJ = k => nodes.get(k)?.length > 2;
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
const asp = [.62, .6, .62, .64, .7, .8, .86, .95, .92].map(v => [v, v, v]), white = [.8, .8, .78], yel = [.78, .5, .08], conc = [.8, .79, .76], isWalk = e => e.c >= 2 && e.c <= 5 && !e.link && !isUnder(e) && !crossing(e);
let RM; function roadKit() {
  const off = (n, o) => std({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 4, ...o }), V2 = v => new THREE.Vector2(v, v), D = THREE.DoubleSide;
  const road = inject(off(2, { map: TT('asphalt'), normalMap: TT('asphalt_n', false), normalScale: V2(.8), roughness: .88 }), { body: '\n#undef DOUBLE_SIDED\nfloat a1=vn(wp.xz*.06),a2=vn(wp.xz*.35);diffuseColor.rgb*=vColor*mix(.93,1.05,a1)*mix(.96,1.04,a2);float pt=smoothstep(.79,.8,vn(floor(wp.xz*.11)+.5));diffuseColor.rgb*=1.-.07*pt;' });
  const paint = inject(off(3, { transparent: true, roughness: .7 }), { body: 'diffuseColor.rgb*=vColor*mix(.8,1.,vn(wp.xz*.5));diffuseColor.a=.93-.55*smoothstep(.55,.9,vn(wp.xz*9.)*.6+vn(wp.xz*1.3)*.5);' });
  RM = { road, paint, walk: std({ side: D, map: TT('paver'), normalMap: TT('paver_n', false), normalScale: V2(.7) }), path: off(1, { map: TT('soil') }), pathB: off(1, { map: TT('concrete') }), conc: std({ side: D, map: TT('concrete') }), grass: std({ side: D, map: TT('grass') }), lamp: std({ side: D, emissive: '#ffe9bd', emissiveIntensity: 2.6 }), tube: std({ side: D, roughness: .55, map: TT('concrete'), emissive: '#5a5140', emissiveIntensity: .55 }), pillar: new THREE.MeshStandardMaterial({ map: TT('concrete'), roughness: .95 }), box: new THREE.BoxGeometry(1, 1, 1) };
}
function* asphaltOf(t) {
  const a = new Geo(1); let c = 0; for (const e of t.R) { ribbon(a, e, -e.w / 2, e.w / 2, .06, asp[e.c], e.t0, e.L - e.t1); if (++c % 60 === 0) yield; } a.mesh(RM.road); yield;
  inst(RM.box, RM.pillar, (t.d_.l || []).map(([x, y, a, b, w]) => { const k = Math.min(2.2, w * .3); return new THREE.Matrix4().makeScale(k, b - a, k).setPosition(x, (a + b) / 2, -y); }), { cast: 1 });
}
// 노면 화살표. 좌표는 [앞, 오른쪽]
const ARW = { S: [[[-2.4, -.08], [1.1, -.08], [1.1, .08], [-2.4, .08]], [[1, -.34], [2.6, 0], [1, .34]]], L: [[[-2.4, -.08], [.5, -.08], [.5, .08], [-2.4, .08]], [[.18, -.62], [.5, -.62], [.5, .08], [.18, .08]], [[-.42, -.6], [.34, -1.35], [1.1, -.6]]], U: [[[-2.4, -.08], [.9, -.08], [.9, .08], [-2.4, .08]], [[.6, -.9], [.9, -.9], [.9, .08], [.6, .08]], [[-.6, -.98], [.8, -.98], [.8, -.82], [-.6, -.82]], [[-.5, -1.24], [-1.7, -.9], [-.5, -.56]]] }; ARW.R = ARW.L.map(q => q.map(([f, r]) => [f, -r]));
function arrowOn(m, e, d, s, i, kinds) { const p = at(e, s, d, laneLat(e, d, i)), dx = Math.cos(p.a), dy = Math.sin(p.a), z = p.z; for (const k of kinds) for (const q of ARW[k] || []) { const I = q.map(([f, r]) => m.v(p.x + dx * f + dy * r, p.y + dy * f - dx * r, z + .11, ...white)); for (let j = 2; j < I.length; j++) m.i.push(I[0], I[j - 1], I[j]); } }
function* roadsOf(t) {
  const m = new Geo(), a = new Geo(1), S = new Geo(), D = new Geo(2), g0 = new Geo(1), tb = new Geo(2), lp = new Geo(), d = t.d_; let c = 0;
  // 신호를 먼저 이어야 정지선과 차선이 맞는다
  for (const s of d.s || []) { s.off = rand(s.x * .37 + s.y * .11) * 54; s.id = t.k + '_' + c++; for (const p of s.ap) { const e = RL.get(p[0]); if (!e) continue; const o = { s, e, d: p[1], sb: p[2], x: p[3], y: p[4], dx: p[5], dy: p[6], ax: p[7], px: p[8], py: p[9], arm: clamp(e.w / 2 + p[11], 2.5, 7), now: '', z: p[10] }; e.sig[o.d] = o; t.sg.push(o); } } if (t.sg.length) sigDirty = true; c = 0;
  const trim = k => { const l = nodes.get(k); if (!l || l.length < 3) return 0; let w = 0; for (const q of l) if (q.e.c < 8) w = Math.max(w, q.e.w); return w ? w / 2 + 1.5 : 0; };
  for (const e of t.R) {
    const h = e.w / 2, major = e.c <= 4, l = lanes(e), lk = e.link ? 10 : 0, t0 = trim(e.a) + lk, t1 = e.L - trim(e.b) - lk, line = (x, c, w = .14, a = t0, b = t1) => ribbon(m, e, x - w / 2, x + w / 2, .1, c, Math.max(a, t0), Math.min(b, t1)), dash = (x, a, b) => { for (let s = Math.ceil(a / 8) * 8; s + 3 < b; s += 8) line(x, white, .14, s, s + 3); };
    if (e.el && isWalk(e)) sidewalk(S, e, h);
    if (e.c <= 5 && t1 - t0 > 4) {
      if (major || e.link) { line(-h + .25, e.one && !e.link ? yel : white); line(h - .25, white); }
      const sf = e.sig[1] || e.tf ? 28 : 0, sb = e.sig[-1] || e.tb ? 28 : 0;              // 교차로 앞 28m는 차로 변경 금지 실선
      for (let i = 1; i < l.f; i++) { const x = l.mid + l.lw * i; dash(x, t0, t1 - sf); if (sf) line(x, white, .14, t1 - sf, t1); }
      for (let i = 1; i < l.b; i++) { const x = l.mid - l.lw * i; dash(x, t0 + sb, t1); if (sb) line(x, white, .14, t0, t0 + sb); }
      if (l.b && l.f && e.w >= 5.5) { if (l.f + l.b >= 4) { line(l.mid - .17, yel); line(l.mid + .17, yel); } else line(l.mid, yel); }
      for (const [d, T, n] of [[1, e.tf, l.f], [-1, e.tb, l.b]]) { const g = e.sig[d]; if (!n || !T && !(g && n > 1)) continue; const K = T && T.length === n ? T : n > 2 || !e.one ? Array.from({ length: n }, (_, i) => i === 0 ? 'L' : i === n - 1 ? 'SR' : 'S') : null; if (!K) continue; const end = g ? g.sb : d > 0 ? e.L - t1 : t0; for (const back of [9, 32]) { const u = end + back; if (u + 4 > e.L - 2) continue; const s = d > 0 ? e.L - u : u; K.forEach((k, i) => arrowOn(m, e, d, s, i, k)); } }
    }
    if (e.el) deck(D, e); if (e.dp) tunnel(tb, lp, D, e);
    if (++c % 25 === 0) yield;
  }
  yield; const own = (x, y) => x >= t.x0 && x < t.x0 + TS && y >= t.y0 && y < t.y0 + TS, seen = new Set();
  for (const e of t.R) for (const [n, k] of [[e.a, 0], [e.b, e.n - 1]]) {         // 교차부를 원판으로 메운다
    if (seen.has(n) || !own(e.p[k * 3], e.p[k * 3 + 1])) continue; seen.add(n); const l = nodes.get(n), q = l.reduce((a, b) => a.e.w > b.e.w ? a : b).e, r = q.w / 2, i = k * 3, x = e.p[i], y = e.p[i + 1], z0 = e.p[i + 2], c = asp[q.c];
    const dr = l.filter(o => o.e.w > q.w * .9).map(({ e, d }) => { const m = d > 0 ? 0 : e.n - 1, w = m + d, X = e.p[w * 3] - x, Y = e.p[w * 3 + 1] - y, h = Math.hypot(X, Y) || 1; return [X / h, Y / h]; }); if (dr.some((a, i) => dr.some((b, j) => j > i && a[0] * b[0] + a[1] * b[1] < -.985))) continue;      // 큰길이 곧게 지나가면 메울 틈이 없다
    const Z = (px, py) => (roadAt(px, py, z0, 3) ? hit.z : z0) + .05, ring = f => Array.from({ length: 15 }, (_, k) => { const u = k / 14 * TAU, px = x + Math.cos(u) * r * f, py = y + Math.sin(u) * r * f; return a.v(px, py, Z(px, py), ...c, px / 6, py / 6); }), o = a.v(x, y, z0 + .05, ...c, x / 6, y / 6), A = ring(.5), B = ring(1);      // 비탈에서도 노면을 따라가게 한다
    for (let k = 1; k < 15; k++) a.i.push(o, A[k - 1], A[k], A[k - 1], B[k - 1], B[k], A[k - 1], B[k], A[k]);
  }
  const fill = (g, q, up, c) => { const r = t.P3(q), o = [], k = g.p.length / 3; for (let i = 0; i < r.length; i += 3) { o.push(new THREE.Vector2(r[i], r[i + 1])); g.v(r[i], r[i + 1], r[i + 2] + up, ...c, r[i] / 6, r[i + 1] / 6); } for (const f of THREE.ShapeUtils.triangulateShape(o, [])) { g.i.push(...f.map(v => v + k)); if (g === a) fillIn(f.flatMap(v => [r[v * 3], r[v * 3 + 1], r[v * 3 + 2]]), t); } return r; };
  for (const q of d.j || []) fill(a, q, .055, asp[3]); yield;                          // 모퉁이 곡선
  for (const q of d.m || []) { let A = 0, P = 0; for (let i = 0, n = q.length; i < n; i += 3) { const j = (i + 3) % n; A += q[i] * q[j + 1] - q[j] * q[i + 1]; P += Math.hypot(q[i] - q[j], q[i + 1] - q[j + 1]); } const wide = Math.abs(A) / 200 / (P / 20) > 1.1, r = fill(wide ? g0 : D, q, .22, wide ? [.8, .86, .62] : conc);       // 중앙분리대: 넓으면 풀밭, 좁으면 콘크리트
    for (let i = 0, n = r.length; i < n; i += 3) { const j = (i + 3) % n, l = Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]) || 1, nx = (r[j + 1] - r[i + 1]) / l, ny = (r[i] - r[j]) / l; D.q(...[[i, 0], [j, 0], [j, .23], [i, .23]].map(([k, u]) => D.v(r[k], r[k + 1], r[k + 2] + u, ...conc, (r[k] + r[k + 1]) / 6, u, nx, ny, 0))); } }
  yield; (d.k || []).forEach((q, i) => curb(S, t.P3(q), d.kw?.[i])); yield;
  for (const [x, y, a, w, z, , red] of d.x || []) { const dx = Math.cos(a), dy = Math.sin(a), n = Math.floor(w / .95); if (red) for (const k of [-1, 1]) m.q(...[[2.3, -w / 2], [3.5, -w / 2], [3.5, w / 2], [2.3, w / 2]].map(([s, u]) => [s * k, u * k]).map(([s, u]) => m.v(x + dx * s - dy * u, y + dy * s + dx * u, z + .105, .42, .17, .13))); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * .95, v = [[-2, -.24], [2, -.24], [2, .24], [-2, .24]].map(([s, u]) => m.v(x + dx * s - dy * (o + u), y + dy * s + dx * (o + u), z + .11, ...white)); m.q(...v); } }
  for (const p of t.sg) { const e = p.e, l = lanes(e), z = p.d > 0 ? at(e, e.L - p.sb).z : at(e, p.sb).z, r0 = p.d > 0 ? l.mid + .3 : .3 - l.mid, r1 = e.w / 2 - .3; m.q(...[[-.25, r0], [-.25, r1], [.25, r1], [.25, r0]].map(([f, r]) => m.v(p.x + p.dx * f + p.dy * r, p.y + p.dy * f - p.dx * r, z + .11, ...white))); }
  const F = new Geo(1), FB = new Geo(1); for (const q of d.f || []) { const f = t.P3(q), e = { p: f, n: f.length / 3, s: [0] }; for (let i = 1; i < e.n; i++) e.s[i] = e.s[i - 1] + Math.hypot(f[i * 3] - f[i * 3 - 3], f[i * 3 + 1] - f[i * 3 - 2]); e.L = e.s[e.n - 1]; const b = brick(f[0], f[1]); ribbon(b ? FB : F, e, b ? -1.6 : -1, b ? 1.6 : 1, .12, b ? [.68, .44, .36] : [.75, .66, .52]); }
  yield; S.mesh(RM.walk, { far: MOBILE ? 500 : 800 }); F.mesh(RM.path); FB.mesh(RM.pathB); a.mesh(RM.road); m.mesh(RM.paint, { far: MOBILE ? 500 : 800 }); D.mesh(RM.conc, { cast: 1 }); g0.mesh(RM.grass); tb.mesh(RM.tube, { cast: 1 }); lp.mesh(RM.lamp, { recv: false }); yield;
}
function curb(g, r, W) {              // 이어진 인도: 왼쪽이 차도, 오른쪽이 인도. W는 점마다의 폭(0.1m), 없으면 2.4m
  const n = r.length / 3, N = []; for (let i = 0; i < n - 1; i++) { const dx = r[i * 3 + 3] - r[i * 3], dy = r[i * 3 + 4] - r[i * 3 + 1], l = Math.hypot(dx, dy) || 1; N.push([dy / l, -dx / l, l]); } let prev = null, v = 0, PX = 0, PY = 0;
  for (let i = 0; i < n; i++) { const a = N[Math.max(0, i - 1)], b = N[Math.min(n - 2, i)]; let ox = a[0] + b[0], oy = a[1] + b[1]; const l = Math.hypot(ox, oy) || 1; ox /= l; oy /= l; const k = Math.min(1.5, 1 / Math.max(.3, ox * a[0] + oy * a[1])), x = r[i * 3], y = r[i * 3 + 1], z = r[i * 3 + 2], c = brick(x, y) ? BRICK : [1, 1, 1]; if (i) v += N[i - 1][2] / 2.4;
    const wd = W ? W[i] / 10 : 2.4, us = wd / 2.4; let X = x + ox * wd * k, Y = y + oy * wd * k; if (i && (X - PX) * -N[i - 1][1] + (Y - PY) * N[i - 1][0] < 0) { X = PX; Y = PY; } PX = X; PY = Y; const q = [[0, .0, 0, -ox, -oy, 0], [0, .17, .05, -ox, -oy, 0], [0, .17, .05, 0, 0, 1], [1, .17, us, 0, 0, 1], [1, -.35, us, ox, oy, 0]].map(([d, dz, u, A, B, C], j) => g.v(d ? X : x, d ? Y : y, z + dz, ...c, u, v + (j < 2 ? .02 : 0), A, B, C)); if (prev) for (const [a, b] of [[0, 1], [2, 3], [3, 4]]) g.q(prev[a], prev[b], q[b], q[a]); prev = q; }
}
function deck(g, e) {                  // 고가와 다리의 옆면, 난간, 바닥
  const o = offs(e), p = e.p, h = e.w / 2 + (isWalk(e) ? 2.7 : .3);
  for (let i = 0; i < e.n - 1; i++) if (e.el[i] || e.el[i + 1]) for (const sd of [-1, 1]) {
    const w = sd * h, P = [i, i + 1].map(j => { const x = p[j * 3] + o[j * 2] * w, y = p[j * 3 + 1] + o[j * 2 + 1] * w, z = p[j * 3 + 2], gap = z - terr(x, y); return [x, y, z, gap < 4 ? Math.max(.2, gap + .6) : 1.3, o[j * 2] * sd, o[j * 2 + 1] * sd, gap]; });
    const mid = (e.s[i] + e.s[i + 1]) / 2, cl = nodes.get(e.a), cr = nodes.get(e.b), wa = Math.max(...cl.map(q => q.e.w)), wb = Math.max(...cr.map(q => q.e.w)), px = (P[0][0] + P[1][0]) / 2, py = (P[0][1] + P[1][1]) / 2, rail = P[0][6] > 1.8 && P[1][6] > 1.8 && !(isJ(e.a) && mid < wa / 2 + 5) && !(isJ(e.b) && mid > e.L - wb / 2 - 5) && !inRoad(px, py, P[0][2], e), up = rail ? .95 : .02;
    const f = P.map(q => [g.v(q[0], q[1], q[2] - q[3], ...conc, (q[0] + q[1]) / 6, (q[2] - q[3]) / 6, q[4], q[5], 0), g.v(q[0], q[1], q[2] + up, ...conc, (q[0] + q[1]) / 6, (q[2] + up) / 6, q[4], q[5], 0)]); g.q(f[0][0], f[1][0], f[1][1], f[0][1]);
    if (sd > 0 && P[0][6] > 4) { const u = P.map((q, j) => { const k = i + j; return [g.v(q[0], q[1], q[2] - q[3] + .02, ...conc, 0, 0, 0, 0, -1), g.v(p[k * 3] - o[k * 2] * w, p[k * 3 + 1] - o[k * 2 + 1] * w, q[2] - q[3] + .02, ...conc, 0, 0, 0, 0, -1)]; }); g.q(u[0][0], u[1][0], u[1][1], u[0][1]); }
  }
}
function tunnel(g, lp, D, e) {           // 산을 지나는 터널: 벽, 천장, 등, 입구
  const o = offs(e), p = e.p, b = e.w / 2 + .8, prof = [[-b, -.3, 1, 0], [-b, 4.4, 1, 0], [-b * .72, 6, .6, -.8], [b * .72, 6, -.6, -.8], [b, 4.4, -1, 0], [b, -.3, -1, 0]], w = [.86, .84, .78], open = (n, k) => { const l = nodes.get(n); return l.length < 2 || !l.some(({ e: q, d }) => q !== e && q.dp && q.dp[d > 0 ? 0 : q.n - 1]); };
  let pv = null; for (let i = 0; i < e.n; i++) { if (!e.dp[i]) { pv = null; continue; } const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], q = prof.map(([l, h, nx, nz]) => { const X = x + o[i * 2] * l, Y = y + o[i * 2 + 1] * l; return g.v(X, Y, z + h, ...w, (x + y) / 6, h / 6, o[i * 2] * nx, o[i * 2 + 1] * nx, nz); }); if (pv) for (let k = 0; k < 5; k++) g.q(pv[k], q[k], q[k + 1], pv[k + 1]); pv = q; }
  for (let i = 0; i < e.n - 1; i++) if (e.dp[i] && e.dp[i + 1]) for (const s of [-.45, .45]) for (let u = e.s[i] + 1; u + 2 < e.s[i + 1]; u += 6) { const a = [u, u + 2].map(v => ({ ...at(e, v) })), c = a.map(({ x, y, z, a }) => [-.14, .14].map(k => lp.v(x + Math.sin(a) * (s * e.w + k), y - Math.cos(a) * (s * e.w + k), z + 5.9, 1, .93, .78, 0, 0, 0, 0, -1))); lp.q(c[0][0], c[1][0], c[1][1], c[0][1]); }
  const port = (i, dir) => { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], j = clamp(i + dir, 0, e.n - 1); if (j === i || !e.dp[j]) return; const l = Math.hypot(p[j * 3] - x, p[j * 3 + 1] - y) || 1, dx = (p[j * 3] - x) / l, dy = (p[j * 3 + 1] - y) / l; let k = j, L = l; while (e.dp[k + dir] && L < 60) { k += dir; L = Math.hypot(p[k * 3] - x, p[k * 3 + 1] - y); } portals.push({ x, y, z, dx, dy, hw: b, g: (p[k * 3 + 2] - z) / Math.max(1, L), t: e.t, len: Math.min(62, L + 3) });
    const R = (a, h) => [x - dy * a, y + dx * a, z + h], fr = (...P) => D.q(...P.map(([a, h]) => { const q = R(a, h); return D.v(...q, .82, .81, .77, (q[0] + q[1]) / 6, h / 6, -dx, -dy, 0); })); fr([-b - 5, -1], [-b, -1], [-b, 4.4], [-b - 5, 8.2]); fr([b, -1], [b + 5, -1], [b + 5, 8.2], [b, 4.4]); fr([-b - 5, 8.2], [-b, 4.4], [-b * .72, 6], [0, 8.2]); fr([b * .72, 6], [b, 4.4], [b + 5, 8.2], [0, 8.2]); fr([-b * .72, 6], [b * .72, 6], [0, 8.2], [0, 8.2]); };
  for (let i = 0; i < e.n; i++) { if (!e.dp[i]) continue; if (i ? !e.dp[i - 1] : open(e.a)) port(i, 1); if (i < e.n - 1 ? !e.dp[i + 1] : open(e.b)) port(i, -1); }
}
function tickPorts() { for (let i = portals.length - 1; i >= 0; i--) if (!portals[i].t.near) portals.splice(i, 1); const l = portals.map(p => [Math.hypot(p.x - car.x, p.y - car.y), p]).sort((a, b) => a[0] - b[0]).slice(0, 6); for (let i = 0; i < 6; i++) { const p = l[i]?.[1], [a, b] = [PORT.value[i * 3], PORT.value[i * 3 + 1]]; if (p) { a.set(p.x, -p.y, p.z, p.g); b.set(p.dx, -p.dy, p.len, p.hw); } else { a.set(0, 0, -9999, 0); b.set(1, 0, 0, 0); } } }

/* 건물 */
const wallMat = n => inject(new THREE.MeshStandardMaterial({ vertexColors: true, map: TT(n), normalMap: TT(n + '_n', false), roughnessMap: TT(n + '_m', false), metalnessMap: TX[n + '_m'], roughness: 1, metalness: 1, envMapIntensity: 1.1, side: n === 'panel' || n === 'gable' || n === 'tsg' || n === 'was' || n === 'mp' ? THREE.DoubleSide : THREE.FrontSide }), { head: 'attribute float k;varying float vk;', vert: 'vk=k;',
  body: 'float tm=texture2D(roughnessMap,vRoughnessMapUv).r,n1=vn(vec2(wp.x+wp.z,wp.y)*.13),n2=vn(vec2(wp.x-wp.z,wp.y*.4)*.8);diffuseColor.rgb*=mix(vec3(1.),vColor*mix(.86,1.06,n1)*mix(.95,1.03,n2),tm);diffuseColor.rgb*=mix(.5,1.,smoothstep(-.4,3.2,vk));' });
const SETS = { apt: [12, 11.6, 4, 2], gable: [12, 11.6, 4, 4], office: [12, 15.2, 4, 8], villa: [10, 12.4, 4, 1], house: [10, 6.2, 2, 1], panel: [8, 8, 2, 8], shop: [32, 3.8, 1, 8], ts: [12, 11.6, 4, 1], wa: [12, 11.6, 4, 1], was: [12, 11.6, 4, 3], tsg: [12, 11.6, 4, 3], cw: [12, 14.4, 4, 8], mp: [8, 8, 2, 3], ht: [9.2, 11.6, 4, 1], strip: [12, 14.4, 4, 4], dot: [20, 20, 1, 1], mall: [12, 11, 1, 3] };   // 폭, 높이, 층수, 가로 칸 수
// 단지마다 다른 외벽 색: [위쪽 색, 아래 띠의 층수, 띠 색]. 웅천지웰은 브이월드 3D 지도에서 본 색이고 나머지는 추정이다
const SCH = [['#ddd6c8', 3, '#a99684'], ['#e6e3da', 2, '#8f9aa5'], ['#dcd9d2', 4, '#b7a58f'], ['#e8e0cf', 3, '#9c7f6b'], ['#dfe2e4', 2, '#77869a'], ['#ebe7de', 2, '#c2ad92'], ['#e4ddd0', 3, '#8b7d74']];
const ZONE = window.REGION === 'yeosu' ? { apt: [[33980, -39045, 190, ['#d8d0bf', 5, '#a68d7c']], [34010, -38800, 260, ['#d8d0bf', 4, '#8a7580']],
  // 아래는 브이월드 3D 지도를 눈으로 보고 적은 색: [벽, 띠 층수, 띠 색, 지붕]
  [34798, -40009, 200, ['#e2ddd0', 0, 0, '#b9b8ad']], [35132, -39900, 200, ['#e4dccb', 2, '#a08a78', '#6b5a55']], [35340, -39200, 260, ['#e6dfd0', 2, '#a48f7c', '#6b5a55']], [35484, -39421, 380, ['#e4dccb', 2, '#a08a78', '#6b5a55']],
  [36366, -39092, 190, ['#efeee9', 0, 0, '#5aa183']], [36795, -38962, 230, ['#f0efea', 0, 0, '#3d4b44']], [37075, -38794, 190, ['#efeee9', 0, 0, '#46544d']], [35955, -38863, 130, ['#f0efea', 0, 0, '#44604f']], [36115, -38478, 420, ['#efeee8', 0, 0, '#3f6a52']],
  [37626, -38411, 105, ['#eeebdf', 0, 0, '#3f5a49']], [37600, -38290, 170, ['#ecece8', 0, 0, '#5fa588']], [38439, -39728, 90, ['#efede6', 0, 0, '#4c4a48']], [40418, -40039, 80, ['#e3a184', 0, 0, '#4f7f5c']]], hip: [[34560, -38600, 900, .9]] } : { apt: [], hip: [] };
const TILES = ['#3d4146', '#3d4146', '#4b4f55', '#333a44', '#3f7358', '#2f7d5b', '#b4553a', '#a5482f', '#7a4234', '#6b3a30', '#3c5f8a', '#8c8f90'];
const boxOf = r => {          // 바닥 모양을 감싸는 가장 작은 네모와, 그 네모를 얼마나 채우는지
  const n = r.length / 2; let A = 0, best = null; for (let i = 0; i < n; i++) { const j = (i + 1) % n; A += r[i * 2] * r[j * 2 + 1] - r[j * 2] * r[i * 2 + 1]; }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(r[j * 2] - r[i * 2], r[j * 2 + 1] - r[i * 2 + 1]); if (l < 1) continue; const ux = (r[j * 2] - r[i * 2]) / l, uy = (r[j * 2 + 1] - r[i * 2 + 1]) / l; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let k = 0; k < n; k++) { const p = r[k * 2] * ux + r[k * 2 + 1] * uy, q = -r[k * 2] * uy + r[k * 2 + 1] * ux; a = Math.min(a, p); b = Math.max(b, p); c = Math.min(c, q); d = Math.max(d, q); } const S = (b - a) * (d - c); if (!best || S < best.S) best = { S, q: [[a, c], [b, c], [b, d], [a, d]].map(([p, q]) => [p * ux - q * uy, p * uy + q * ux]) }; }
  return best && { q: best.q, f: Math.abs(A / 2) / best.S };
};
function dress(b) {
  if (b.dr) return; b.dr = 1; for (const h of HALL) { const q = b[6]; let X = 0, Y = 0; for (let i = 0; i < q.length; i += 2) { X += q[i]; Y += q[i + 1]; } if (Math.hypot(X * 2 / q.length - h[0], Y * 2 / q.length - h[1]) < 5) { b.hk = h; return; } } if (PALACE.length) { const q = b[6]; let X = 0, Y = 0; for (let i = 0; i < q.length; i += 2) { X += q[i]; Y += q[i + 1]; } const px = X * 2 / q.length, py = Y * 2 / q.length, h = palace(b, px, py); if (h) { b.hk = h; return; } if (b[3] < 3 && PALACE.some(p => px > p[0] && py > p[1] && px < p[2] && py < p[3])) { b[7] = [0, 0, '#8a5b48', 0, 0, '#4a4c50']; return; } } const [, st, , fl, , nm, r] = b, x = r[0], y = r[1], id = Math.round(x * 7.3 + y * 3.1) % 99991, lk = b[7], at = (l, d) => { for (const [X, Y, R, v] of l) if (Math.hypot(x - X, y - Y) < R) return v; return d; };
  if (st === 0 && fl >= 5 && !(lk && (lk[0] || lk[2]))) { const h = rand(Math.floor(x / 320) * 13.7 + Math.floor(y / 320) * 7.1), [w, n, c, rf] = at(ZONE.apt, window.REGION === 'yeosu' && h < .7 ? [['#efeee9', 0, 0], ['#f0ebdd', 0, 0], ['#e9e6de', 0, 0]][Math.floor(h * 4.2)] : SCH[Math.floor(h * SCH.length)]); b[7] = [0, 0, w, Math.min(n, fl - 2), c, rf || lk && lk[5] || b.rc || (h * 7 % 1 < .6 ? '#46705a' : '#96958f')]; }
  if (st === 1 && !(lk && lk[0]) && !(b.f && b.f.a)) { const q = rand(id + 21); b.ks = fl <= 6 ? (q < .34 ? 'strip' : q < .6 ? 'villa' : q < .74 ? 'tsg' : q < .86 ? 'ht' : 0) : q < .4 ? 'strip' : q < .6 ? 'cw' : q < .7 ? 'ht' : 0; }
  const m = /^(\d{1,4})동?$/.exec(nm || ''); if (st === 0 && fl >= 5 && m) b.num = m[1];
  if ((st === 2 || st === undefined) && fl < 3 && !(lk && (lk[0] || lk[5])) && (b.f && b.f.a ? b.f.hip : rand(id + 3) < at(ZONE.hip, .4))) { const q = boxOf(r); if (q && q.f > .72 && q.f <= 1.02) { b.hip = q.q; b[7] = [0, 0, lk && lk[2] || 0, 0, 0, b.rc || (b.f && b.f.a ? b.f.hip === 2 ? ['#3a3d42', '#4a4c50', '#5a504a'] : TILE_OLD : TILES)[Math.floor(rand(id + 9) * (b.f && b.f.a ? b.f.hip === 2 ? 3 : 10 : 12))]]; } }
}
/* 한옥 전각: 진남관(정면 15칸, 옆면 5칸, 벽 없이 트인 팔작지붕)과 망해루. 칸 수와 지붕은 한국민족문화대백과(E0036404), 높이와 색은 추정 */
const HALL = window.REGION === 'yeosu' ? [[39932, -39719, 15, 5, 1], [39929, -39792, 3, 2, 2]] : window.REGION === 'seoul' ? [[42078.2, -41501.9, 3, 2, 2, { st: 7, sx: 0.8, sy: 0.8, tier: 1, arch: 3 }], [42091.9, -41211.8, 5, 5, 2, { big: 1, tier: 1 }], [42003.8, -41078.3, 7, 5, 2, { big: 1 }], [42053.1, -42712.2, 3, 2, 1, { tier: 1 }], [41948.2, -43271.8, 5, 2, 2, { st: 6.5, sx: 0.75, sy: 0.7, tier: 1, arch: 1 }], [44983.7, -42032.4, 5, 2, 2, { st: 6.5, sx: 0.75, sy: 0.7, tier: 1, arch: 1 }]] : [];      // 서울: 광화문, 근정전, 경회루, 대한문, 숭례문, 흥인지문. 칸 수와 층수는 알려진 대로, 세부 크기는 추정
/* 궁궐 안의 낮은 건물도 기와집으로 그린다: 경복궁, 창덕궁과 창경궁, 종묘, 덕수궁. 칸 수는 크기로 추정 */
const PALACE = window.REGION === 'seoul' ? [[41784, -41495, 42314, -40719], [43108, -41329, 43902, -40497], [43328, -41939, 43814, -41329], [41811, -42771, 42075, -42516]] : [];
function palace(b, x, y) {
  if (!PALACE.some(p => x > p[0] && y > p[1] && x < p[2] && y < p[3]) || b[3] > 2) return null; const q = b[6], Q = boxOf(q).q, X = Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]), Y = Math.hypot(Q[2][0] - Q[1][0], Q[2][1] - Q[1][1]); let A = 0; for (let i = 0, n = q.length; i < n; i += 2) A += q[i] * q[(i + 3) % n] - q[(i + 2) % n] * q[i + 1];
  const L = Math.max(X, Y), W = Math.min(X, Y); if (Math.abs(A) / 2 < X * Y * .8 || W < 4.5 || W > 26 || L > 90) return null; return [x, y, clamp(Math.round((L - 3) / 3.4), 2, 9), clamp(Math.round((W - 3) / 3), 1, 4), 1, { tier: 1 }];
}
function hanok(g, tl, b, [, , nx, ny, fl, o = {}]) {
  const Q = boxOf(b[6]).q, d01 = Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]), d12 = Math.hypot(Q[2][0] - Q[1][0], Q[2][1] - Q[1][1]), A = d01 > d12 ? Q : [Q[1], Q[2], Q[3], Q[0]], L0 = Math.max(d01, d12), L1 = Math.min(d01, d12), LX = L0 * (o.sx || 1), LY = L1 * (o.sy || 1), cx = (A[0][0] + A[2][0]) / 2, cy = (A[0][1] + A[2][1]) / 2, ux = (A[1][0] - A[0][0]) / L0, uy = (A[1][1] - A[0][1]) / L0, a = Math.atan2(uy, ux), st = o.st || 0, z = b[4] + st, big = nx > 9 || o.big;
  const at2 = (u, v) => [cx + ux * u - uy * v, cy + uy * u + ux * v], B = (u, v, h, w, d, t, c) => { const [x, y] = at2(u, v); const ca = Math.cos(a), sa = Math.sin(a), P = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([p, q]) => [x + (p * ca - q * sa) / 2, y + (p * sa + q * ca) / 2]); for (let i = 0; i < 4; i++) { const M = P[i], N = P[(i + 1) % 4], l = Math.hypot(N[0] - M[0], N[1] - M[1]) || 1, n1 = (N[1] - M[1]) / l, n2 = (M[0] - N[0]) / l; g.q(...[[M, 0], [N, 0], [N, t], [M, t]].map(([q, e]) => g.v(q[0], q[1], h + e, ...c, (q[0] + q[1]) / 6, e / 6, n1, n2, 0))); } g.q(...P.map(q => g.v(q[0], q[1], h + t, ...c, q[0] / 6, q[1] / 6))); g.q(...P.slice().reverse().map(q => g.v(q[0], q[1], h, ...c, 0, 0, 0, 0, -1))); };
  const RED = [.36, .12, .08], TEAL = [.10, .34, .30], STONE = [.86, .84, .78], WOOD = [.45, .22, .13], eave = big ? 2.9 : 1.7, X = LX - 2 * eave, Y = LY - 2 * eave, ph = big ? 1.4 : 0, ch = big ? 5 : 3.1; if (ph) B(0, 0, z - 1, X + 3, Y + 3, ph + 1, STONE);
  if (st) { B(0, 0, b[4] - 1, L0, L1, st + 1, [.60, .57, .50]); for (const s of [-1, 1]) { B(0, s * (L1 / 2 - .3), z, L0, .6, 1.1, [.52, .50, .45]); for (let i = 0; i < o.arch; i++) { const u = (i - (o.arch - 1) / 2) * 7, k = i * 2 === o.arch - 1 ? 1 : .84; for (const [w, h0, h1] of [[4.2, 0, 3.2], [3.8, 3.2, 3.9], [3, 3.9, 4.5], [1.7, 4.5, 4.9]]) B(u, s * L1 / 2, b[4] + h0 * k, w * k, .12, (h1 - h0) * k, [.05, .045, .04]); } } }
  let h = z + ph; for (let f = 0; f < fl; f++) { const k = f ? .9 : 1, dw = big ? .62 : .42; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { if (big && j > 1 && j < ny - 1 && i % 2) continue; if (!big && i > 0 && i < nx && j > 0 && j < ny) continue; B((i / nx - .5) * X * k, (j / ny - .5) * Y * k, h, dw, dw, ch, RED); }
    for (const s of [-1, 1]) { B(0, s * Y * k / 2, h + ch - .5, X * k + .8, .5, 1.3, TEAL); B(s * X * k / 2, 0, h + ch - .5, .5, Y * k + .8, 1.3, TEAL); } B(0, 0, h + ch + .75, X * k + .4, Y * k + .4, .15, WOOD); if (o.tier) B(0, 0, h, X * k - .5, Y * k - .5, ch, [.20, .07, .05]); h += ch; if (f < fl - 1 && o.tier) { const sl = [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]], ix = X * .45 + .3, iy = Y * .45 + .3, V = (u, v, w, n) => { const [x, y] = at2(u, v); return tl.v(x, y, w, .29, .29, .29, (u + v) / 1.6, w, ux * n[0] - uy * n[1], uy * n[0] + ux * n[1], n[2]); }; for (const [p, q, r, s] of sl) { const n = [(p + r) * .28, (q + s) * .28, .83]; tl.q(V(p * LX / 2, q * LY / 2, h + .55, n), V(r * LX / 2, s * LY / 2, h + .55, n), V(r * ix, s * iy, h + 2.3, n), V(p * ix, q * iy, h + 2.3, n)); } B(0, 0, h + .4, LX - 1.2, LY - 1.2, .14, TEAL.map(q => q * .8)); h += 1.9; } else if (f < fl - 1) { h += .5; B(0, 0, h - .3, X + 1.4, Y + 1.4, .3, WOOD); for (const s of [-1, 1]) { B(0, s * (Y / 2 + .6), h + .7, X + 1.3, .1, .1, RED); B(s * (X / 2 + .6), 0, h + .7, .1, Y + 1.3, .1, RED); } } }
  // 팔작지붕: 아래는 네 방향, 위는 앞뒤 두 방향과 양옆 삼각벽. 처마 끝은 모퉁이에서 들린다
  const W = [1, 1, 1].map((_, i) => [.27, .29, .31][i]), ex = LX / 2, ey = LY / 2, z0 = h + .7, H = big ? 7 : 3.4, rx = ex - ey * .78, N = 10, curve = t => H * (t * .62 + t * t * .38), lift = s => (big ? 1.1 : .6) * Math.pow(Math.abs(s), 6);
  const roof = (P, nrm) => { for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < P[i].length - 1; j++) { const K = [P[i][j], P[i][j + 1], P[i + 1][j + 1], P[i + 1][j]].map(([u, v, w, t, r]) => { const [x, y] = at2(u, v); return tl.v(x, y, w, ...W, t, r, ux * nrm[0] - uy * nrm[1], uy * nrm[0] + ux * nrm[1], nrm[2]); }); tl.q(...K); } }, mid = .45;
  for (const s of [-1, 1]) { const F = [], S = []; for (let i = 0; i <= N; i++) { const t = i / N, hx = t < mid ? lerp(ex, rx, t / mid) : rx, r = [], q = []; for (let j = 0; j <= 16; j++) { const k = j / 8 - 1; r.push([k * hx, s * ey * (1 - t), z0 + curve(t) + lift(k) * (1 - t) ** 3, k * hx / 1.6, t * ey / 1.6]); } F.push(r);
      if (t <= mid + .06) { const T = Math.min(t, mid), yy = ey * (1 - T); for (let j = 0; j <= 8; j++) { const k = j / 4 - 1; q.push([s * lerp(ex, rx, T / mid), k * yy, z0 + curve(T) + lift(k) * (1 - T) ** 3, k * yy / 1.6, T * ey / 1.6]); } S.push(q); } } roof(F, [0, s * .55, .83]); roof(S, [s * .55, 0, .83]);
    const w = ey * (1 - mid), zm = z0 + curve(mid), p = [[-w, zm], [w, zm], [0, z0 + H]].map(([v, e]) => { const [x, y] = at2(s * (rx - .25), v); return g.v(x, y, e, ...WOOD, 0, 0, ux * s, uy * s, 0); }); g.i.push(p[0], p[1], p[2], p[0], p[2], p[1]);
    for (let i = 0; i < 8; i++) for (const v of [-1, 1]) { const t = lerp(mid, 1, i / 8), T = lerp(mid, 1, (i + 1) / 8); B(s * (rx - .1), v * ey * (1 - (t + T) / 2), z0 + curve(t), .5, ey * (T - t) + .15, .55, W.map(q => q * 1.25)); } }
  B(0, 0, z0 + H - .1, 2 * rx + .5, .6, .8, W.map(q => q * 1.3)); B(0, 0, z0 - .12, LX - 1.4, LY - 1.4, .14, TEAL.map(q => q * .8));
}
/* 사장교의 탑과 줄: 자리와 제원은 lm.py */
function cables() {
  const M = std({ roughness: .7, side: THREE.DoubleSide }), C1 = [.80, .81, .80], WH = [.88, .89, .9];
  for (const l of C.lm || []) { const d = l.d, n = d.length - 1, half = l.span / 2 + l.side, g = new Geo(), P = s => { const k = clamp((s / half + 1) / 2 * n, 0, n - .001), i = k | 0, t = k - i; return [0, 1, 2].map(c => lerp(d[i][c], d[i + 1][c], t)); };
    const bar = (a, b, w0, w1, c, m = 4) => { const D = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), U = Math.abs(D.z) > .9 ? new THREE.Vector3(fx, fy, 0) : new THREE.Vector3(0, 0, 1), S = new THREE.Vector3().crossVectors(D, U).normalize(), V = new THREE.Vector3().crossVectors(S, D).normalize(), R = [a, b].map((p, e) => Array.from({ length: m }, (_, i) => { const t = (i + .5) / m * TAU, w = (e ? w1 : w0) * .707, x = Math.cos(t), y = Math.sin(t); return [p[0] + (S.x * x + V.x * y) * w, p[1] + (S.y * x + V.y * y) * w, p[2] + (S.z * x + V.z * y) * w]; })); for (let i = 0; i < m; i++) { const j = (i + 1) % m, t = (i + 1) / m * TAU, x = Math.cos(t), y = Math.sin(t), N = [S.x * x + V.x * y, S.y * x + V.y * y, S.z * x + V.z * y]; g.q(...[R[0][i], R[0][j], R[1][j], R[1][i]].map(q => g.v(...q, ...c, 0, 0, ...N))); } };
    let fx = 1, fy = 0; if (l.t === 'S') {      // 현수교: 탑 둘, 늘어진 주케이블 둘, 수직 줄, 2층 상판 사이 트러스
      const W = l.w / 2 + 1.2, N0 = Math.round(half / 5), at = (S, v, z) => { const a = P(S - 2), b = P(S + 2), m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, c = P(S); fx = (b[0] - a[0]) / m; fy = (b[1] - a[1]) / m; return [c[0] + fy * v, c[1] - fx * v, c[2] + z]; }, mid = P(0)[2] + 4.5;
      const cab = S => { const e = Math.abs(S) - l.span / 2, h = l.span / 2; if (e <= 0) return mid + (l.top - 2 - mid) * (S / h) ** 2; const q = e / l.side, z1 = P(Math.sign(S) * (half - 1))[2] + .5; return lerp(l.top - 2, z1, q) - 14 * q * (1 - q); };
      for (const s of [-1, 1]) { const S = s * l.span / 2; for (const e of [-1, 1]) { const A = at(S, e * (W + 2.2), 0), B = at(S, e * W, 0); bar([A[0], A[1], -4], [B[0], B[1], l.top], 6, 4.6, C1); } for (const z of [l.top - 5, lerp(P(S)[2], l.top, .5), P(S)[2] - l.dk - 5]) { const A = at(S, -W, 0), B = at(S, W, 0); A[2] = B[2] = z; bar(A, B, 4, 4, C1); } }
      for (const e of [-1, 1]) { let q = null; for (let i = 0; i <= N0 * 2; i++) { const S = clamp((i / N0 - 1) * half, .5 - half, half - .5), c = at(S, e * W, 0), z = c[2], d = P(S); c[2] = cab(S); if (q) bar(q, c, .62, .62, WH, 6); q = c.slice(); if (i % 3 === 0 && c[2] > z + 2) bar([c[0], c[1], z], c, .16, .16, WH, 3);
          const k = at(S, e * (l.w / 2 - .6), -.6), K = at(Math.min(S + 5, half - .5), e * (l.w / 2 - .6), -.6), dn = i & 1; if (i < N0 * 2) { bar([k[0], k[1], k[2] - (dn ? l.dk : 0)], [K[0], K[1], K[2] - (dn ? 0 : l.dk)], .5, .5, C1); bar(k, K, .7, .7, C1); bar([k[0], k[1], k[2] - l.dk], [K[0], K[1], K[2] - l.dk], .7, .7, C1); } } }
    } else for (const s of [-1, 1]) { const p = P(s * l.span / 2), q = P(s * l.span / 2 + 4), o = P(s * l.span / 2 - 4), m = Math.hypot(q[0] - o[0], q[1] - o[1]); fx = (q[0] - o[0]) / m; fy = (q[1] - o[1]) / m; const rx = fy, ry = -fx, W = l.w / 2 + 1.8, at = (v, z) => [p[0] + rx * v, p[1] + ry * v, z], tops = [];
      for (const e of [-1, 1]) { if (l.t === 'A') { bar(at(e * (W + 1.5), -3), at(e * 1.1, l.top), 3.4, 2.4, C1); tops.push(at(e * 1.1, l.top - 1.5)); } else { bar(at(e * (W + 1), -3), at(e * (W + .5), l.beam), 4.6, 4.2, C1); bar(at(e * (W + .5), l.beam), at(e * (W - .3), l.top), 4.2, 3.2, C1); tops.push(at(e * (W - .3), l.top - 3)); } bar(at(e * (W + 1.5), -4), at(e * (W + 1.5), 2.5), 11, 11, C1, 10); }
      bar(at(-W, p[2] - 2.6), at(W, p[2] - 2.6), 2.6, 2.6, C1); if (l.t === 'H') bar(at(-W, l.beam), at(W, l.beam), 3.4, 3.4, C1); else bar(at(-1.5, l.top - 1), at(1.5, l.top - 1), 2.6, 2.6, C1);
      const N = l.t === 'H' ? 13 : l.span > 400 ? 20 : 7; for (let k = 1; k <= N; k++) for (const f of [1, -1]) { const S = s * (l.span / 2 + f * (f > 0 ? l.side - 2 : l.span / 2 - 3) * k / N), a = P(S); for (const [i, e] of [[0, -1], [1, 1]]) { const T = tops[i].slice(); T[2] -= (N - k) * (l.t === 'H' ? 1.7 : 1.1); bar([a[0] + rx * e * (l.w / 2 + .5), a[1] + ry * e * (l.w / 2 + .5), a[2] + .2], T, l.t === 'H' ? .2 : .24, .2, WH, 5); } } }
    if (l.t === 'H') for (let i = 0; i < n; i++) { const A = d[i], B = d[i + 1], m = Math.hypot(B[0] - A[0], B[1] - A[1]), rx = (B[1] - A[1]) / m * l.w / 2, ry = (A[0] - B[0]) / m * l.w / 2; g.q(...[[A, -1], [A, 1], [B, 1], [B, -1]].map(([q, e]) => g.v(q[0] + rx * e, q[1] + ry * e, q[2] - .45, .5, .5, .48))); }
    g.mesh(M, { cast: true, recv: false }); }
}

/* 이순신광장 회전교차로의 섬: 자리와 크기는 브이월드 항공사진을 눈으로 보고 잼. 동상의 모양과 높이는 추정 */
const ROTARY = window.REGION === 'yeosu' ? [[39882.8, -39942.6, 13.6], [36537.5, -38987, 35, 'yeoseo'], [37488.2, -38896.6, 11.7, 'hanjae'], [39402.5, -39668, 5.4, 'pond']] : [];
function rotary(x, y, R, t, kind) {
  if (kind) return garden(x, y, R, t, kind);
  const g = new Geo(), z = terr(x, y), hit0 = roadAt(x + R + 6, y, z, 0) ? hit.z : z, b = Math.max(z, hit0), disc = (r, h, c) => { const o = g.v(x, y, h, ...c), I = Array.from({ length: 49 }, (_, i) => g.v(x + Math.cos(i / 48 * TAU) * r, y + Math.sin(i / 48 * TAU) * r, h, ...c)); for (let i = 0; i < 48; i++) g.i.push(o, I[i], I[i + 1]); }, wall = (r0, r1, h0, h1, c) => { for (let i = 0; i < 48; i++) { const A = i / 48 * TAU, B = (i + 1) / 48 * TAU, P = (q, r, h) => g.v(x + Math.cos(q) * r, y + Math.sin(q) * r, h, ...c, 0, 0, Math.cos(q), Math.sin(q), .2); g.q(P(A, r0, h0), P(B, r0, h0), P(B, r1, h1), P(A, r1, h1)); } };
  const S = [.30, .29, .26], GR = [.05, .09, .025], BZ = [.07, .10, .08], ST = [.44, .42, .39]; wall(R, R, b - .6, b + .24, S); disc(R, b + .24, S); wall(10.8, 10.6, b + .2, b + 1, GR); wall(9.4, 9.6, b + .2, b + 1, GR); { const n = 48; for (let i = 0; i < n; i++) { const A = i / n * TAU, B = (i + 1) / n * TAU, P = (q, r) => g.v(x + Math.cos(q) * r, y + Math.sin(q) * r, b + 1, ...GR); g.q(P(A, 9.6), P(A, 10.6), P(B, 10.6), P(B, 9.6)); } } disc(9.4, b + .3, [.20, .13, .10]);
  wall(3.6, 3.6, b, b + .9, ST); disc(3.6, b + .9, ST); wall(2.1, 1.7, b + .9, b + 6, ST); disc(1.7, b + 6, ST);
  const cyl = (dx, dy, r0, r1, h0, h1) => { for (let i = 0; i < 12; i++) { const A = i / 12 * TAU, B = (i + 1) / 12 * TAU, P = (q, r, h) => g.v(x + dx + Math.cos(q) * r, y + dy + Math.sin(q) * r, h, ...BZ, 0, 0, Math.cos(q), Math.sin(q), .15); g.q(P(A, r0, h0), P(B, r0, h0), P(B, r1, h1), P(A, r1, h1)); } }, f = b + 6; cyl(0, 0, .95, .7, f, f + 1.9); cyl(0, 0, .7, .85, f + 1.9, f + 3.2); cyl(0, 0, .85, .3, f + 3.2, f + 3.5); cyl(0, 0, .32, .36, f + 3.5, f + 4.1); cyl(0, 0, .5, .12, f + 4.1, f + 4.7); cyl(0, 0, .06, .02, f + 4.7, f + 5.2); cyl(.95, 0, .26, .2, f + 1.7, f + 3.2); cyl(-.95, 0, .26, .2, f + 1.7, f + 3.2); cyl(.3, -1.05, .07, .05, f, f + 2.7);
  g.mesh(std({ side: THREE.DoubleSide }), { cast: true });
  if (!t.rot) { t.rot = 1; for (let i = 0; i < 16; i++) { const A = i / 16 * TAU, B = (i + 1) / 16 * TAU, s = [x + Math.cos(A) * R, y + Math.sin(A) * R, x + Math.cos(B) * R, y + Math.sin(B) * R, b - .5, b + 1]; s.x = false; wallIn(s, t); } }
}
/* 꽃밭이 있는 회전교차로 섬. 꽃과 나무의 자리는 브이월드 항공사진을 눈으로 보고 어림했고 나무 높이는 추정 */
function garden(x, y, R, t, kind) {
  const g = new Geo(), P = (a, r) => [x + Math.cos(a) * r, y + Math.sin(a) * r], edge = a => { let m = -1e9; for (const q of [R * .75, R - .5, R + 1, R + 3]) { const [X, Y] = P(a, q), z = terr(X, Y); m = Math.max(m, z); for (const d of [0, 1, 2]) { if (roadAt(X, Y, z + d, 0)) m = Math.max(m, hit.z); const f = fillAt(X, Y, z + d); if (f !== null && Math.abs(f - z) < 3) m = Math.max(m, f); } } return m; }, N = 72, E = Array.from({ length: N + 1 }, (_, i) => edge(i / N * TAU)), S = [.30, .29, .26], T = [.055, .085, .022], RED = kind === 'hanjae' ? [.24, .012, .012] : [.36, .012, .035], mid = R < 20 ? Math.max(...E) - .1 : E.reduce((a, b) => a + b, 0) / E.length;
  if (R < 20) E.fill(Math.max(...E) - .1);
  for (let k = 0; k < 4; k++) for (let i = 1; i < N; i++) E[i] = (E[i - 1] + E[i] * 2 + E[i + 1]) / 4;
  const at = (a, r) => { const k = ((a / TAU % 1) + 1) % 1 * N, i = k | 0, e = lerp(E[i], E[i + 1], k - i), q = r / R; return lerp(mid, e, q * q) + .24 + R * .03 * (1 - q * q); }, ring = (r0, r1, c, a0 = 0, a1 = TAU, up = 0) => { const n = Math.max(3, Math.round(N * (a1 - a0) / TAU)); for (let i = 0; i < n; i++) { const A = lerp(a0, a1, i / n), B = lerp(a0, a1, (i + 1) / n); g.q(...[[A, r0], [A, r1], [B, r1], [B, r0]].map(([a, r]) => { const k = .9 + .2 * rand(Math.round(a * 40) + r); return g.v(...P(a, r), at(a, r) + up, ...c.map(v => v * k)); })); } };
  for (let i = 0; i < N; i++) { const A = i / N * TAU, B = (i + 1) / N * TAU, V = (a, h) => g.v(...P(a, R), h, ...S, 0, 0, Math.cos(a), Math.sin(a), .2); g.q(V(A, at(A, R) - .8), V(B, at(B, R) - .8), V(B, at(B, R)), V(A, at(A, R))); }
  ring(R - 1.1, R, S); const L = kind === 'yeoseo' ? 9 : 4; for (let i = 0; i < L; i++) ring((R - 1.1) * i / L, (R - 1.1) * (i + 1) / L, kind === 'hanjae' ? RED : T);
  const bush = (a, r, w, h, c) => { const [X, Y] = P(a, r), z = at(a, r) - .05, k = .8 + .4 * rand(Math.round(a * 90 + r * 7)), C = c.map(v => v * k), M = 7; let pr = null; for (const [u, q] of [[1, 0], [.96, .5], [.62, .86], [0, 1]]) { const cur = Array.from({ length: M + 1 }, (_, i) => { const b = i / M * TAU, cx = Math.cos(b), sy = Math.sin(b); return g.v(X + cx * w * u, Y + sy * w * u, z + h * q, ...C.map(v => v * (.6 + .5 * q)), 0, 0, cx * (1 - q), sy * (1 - q), .25 + q); }); if (pr) for (let i = 0; i < M; i++) g.q(pr[i], pr[i + 1], cur[i + 1], cur[i]); pr = cur; } };
  const many = (n, r, w, h, c) => { for (let i = 0; i < n; i++) bush((i + rand(i + r) * .3) / n * TAU, r, w, h, c); }, D = [.022, .045, .014];
  if (kind === 'yeoseo') { many(18, 9, 1.45, 1.9, D); many(20, 15.5, .8, 1.1, D); many(30, 19.5, .75, 1, D); many(40, 23, .7, .95, D); ring(30.6, 31.1, [.03, .035, .025], 0, TAU, .35); for (const [a, b] of [[-1.0, .95], [1.1, 1.45], [1.75, 2.25], [2.9, 3.25], [3.85, 4.1], [4.6, 5.0]]) ring(33.2, 35.8, RED, a, b, .3); const [X, Y] = [x, y]; for (const [w, h0, h1] of [[1.6, .8, 2.2], [.55, 2.2, 5.6]]) { const K = [[-w, -w], [w, -w], [w, w], [-w, w]]; for (let i = 0; i < 4; i++) { const p = K[i], q = K[(i + 1) % 4], n = [(p[0] + q[0]) / 2 / w, (p[1] + q[1]) / 2 / w]; g.q(...[[p, h0], [q, h0], [q, h1], [p, h1]].map(([v, h]) => g.v(X + v[0], Y + v[1], mid + h, .55, .54, .5, 0, 0, ...n, 0))); } g.q(...K.map(v => g.v(X + v[0], Y + v[1], mid + h1, .55, .54, .5))); } }
  else if (kind === 'hanjae') { many(8, 6.2, .8, .9, D); many(5, 2, .8, 1, D); ring(8.4, 8.8, D, 0, TAU, .15); ring(4, 4.3, D, 0, TAU, .15); }
  else { many(9, 3.2, .8, 1, D); many(3, 1, .9, 1.5, D); }
  g.mesh(std({ side: THREE.DoubleSide }), { cast: true });
  if (!t.rot) { t.rot = 1; const n = R > 20 ? 40 : 16; for (let i = 0; i < n; i++) { const A = i / n * TAU, B = (i + 1) / n * TAU, s = [...P(A, R), ...P(B, R), at(A, R) - .8, at(A, R) + 1]; s.x = false; wallIn(s, t); } }
}
/* 한재 고개의 골프연습장 그물: 자리와 모양은 브이월드 3D를 눈으로 보고 어림(그물 꼭대기 높이는 그 화면에서 잰 추정) */
const NET = window.REGION === 'yeosu' ? [{ x: 37340, y: -38945, top: 118, back: [[37312, -38927], [37330, -38927], [37347, -38927], [37365, -38927], [37383, -38927]], front: [[37289, -38971], [37312, -38967], [37335, -38963], [37359, -38959.5], [37383, -38956]] }] : [];
function golf(c) {
  const g = new Geo(), n = new Geo(), W = [.40, .42, .41], beam = (a, b, w) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3().crossVectors(d, Math.abs(d.z) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1)).normalize(), v = new THREE.Vector3().crossVectors(u, d), K = [a, b].map(p => [0, 1, 2, 3].map(i => { const q = i / 4 * TAU + .785, s = Math.cos(q) * w, r = Math.sin(q) * w; return [p[0] + u.x * s + v.x * r, p[1] + u.y * s + v.y * r, p[2] + u.z * s + v.z * r]; })); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, q = (i + 1) / 4 * TAU, N = [0, 1, 2].map(k => u.getComponent(k) * Math.cos(q) + v.getComponent(k) * Math.sin(q)); g.q(...[K[0][i], K[0][j], K[1][j], K[1][i]].map(p => g.v(...p, ...W, 0, 0, ...N))); } };
  const truss = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), k = Math.max(2, Math.round(l / 2.2)), up = Math.abs(b[2] - a[2]) > l * .8, o = up ? [.55, 0, 0] : [0, 0, .9], p = (t, s) => [0, 1, 2].map(i => lerp(a[i], b[i], t) + o[i] * s); beam(p(0, 1), p(1, 1), .1); beam(p(0, -1), p(1, -1), .1); for (let i = 0; i < k; i++) beam(p(i / k, i % 2 ? 1 : -1), p((i + 1) / k, i % 2 ? -1 : 1), .05); }, T = p => [...p, c.top], G = p => [...p, terr(...p) - .5], net = (a, b, d, e) => n.q(...[a, b, d, e].map(p => n.v(...p, .015, .045, .03)));
  for (const L of [c.back, c.front]) for (let i = 0; i < L.length; i++) { truss(G(L[i]), T(L[i])); if (i) { truss(T(L[i - 1]), T(L[i])); net(G(L[i - 1]), G(L[i]), T(L[i]), T(L[i - 1])); } }
  c.back.forEach((p, i) => { truss(T(p), T(c.front[i])); if (i) net(T(c.back[i - 1]), T(p), T(c.front[i]), T(c.front[i - 1])); }); const e = c.back.length - 1; net(G(c.back[e]), G(c.front[e]), T(c.front[e]), T(c.back[e]));
  g.mesh(std({ side: THREE.DoubleSide, roughness: .6 }), { cast: true, recv: false }); n.mesh(std({ side: THREE.DoubleSide, transparent: true, opacity: .5, roughness: 1, envMapIntensity: 0, depthWrite: false }), { recv: false });
}
/* 육교: 자리는 브이월드 항공사진에서 보고 잼. [다리 양 끝, 양쪽 계단이 내려가는 끝, 난간 색]. 높이와 모양은 추정 */
const OVERP = window.REGION === 'yeosu' ? [{ a: [34519.6, -38973.6], b: [34544.2, -38998.5], s: [[34531.5, -38957.5], [34560.5, -39018.5]], c: [.05, .16, .13] }, { a: [37738.1, -41365.8], b: [37755.9, -41386.1], s: [[37748.5, -41354], [37744, -41397]], c: [.20, .23, .25] }, { a: [39114.4, -39815.7], b: [39144.9, -39820.7], s: [[39111.6, -39832], [39147.4, -39804.5]], c: [.30, .31, .32] }, { a: [41260.3, -41787.2], b: [41248, -41814.2], s: [[41274, -41793.5], [41234, -41808.5]], c: [.05, .16, .13] }] : [];
function overpass(o) {
  const g = new Geo(), G = [.34, .36, .36], F = [.20, .19, .18], [ax, ay] = o.a, [bx, by] = o.b; let top = -1e9; for (let i = 0; i <= 12; i++) { const x = lerp(ax, bx, i / 12), y = lerp(ay, by, i / 12), z = terr(x, y); top = Math.max(top, z, roadAt(x, y, z, 0) ? hit.z : z); } top += 5.4;
  const slab = (p, q, z0, z1, w, th, c) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l, K = [[p, z0, -1], [q, z1, -1], [q, z1, 1], [p, z0, 1]], V = (k, d, n) => g.v(k[0][0] + nx * k[2] * w, k[0][1] + ny * k[2] * w, k[1] + d, ...c, 0, 0, ...n); g.q(...K.map(k => V(k, 0, [0, 0, 1]))); g.q(...[...K].reverse().map(k => V(k, -th, [0, 0, -1]))); for (const [i, j, s] of [[0, 1, -1], [2, 3, 1]]) g.q(V(K[i], -th, [nx * s, ny * s, 0]), V(K[j], -th, [nx * s, ny * s, 0]), V(K[j], 0, [nx * s, ny * s, 0]), V(K[i], 0, [nx * s, ny * s, 0])); };
  const run = (p, q, z0, z1) => { slab(p, q, z0, z1, 1.6, .55, G); slab(p, q, z0 + .03, z1 + .03, 1.4, .05, F); const l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / l * 1.55, ny = (q[0] - p[0]) / l * 1.55, n = Math.max(2, Math.round(l / 1.6)); for (const e of [-1, 1]) { const P = [p[0] + nx * e, p[1] + ny * e], Q = [q[0] + nx * e, q[1] + ny * e]; slab(P, Q, z0 + 1.2, z1 + 1.2, .05, .1, o.c); slab(P, Q, z0 + .65, z1 + .65, .03, .06, o.c); for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(P[0], Q[0], t), y = lerp(P[1], Q[1], t), z = lerp(z0, z1, t); slab([x - .04, y], [x + .04, y], z + 1.2, z + 1.2, .04, 1.2, o.c); } } };
  const pier = (x, y, h) => { const z = terr(x, y); slab([x - .35, y], [x + .35, y], h, h, .35, h - z + .5, [.40, .40, .38]); }; run(o.a, o.b, top, top); for (const [k, s] of [[o.a, o.s[0]], [o.b, o.s[1]]]) { pier(k[0], k[1], top - .5); run(k, s, top, terr(...s) + .1); pier(lerp(k[0], s[0], .5), lerp(k[1], s[1], .5), (top + terr(...s)) / 2 - .5); }
  g.mesh(std({ side: THREE.DoubleSide, roughness: .7 }), { cast: true });
}
/* 서시장 골목의 흰 천막 지붕: 자리는 브이월드 3D에서 보고 잼, 높이는 추정 */
const TENT = window.REGION === 'yeosu' ? [[39169.6, -39801], [39168.9, -39811], [39167.7, -39821], [39166.4, -39831], [39165.1, -39841]] : [];
function tents(t) {
  const L = TENT.filter(([x, y]) => x >= t.x0 && x < t.x0 + TS && y >= t.y0 && y < t.y0 + TS); if (!L.length) return; const g = new Geo(), W = [.62, .62, .58];
  for (const [x, y] of L) { const z = terr(x, y), w = 4.7, h0 = z + 6.6, N = 5, at = (a, b, t) => { const r = 1 - t; return [x + a * w * r, y + b * w * r, h0 + 3.6 * t * t * .9 + .36 * t]; }; for (const [a, b, c, d] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) { const nx = (a + c) / 2, ny = (b + d) / 2; for (let i = 0; i < N; i++) { const P = (u, v, t) => g.v(...at(u, v, t), ...W, 0, 0, nx * .5, ny * .5, .8); g.q(P(a, b, i / N), P(c, d, i / N), P(c, d, (i + 1) / N), P(a, b, (i + 1) / N)); } const q = .09, X = x + a * w, Y = y + b * w; for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const V = (e, h) => g.v(X + i * q - j * q * e, Y + j * q + i * q * e, h, .4, .4, .4, 0, 0, i, j, 0); g.q(V(-1, z - .3), V(1, z - .3), V(1, h0), V(-1, h0)); } } }
  g.mesh(std({ side: THREE.DoubleSide, roughness: .8 }), { cast: true });
}
/* 건물 외관: 정부 자료의 용도, 구조, 사용승인 연도(e/*.bin의 다섯 글자)로 벽 재료, 창, 지붕, 1층 모습을 고른다. 색과 창의 자리는 그 시대에 흔한 모습으로 고른 추정이다 */
Object.assign(SETS, { office: [12, 14.4, 4, 4], shop: [16, 3.8, 1, 4], shop2: [16, 3.8, 1, 4], brs: [12, 12.4, 4, 3], vg: [12, 12.4, 4, 2], vgs: [12, 12.4, 4, 3], ho: [10, 6.2, 2, 1], t9: [12, 14.4, 4, 4], t9s: [12, 14.4, 4, 2], al: [12, 14.4, 4, 2], a8: [12, 11.6, 4, 2], a1: [12, 11.6, 4, 2], ab: [12, 11.6, 4, 1], ac: [12, 11.6, 4, 2], sc: [12, 13.2, 4, 4], hk: [9.6, 3.1, 1, 4], ch: [9, 9, 1, 3], sg: [16, 14.4, 4, 4], cd: [12, 14.4, 4, 8], gf: [12, 14.4, 4, 4], os: [24, 5.3, 1, 4], ob: [24, 8, 1, 4], dk: [18, 9.6, 1, 3], br0: [3, 3, 1, 1], st0: [3.6, 3.6, 1, 1] });
const HUE = { brick: ['#b0583f', '#a34f3a', '#b96a50', '#94483a', '#c07a5c', '#a85c48', '#8a4538', '#bd8468', '#a04a34', '#b36248'], brown: ['#8a6a58', '#9a7a66', '#7d6458', '#a08a78'], stone: ['#ded6c8', '#d3cdc3', '#e6e1d6', '#cbb9a6', '#c9c8c4', '#d9c8b6', '#bdb4a8'], tile: ['#f1efe8', '#e9e2d2', '#ecebe6', '#dcd2c0', '#e6d6c6', '#d8dcda', '#e2c9b4', '#cfc6b8', '#c79a84'], paint: ['#ece6d8', '#e3dccb', '#e9e9e4', '#d9d2c4', '#dfe3e0', '#e6d9c2', '#d2cdc2', '#e8cfb8', '#cfdad6', '#d9d9d4'], metal: ['#e4e6e6', '#c6c9ca', '#a4a8aa', '#d9d2c6', '#7d8184', '#eceae4', '#d3d6d6'], modern: ['#f0efeb', '#e6e4de', '#9a9691', '#c9c3b8', '#7c7873', '#b3664c'], office: ['#d9d5cc', '#c7c4bd', '#b8b0a4', '#e0ddd6', '#a8a29a', '#c9b8a6'], school: ['#efe6d2', '#e9ddd0', '#ece9e0', '#e6d2bd', '#dfe3dc'], white: ['#f4f2ec', '#ebe5d8'] };
const TILE_OLD = ['#4a4e54', '#41454b', '#5a5d61', '#4a4e54', '#6a6d70', '#3a3f48', '#b5583e', '#3f6fa8', '#4a7f62', '#8a4a38'];
function skin(b, e) {
  if (!e || e.length < 5) return; const lk = b[7]; if (lk && (lk[0] === 'LM' || lk[0] === 'VH')) return; const c = i => e.charCodeAt(i) - 48, D = i => c(i) < 60 ? c(i) / 60 * Math.PI * 2 : null, u = c(0), s = c(1) & 7, here = c(1) & 8, est = c(1) & 16, y = c(2) ? 1931 + c(2) * 2 : 1985, r = b[6], id = Math.round(r[0] * 7.3 + r[1] * 3.1) % 99991, q = rand(id + 77), size = Math.abs(r.reduce((a, _, i) => i % 2 ? a : a + r[i] * r[(i + 3) % r.length] - r[(i + 2) % r.length] * r[i + 1], 0)) / 2, pk = (k, o = 5) => { const l = HUE[k]; return l[Math.floor(rand(id + o) * l.length)]; }, st = b[1], fl = b[3];
  const red = h => { const v = parseInt(h.slice(1), 16), R = v >> 16, G = v >> 8 & 255; return R - G > 38 && R < 205; }, soft = lk && lk[2] && ['strip', 'villa', 'office', 'tsg', 'ht'].includes(lk[0]) && !(lk[3] > 0), hand = lk && (lk[0] || lk[5]) && !soft, f = b.f = { d: [D(3), D(4)], n: 'gable' }, shoppy = (here || u === 3) && u !== 10 && !(st === 0 && fl > 7); f.shop = shoppy && (u !== 8 || here) && u !== 9;
  if (hand) return; b[7] = undefined; let w = 0, roof = 0; const keep = soft && [0, 0, lk[2], 0, 0, lk[5]];      // 3D 지도에서 눈으로 본 벽색과 지붕색은 그대로 쓴다
  if (st === 3) { f.shop = here && u === 3; f.a = f.b = 'panel'; f.n = 'panel'; return; }
  const brick = soft ? red(lk[2]) : s === 2 || (!s && q < .5), duo = (a, b, n, t) => { f.a = a; f.b = b; f.n = n; w = t; };
  if (u === 14) { duo('ch', 'brs', 'br0', pk('brick')); f.ch = 1; }
  else if (st === 0) { f.apt = 1; if (y < 1994) duo('a8', 'ab', 'gable'); else if (y < 2006) duo('apt', 'ab', 'gable'); else duo('a1', 'ab', 'gable'); f.cor = y < 1996 && fl > 9; if (fl < 5) w = pk('white'); }
  else if (u === 5) duo('sc', 'sc', 'gable', pk('school'));
  else if (u === 3 && fl === 1 && y >= 1996 && size > 220) { duo('os', 'panel', 'panel', '#ffffff'); f.shop = false; }
  else if (u === 3 && here && y >= 1998 && fl > 2 && fl < 9 && q < .4) { duo('sg', 't9s', 'gable', '#f1efe9'); f.shop = false; }
  else if ((u === 4 || u === 9) && y >= 2004 && fl > 4 && q < .4) duo(q < .28 ? 'cd' : 'gf', q < .28 ? 'cd' : 't9s', 'gable', '#f4f4f2');
  else if (u === 3 || u === 13 || u === 12 || u === 11 || (u === 1 || u === 2) && f.shop && fl > 1) {
    if (fl > 6 && y >= 2000) duo(q < .5 ? 'al' : 'strip', q < .5 ? 'al' : 'strip', 'st0', pk(q < .5 ? 'metal' : 'stone')); else if (y < 1996) { if (brick && fl > 1 && q < .62) duo('villa', 'brs', 'br0', pk('brick')); else duo('t9', 't9s', 'gable', pk(fl > 1 ? 'tile' : 'paint')); } else if (y < 2007) duo('strip', 't9s', 'st0', pk('stone')); else if (q < .55) duo('al', 't9s', 'gable', pk('metal')); else if (q < .8) duo('strip', 'vgs', 'st0', pk('stone')); else duo('vg', 'brs', 'br0', pk('brown')); }
  else if (u === 4 || u === 9) { if (y >= 1998 || fl > 14) { const g = fl > 7 && q < .6; duo(g ? 'cw' : 'al', g ? 'cw' : 'al', 'st0', g ? '#dfe5ea' : pk('metal')); } else duo('office', fl > 6 ? 'office' : 't9s', 'gable', pk('office')); }
  else if (u === 7) duo(y < 1995 ? 't9' : 'strip', 't9s', 'gable', pk(y < 1995 ? 'tile' : 'stone'));
  else if (u === 8 || u === 10) fl > 2 ? duo('sc', 't9s', 'gable', pk('office')) : duo('house', 'house', 'gable', pk('paint'));
  else if (fl >= 3) {        // 다가구, 다세대, 연립
    if (y < 2002) brick || q < .75 ? duo('villa', 'brs', 'br0', pk(rand(id + 4) < .85 ? 'brick' : 'brown')) : duo('villa', 'brs', 'br0', pk('stone')); else { q < .22 ? duo('vg', 'brs', 'br0', pk('brick')) : duo('vg', 'vgs', 'st0', pk('stone')); f.pil = !f.shop; } f.bal = y < 2002; }
  else if (s === 1 || y < 1966 && s !== 5) { duo(fl > 1 ? 'house' : 'hk', fl > 1 ? 'house' : 'hk', 'gable', pk('white')); roof = 1; }
  else if (y >= 2003) { duo('house', 'house', 'gable', pk('modern')); roof = q < .45 ? 2 : 0; }
  else if (brick && y > 1974) { duo('ho', 'ho', 'br0', pk('brick')); roof = q < .14 ? 1 : 0; }
  else { duo('house', 'house', 'gable', pk('paint')); roof = q < (y < 1978 ? .42 : .16) ? 1 : 0; }
  if (keep) { if (fl > 1) { if (red(keep[2])) { f.a = 'villa'; f.b = 'brs'; f.n = 'br0'; } else if (f.n === 'br0') { f.a = 'strip'; f.b = 't9s'; f.n = 'gable'; } } roof = 0; }
  f.y = y; f.hip = roof; if (keep) b[7] = keep; else if (w) b[7] = [0, 0, w];
}
let BK; function buildKit() {
  const TINT = { apt: ['#fffaf0', '#f3ead9', '#eef0ee', '#fff6e6'], office: ['#e9e9e6', '#c9cccd', '#ddd3c2', '#b4babd', '#a79c90', '#d2cfc8'], villa: ['#d9cdbd', '#b98468', '#e0dacd', '#c9c9c5', '#a5654e', '#cbbba6', '#b4b5b3', '#dcdcd8'], house: ['#fff8ea', '#efe3cd', '#e3e6e4', '#f2dcc2'], panel: ['#dfe6ea', '#a9bccb', '#e6e2d8', '#b6c6b2', '#8d9aa6'], shop: ['#ffffff'], strip: ['#fff6e4', '#d9cbb8', '#c4b2a0', '#eeeeea', '#b8a698', '#d6dadc'], tsg: ['#fff8ea', '#e2d3bd', '#cdb9a4', '#f0f0ee'], ht: ['#ffffff', '#efe4d2', '#e0d6cc', '#d8dee2'], cw: ['#ffffff', '#dfe8ee'] };
  for (const k in TINT) TINT[k] = TINT[k].map(col); TINT.gable = TINT.apt; const HEX = new Map(), hex = h => { let c = HEX.get(h); if (!c) HEX.set(h, c = col(h)); return c; };
  const ROOF = [[.62, .62, .6], [.36, .5, .4], [.4, .56, .44], [.66, .64, .6], [.5, .52, .54]], TILE = ['#b0503c', '#3f78b4', '#4a4c4e', '#7a4030'].map(col); let L, roofs, skirts, tiles, nums; const nmat = std({ transparent: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, side: THREE.DoubleSide, map: tex(1280, 192, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#3f5674'; g.font = '700 190px "Gothic A1",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 10; i++) g.fillText(i, 128 * i + 64, h / 2 + 8); }) });
  const box = (g, x, y, z, w, d, h, a, c) => { const ca = Math.cos(a), sa = Math.sin(a), B = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([p, q]) => [x + (p * ca - q * sa) / 2, y + (p * sa + q * ca) / 2]); for (let i = 0; i < 4; i++) { const A = B[i], D = B[(i + 1) % 4], l = Math.hypot(D[0] - A[0], D[1] - A[1]) || 1, nx = (D[1] - A[1]) / l, ny = (A[0] - D[0]) / l; g.q(...[[A, 0], [D, 0], [D, h], [A, h]].map(([q, e]) => g.v(q[0], q[1], z + e, ...c, (q[0] + q[1]) / 6, e / 6, nx, ny, 0))); } g.q(...B.map(q => g.v(q[0], q[1], z + h, ...c, q[0] / 6, q[1] / 6))); };
  const build = b => { dress(b); const id = Math.round(b[6][0] * 7.3 + b[6][1] * 3.1) % 99991;
    const [, st, ht, fl, z, nm, r, lk = []] = b, [fs, ss, wt, bf, bt, rt] = lk; if (fs === 'LM') return; if (b.hk) return hanok(roofs, tiles, b, b.hk); if (fs === 'VH') return vinyl(roofs, r, z + .3, ht, rgb(rt)); const n = r.length / 2, cx = r[0], cy = r[1], fx = b.f || {}, kind = fx.a ? fx.a : st === 0 ? 'apt' : st === 1 ? b.ks || 'office' : st === 3 ? 'panel' : fl >= 3 ? 'villa' : 'house', pil = !!fx.pil && fl > 2, low = kind === 'house', shop = b.f ? !!fx.shop && (!fs || bf < 0) && kind !== 'ch' : (!fs || bf < 0) && (st === 1 || (st === 2 && fl >= 3)) && fl > 1, fh = fx.a && kind !== 'ch' ? SETS[kind][1] / SETS[kind][2] : st === 0 ? 2.9 : st === 1 ? (b.ks ? SETS[b.ks][1] / SETS[b.ks][2] : 3.8) : 3.1, gz = z + .5, z1 = shop ? gz + 3.8 : pil ? gz + 2.75 : gz, flat = !b.hip, par = flat ? (st === 3 ? .3 : 1) : 0;
    const floors = shop && fl === 1 && b.f ? 0 : Math.max(1, fl - (shop || pil ? 1 : 0)), top = kind === 'ch' ? z + Math.max(8, ht + 2) : st === 3 || (fs && st) ? z + ht : z1 + floors * fh + (floors ? 0 : .35), tint = k => { if (wt && k !== 'shop') return hex(wt); const t = TINT[k] || TINT.shop; return t[Math.floor(rand(id) * t.length)]; }, du = Math.floor(rand(id + 1) * 8), dv = Math.floor(rand(id + 2) * 4); let big = 0, ba = 0;
    const wall = (set, i, a, c, base, free, own) => { const g = (L[set] ||= new Geo()), [tw, th0, tf, tb] = SETS[set], th = set === 'ch' ? top - z1 : th0, j = (i + 1) % n, x = r[i * 2], y = r[i * 2 + 1], X = r[j * 2], Y = r[j * 2 + 1], len = Math.hypot(X - x, Y - y); if (len < .05) return; const nx = (Y - y) / len, ny = (x - X) / len, bay = tw / tb, k = (free ? len / bay : Math.max(1, Math.round(len / bay))) / tb, u0 = (du + i * 3) % tb / tb, v0 = (fx.a || shop && set !== 'shop' ? 0 : dv % tf / tf) + (base > z1 ? (base - z1) / th : 0), ti = own ? hex(own) : tint(set);
      g.q(...[[x, y, a, 0], [X, Y, a, k], [X, Y, c, k], [x, y, c, 0]].map(([p, o, h, s]) => { const v = g.v(p, o, h, ...ti, u0 + s, v0 + (h - base) / th, nx, ny, 0); g.k.push(h - gz); return v; })); };
    const plain = fx.n || 'gable', isF = new Array(n).fill(false); let any = false; if (b.f) for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = r[j * 2] - r[i * 2], dy = r[j * 2 + 1] - r[i * 2 + 1], a = Math.atan2(-dx, dy); if (Math.hypot(dx, dy) > 2.2) for (const d of fx.d) if (d !== null && Math.cos(a - d) > .72) any = isF[i] = true; }
    if (b.f && !any) { let m = 0, k = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(r[j * 2] - r[i * 2], r[j * 2 + 1] - r[i * 2 + 1]); if (l > m) { m = l; k = i; } } isF[k] = true; } if (shop) b.f && (b.f.F = isF);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, dx = r[j * 2] - r[i * 2], dy = r[j * 2 + 1] - r[i * 2 + 1], len = Math.hypot(dx, dy); if (len > big) { big = len; ba = Math.atan2(dy, dx); }
      const narrow = st === 0 ? len < 11.5 : len < 3, set = narrow && !(fs && st) ? ss || plain : fs || (!fx.a ? kind : fx.apt ? (-dx / len < .25 ? kind : fx.cor && len > 38 ? 'ac' : 'ab') : isF[i] ? kind : fx.b), front = !b.f || isF[i], free = narrow || st === 3 || !!fs && !!st, zb = z1 + Math.max(0, bf || 0) * fh; const sd = lk[6] && lk[6][Math.abs(dx) > Math.abs(dy) ? dx < 0 ? 0 : 2 : dy > 0 ? 1 : 3]; if (sd) { const g = sd[2] ? Math.min(top, z1 + SETS[sd[2]][1]) : z1; if (g > z1) wall(sd[2], i, z1, g, z1, false, '#ffffff'); if (g < top) wall(sd[0], i, g, top, g, len < 3, sd[1] || '#ffffff'); } else { if (bf > 0) wall(set, i, z1, Math.min(zb, top), z1, free, bt); if (zb < top) wall(set, i, zb, top, z1, free); } if (st === 3 || narrow && !shop && !pil) wall(set, i, z, z1, z1, true); else if (pil) wall(plain, i, z, gz, gz, true); else if (!shop) wall(plain, i, z, z1, z1, true); if (narrow && shop && !b.f) wall(set, i, z, z1, z1, true);
      if (shop) { const sh = front && len >= 3; wall(sh ? id % 5 < (fx.y < 1996 ? 4 : 1) && b.f ? 'shop2' : 'shop' : len < 3 || st === 3 ? plain : fx.b || 'gable', i, gz, z1, sh || len < 3 ? gz : z1, len < 3); wall(plain, i, z, gz, gz, true); } if (par) wall(st === 3 ? 'panel' : plain, i, top, top + par, top, true);
      if (len > .5) { const g = skirts, nx = dy / len, ny = -dx / len, e = 2.6, P = [[r[i * 2], r[i * 2 + 1], .62], [r[j * 2], r[j * 2 + 1], .62], [r[j * 2] + nx * e, r[j * 2 + 1] + ny * e, 0], [r[i * 2] + nx * e, r[i * 2 + 1] + ny * e, 0]]; g.q(...P.map(([x, y, a]) => { const v = g.v(x, y, terr(x, y) + .05, 0, 0, 0); g.k.push(a); return v; })); }
    }
    if (b.num) { const F = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n; F.push([i, j, Math.hypot(r[j * 2] - r[i * 2], r[j * 2 + 1] - r[i * 2 + 1])]); } const nar = F.filter(f => f[2] > 6 && f[2] < 16).sort((a, b) => b[2] - a[2]).slice(0, 4), use = nar.length > 1 ? nar : F.sort((a, b) => b[2] - a[2]).slice(0, 2);
      for (const [i, j, l] of use) { const dx = (r[j * 2] - r[i * 2]) / l, dy = (r[j * 2 + 1] - r[i * 2 + 1]) / l, hh = Math.min(3.4, l * .42), ww = hh * .6, k = b.num.length, z0 = top - 1.2 - hh, cx = (r[i * 2] + r[j * 2]) / 2 + dy * .09, cy = (r[i * 2 + 1] + r[j * 2 + 1]) / 2 - dx * .09; for (let q = 0; q < k; q++) { const a = (q - k / 2) * ww, d = +b.num[q]; nums.q(...[[a, 0, 0, 0], [a + ww, 0, 1, 0], [a + ww, hh, 1, 1], [a, hh, 0, 1]].map(([p, h, u, v]) => nums.v(cx + dx * p, cy + dy * p, z0 + h, 1, 1, 1, (d + u) / 10, v, dy, -dx, 0))); } } }
    const o = []; let mx = 0, my = 0; for (let i = 0; i < n; i++) { o.push(new THREE.Vector2(r[i * 2], r[i * 2 + 1])); mx += r[i * 2] / n; my += r[i * 2 + 1] / n; }
    if (!flat) {           // 작은 주택은 모임지붕
      const g = tiles, c = hex(rt), H = b.hip.map(p => new THREE.Vector2(...p)), l0 = H[0].distanceTo(H[1]), l1 = H[1].distanceTo(H[2]), q = l0 > l1 ? H : [H[1], H[2], H[3], H[0]], C = H[0].clone().add(H[2]).multiplyScalar(.5), sh = Math.min(l0, l1), rh = Math.min(2.4, sh * .32), E = q.map(p => p.clone().sub(C).multiplyScalar(1 + .9 / (p.distanceTo(C) || 1)).add(C)), mid = (a, b) => a.clone().add(b).multiplyScalar(.5), a = mid(q[3], q[0]), d = mid(q[1], q[2]), ln = a.distanceTo(d) || 1, k = Math.min(.45, sh * .42 / ln), A = a.clone().lerp(d, k), D = d.clone().lerp(a, k);
      const face = (...P) => { const e1 = P[1], e0 = P[0], e2 = P[2], ux = e1[0] - e0[0], uy = e1[1] - e0[1], uz = e1[2] - e0[2], vx = e2[0] - e0[0], vy = e2[1] - e0[1], vz = e2[2] - e0[2]; let N = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const m = Math.hypot(...N) || 1; N = N.map(w => w / m); const l = Math.hypot(ux, uy) || 1, I = P.map(p => g.v(...p, ...c, ((p[0] - e0[0]) * ux + (p[1] - e0[1]) * uy) / l / 1.2, (p[2] - top) * 1.6, ...N)); for (let i = 2; i < I.length; i++) g.i.push(I[0], I[i - 1], I[i]); }, t3 = (p, h) => [p.x, p.y, top + h];
      face(t3(E[0], -.1), t3(E[1], -.1), t3(D, rh), t3(A, rh)); face(t3(E[2], -.1), t3(E[3], -.1), t3(A, rh), t3(D, rh)); face(t3(E[1], -.1), t3(E[2], -.1), t3(D, rh)); face(t3(E[3], -.1), t3(E[0], -.1), t3(A, rh)); return;
    }
    if (fx.a && st !== 3) { const wc = wt ? hex(wt).map(v => v * .92) : [.8, .78, .73], stone = [.74, .72, .67], A = o.reduce((a, p, i) => { const q = o[(i + 1) % n]; return a + p.x * q.y - q.x * p.y; }, 0) / 2, K = MOBILE ? 0 : 1;
      if (pil && A > 0) { const k = roofs.p.length / 3; for (const q of o) roofs.v(q.x, q.y, z1, .5, .48, .45, q.x / 6, q.y / 6, 0, 0, -1); for (const f of THREE.ShapeUtils.triangulateShape(o, [])) roofs.i.push(f[0] + k, f[2] + k, f[1] + k); const g = roofs.p.length / 3; for (const q of o) roofs.v(q.x, q.y, gz, .5, .5, .5, q.x / 6, q.y / 6); for (const f of THREE.ShapeUtils.triangulateShape(o, [])) roofs.i.push(...f.map(v => v + g));
        for (let i = 0; i < n; i++) { const p = o[i], q = o[(i + 1) % n], l = p.distanceTo(q); if (l < 2) continue; const m = Math.max(1, Math.round(l / 5)), dx = (q.x - p.x) / l, dy = (q.y - p.y) / l; for (let u = 0; u < m; u++) { const e = u * l / m + .35; box(roofs, p.x + dx * e - dy * .35, p.y + dy * e + dx * .35, gz, .5, .5, 2.75, Math.atan2(dy, dx), stone); } } box(roofs, mx, my, gz, Math.min(3.4, big * .35), 2.8, 2.75, ba, wc); }
      if (fx.bal && K && fl < 6) for (let i = 0; i < n; i++) if (isF[i]) { const p = o[i], q = o[(i + 1) % n], l = p.distanceTo(q); if (l < 6.5) continue; const dx = (q.x - p.x) / l, dy = (q.y - p.y) / l, a = Math.atan2(dy, dx), w = Math.min(3.6, l * .36), at = rand(id + 31) < .5 ? w / 2 + .5 : l - w / 2 - .5; for (let f = shop ? 0 : 1; f < floors; f++) { const Z = z1 + f * fh, cx = p.x + dx * at, cy = p.y + dy * at; if (Z - terr(cx + dy, cy - dx) < 2.4) continue; box(roofs, cx + dy * .5, cy - dx * .5, Z - .14, w, 1, .14, a, stone); box(roofs, cx + dy * .95, cy - dx * .95, Z, w, .1, .95, a, f % 2 ? wc : wc.map(v => v * .96)); for (const e of [-1, 1]) box(roofs, cx + dx * e * (w / 2 - .05) + dy * .5, cy + dy * e * (w / 2 - .05) - dx * .5, Z, .1, 1, .95, a, wc); } break; }
      if (flat && K && kind !== 'ch' && st !== 0) for (let i = 0; i < n; i++) if (isF[i] || i === 0) { const p = o[i], q = o[(i + 1) % n], l = p.distanceTo(q); if (l < 3) continue; const dx = (q.x - p.x) / l, dy = (q.y - p.y) / l; box(roofs, (p.x + q.x) / 2 + dy * .1, (p.y + q.y) / 2 - dx * .1, top + par - .14, l + .3, .42, .16, Math.atan2(dy, dx), stone); }
      if (shop && K) for (let i = 0; i < n; i++) if (isF[i]) { const p = o[i], q = o[(i + 1) % n], l = p.distanceTo(q); if (l < 3) continue; const dx = (q.x - p.x) / l, dy = (q.y - p.y) / l; box(roofs, (p.x + q.x) / 2 + dy * .16, (p.y + q.y) / 2 - dx * .16, z1 - .2, l, .34, .18, Math.atan2(dy, dx), stone); }
      if (fx.ch) { let e = isF.indexOf(true), p = o[e], q = o[(e + 1) % n], l = p.distanceTo(q) || 1, dx = (q.x - p.x) / l, dy = (q.y - p.y) / l, X = (p.x + q.x) / 2 - dy * 2, Y = (p.y + q.y) / 2 + dx * 2, a = Math.atan2(dy, dx), h = top + 6; box(roofs, X, Y, top, 3.4, 3.4, 6, a, wc); box(roofs, X, Y, h, 2.2, 2.2, 1.6, a, stone); box(roofs, X, Y, h + 1.6, 1, 1, 1.6, a, stone); box(roofs, X, Y, h + 3.2, .16, .16, 2.6, a, [.93, .93, .93]); box(roofs, X, Y, h + 4.7, 1.3, .16, .16, a, [.93, .93, .93]); } }
    const rc = rt ? hex(rt) : roofOf(b), rg = roofs, k = rg.p.length / 3; for (const q of o) rg.v(q.x, q.y, top, ...rc, q.x / 9, q.y / 9); for (const f of THREE.ShapeUtils.triangulateShape(o, [])) rg.i.push(...f.map(v => v + k));
    const inside = (x, y) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) if (o[i].y > y !== o[j].y > y && x < (o[j].x - o[i].x) * (y - o[i].y) / (o[j].y - o[i].y) + o[i].x) c = !c; return c; };
    if (st === 0 && fl > 9 && big > 26) { const ux = Math.cos(ba), uy = Math.sin(ba), m = Math.max(1, Math.round(big / 24)), I = r.reduce((a, _, i) => { if (i % 2) return a; const u = r[i] * ux + r[i + 1] * uy, v = r[i + 1] * ux - r[i] * uy; return [Math.min(a[0], u), Math.max(a[1], u), Math.min(a[2], v), Math.max(a[3], v)]; }, [1e9, -1e9, 1e9, -1e9]), wc = wt ? hex(wt) : [.95, .92, .86]; for (let i = 0; i < m; i++) for (const q of [.72, .5, .3]) { const u = lerp(I[0], I[1], (i + .5) / m), v = lerp(I[2], I[3], q), x = u * ux - v * uy, y = u * uy + v * ux; if (!inside(x, y) || !inside(x + ux * 2.4, y + uy * 2.4) || !inside(x - ux * 2.4, y - uy * 2.4)) continue; box(rg, x, y, top, 4.6, 4.2, 4.2, ba, wc); break; } }
    else if (st === 0 && fl > 9) { if (inside(mx, my)) { box(rg, mx, my, top, 7, 5, 3.6, ba, [.95, .92, .86]); box(rg, mx, my, top + 3.6, 3, 3, 1.4, ba, [.8, .8, .78]); } }
    else if (big > 7) for (let i = 0; i < 4; i++) { const a = rand(id * 5 + i) * 6.3, d = big * .28 * rand(id * 7 + i), x = mx + Math.cos(a) * d, y = my + Math.sin(a) * d; if (inside(x, y) && inside(x + 1, y + 1) && inside(x - 1, y - 1)) i === 0 && st !== 3 && kind !== 'ch' ? (box(rg, x, y, top, 3, 3.4, 2.5, ba, wt && fx.a ? hex(wt).map(v => v * .9) : [.88, .85, .8]), box(rg, x, y, top + 2.5, 3.5, 3.9, .16, ba, [.7, .69, .65]), fx.y < 2002 && fx.a && rand(id + 41) < .38 && (box(rg, x, y, top + 2.66, 1.5, 1.5, .25, ba, [.5, .5, .5]), box(rg, x, y, top + 2.91, 1.35, 1.35, 1.35, ba, rand(id + 42) < .6 ? [.86, .62, .12] : [.16, .36, .66]))) : box(rg, x, y, top, 1.1, .8, 1, ba, [.86, .87, .87]); }
  };
  const wm = {}, rm = std({ map: TT('concrete') }), tm = std({ roughness: .75, side: THREE.DoubleSide, map: tex(64, 64, (g, w) => { const l = g.createLinearGradient(0, 0, w, 0); l.addColorStop(0, '#777'); l.addColorStop(.35, '#fff'); l.addColorStop(1, '#999'); g.fillStyle = l; g.fillRect(0, 0, w, w); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 56, w, 8); }) }), sm = inject(new THREE.MeshBasicMaterial({ color: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, side: THREE.DoubleSide }), { head: 'attribute float k;varying float vk;', vert: 'vk=k;', body: 'diffuseColor.a=vk*vk*1.3;' }); tm.map.repeat.set(4, 2);
  BK = { begin() { L = {}; roofs = new Geo(1); skirts = new Geo(); tiles = new Geo(); nums = new Geo(); }, build, *end() { const a = L, b = roofs, c = tiles, d = skirts, e = nums; e.mesh(nmat, { recv: false, far: MOBILE ? 350 : 700 }); for (const k in a) { a[k].mesh(wm[k] ||= wallMat(k), { cast: true }); yield; } b.mesh(rm, { cast: true }); c.mesh(tm, { cast: true }); d.mesh(sm, { recv: false, far: MOBILE ? 300 : 500 }); yield; } };
}
function* buildingsOf(t) { BK.begin(); let c = 0; for (const b of t.B) { BK.build(b); if (++c % 20 === 0) yield; } yield* BK.end(); }
function merge(parts) { const g = new Geo(); for (const [geo, c, mt] of parts) { const q = geo.index ? geo.toNonIndexed() : geo; if (mt) q.applyMatrix4(mt); q.computeVertexNormals(); const p = q.attributes.position, n = q.attributes.normal, k = g.p.length / 3; for (let i = 0; i < p.count; i++) { g.p.push(p.getX(i), p.getY(i), p.getZ(i)); g.n.push(n.getX(i), n.getY(i), n.getZ(i)); g.c.push(...c); g.i.push(k + i); } } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); b.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3)); return b; }
const T3 = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
/* 나무 */
const KIND = [], NEAR = MOBILE ? 60 : 95, NEARN = MOBILE ? 70 : 170, uNear = { value: NEAR };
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
function treeKit() {
  const wm = std({ map: TT('bark') }), grey = c => new THREE.Color(c);
  ['oak', 'aspen', 'pine'].forEach((n, i) => { const lm = new THREE.MeshStandardMaterial({ map: TT('leaf_' + n), vertexColors: true, alphaTest: .42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .75, envMapIntensity: .75, color: ['#c9d6a8', '#e6d9a0', '#b9cfa4'][i] });
    lm.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;float faceDirection=1.;').replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*vec3(.16,.17,.06);\n#include <opaque_fragment>'); };
    const g = treeGeo(n, i * 100 + 7), im = shoot(g, lm, wm, grey(['#3d4f22', '#8a6d1e', '#2c3c1c'][i])), wood = new THREE.InstancedMesh(g[0], wm, NEARN), leaf = new THREE.InstancedMesh(g[1], lm, NEARN); for (const m of [wood, leaf]) { m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); }
    const h = g[2], q = new THREE.PlaneGeometry(h, h); q.translate(0, h / 2, 0); const bm = new THREE.MeshLambertMaterial({ map: im, alphaTest: .3, alphaToCoverage: true, side: THREE.DoubleSide, color: ['#cfdcae', '#ecdfa6', '#bfd5aa'][i] });
    bm.onBeforeCompile = s => { s.uniforms.nr = uNear; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float nr;').replace('#include <project_vertex>', 'vec4 wc=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);float sc=length(instanceMatrix[1].xyz);vec2 dv=cameraPosition.xz-wc.xz;float dl=length(dv);dv/=max(dl,.01);vec3 W=wc.xyz+vec3(dv.y,0.,-dv.x)*transformed.x*sc+vec3(0.,transformed.y*sc,0.);if(dl<nr)W=vec3(0.,-9e3,0.);vec4 mvPosition=viewMatrix*vec4(W,1.);gl_Position=projectionMatrix*mvPosition;').replace('#include <defaultnormal_vertex>', 'vec2 td=cameraPosition.xz-instanceMatrix[3].xz-modelMatrix[3].xz;vec3 transformedNormal=normalize((viewMatrix*vec4(td.x,40.+length(td)*1.3,td.y,0.)).xyz);').replace('#include <worldpos_vertex>', '#if defined(USE_SHADOWMAP)||NUM_SPOT_LIGHT_COORDS>0\nvec4 worldPosition=vec4(W,1.);\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 mc=texture2D(map,vMapUv);mc.a*=1.+clamp(log2(length(fwidth(vMapUv))*512.),0.,5.)*.28;diffuseColor*=mc;').replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*vec3(.26,.3,.3);\n#include <opaque_fragment>').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;float faceDirection=1.;'); };
    KIND.push({ h, im, wood, leaf, q, bm }); });
}
function* treesOf(t) {
  const d = t.d_.t || [], l = [[], [], []], put = (x, y, z, s, i) => { const st = s === .75, k = st ? (rand(i) < (window.REGION === 'yeosu' ? .12 : .55) ? 1 : 0) : rand(i) < .5 ? 2 : rand(i) < .93 ? 0 : 1, o = { x, y, z: z - .1, s: (st ? .8 : s * .95) * (.85 + .3 * rand(i + 4)), a: rand(i + 1) * 6.28, c: .8 + .4 * rand(i + 2), k, t }, kk = key(x, y); l[k].push(o); push(treeHash, kk, o); t.kt.add(kk); }, sd = t.i * 77.3 + t.j * 31.7;
  const U = t.d_.u || '', real = t.d_.g, N64 = i => U.charCodeAt(i) - 35 - (U.charCodeAt(i) > 92 ? 1 : 0); if (real) for (let i = 0; i < U.length; i += 5) {
    const x = t.x0 + (N64(i) * 90 + N64(i + 1)) / 10, y = t.y0 + (N64(i + 2) * 90 + N64(i + 3)) / 10, h = N64(i + 4), q = sd + i * .71, r = rand(q), z = terr(x, y); if (inRoad(x, y, z, null)) continue; const k = r < .1 ? 1 : r < .28 ? 2 : 0, o = { x, y, z: z - .1, s: clamp((h + .5) / KIND[k].h, .38, 2.3), a: rand(q + 1) * 6.28, c: .8 + .4 * rand(q + 2), k, t }, kk = key(x, y); l[k].push(o); push(treeHash, kk, o); t.kt.add(kk); if (i % 1500 === 0) yield; }
  for (let i = 0; i < d.length; i += 4) put(t.x0 + d[i] / 10, t.y0 + d[i + 1] / 10, d[i + 2], d[i + 3], sd + i); yield;
  for (let j = 0; j < 40; j++) { for (let i = 0; i < 40; i++) { const k = j * 41 + i, q = sd + k * 3.7; if (t.C[k] !== 1 || rand(q) > (MOBILE ? .45 : .8)) continue; const x = t.x0 + clamp((i + rand(q + .3) - .3), .1, 39.9) * 12.5, y = t.y0 + clamp((j + rand(q + .6) - .3), .1, 39.9) * 12.5; if (segHash.get(key(x, y))?.length || wallHash.get(key(x, y))?.length) continue; put(x, y, terr(x, y), 1.05 + rand(q + .9) * .55, q); } if (j % 10 === 9) yield; }      // 숲에는 화면용 나무를 더 심는다
  const freeT = (x, y, z, d, w) => farWall(x, y, z, w) && !inRoad(x, y, z, null) && !(treeHash.get(key(x, y)) || []).some(o => Math.hypot(o.x - x, o.y - y) < d);
  // 가로수는 8m 간격(위치는 추정), 단지 안에는 나무를 흩어 심는다
  if (!real) for (const e of t.R) { if (e.link || e.el || e.dp || e.c < 1 || e.c > 5 || e.c === 5 && e.w < 9 || e.L < 40 || isUnder(e) || window.BM && inTown(e.p[0], e.p[1])) continue; for (let s = 16; s < e.L - 15; s += 8) for (const d of e.one ? [1] : [1, -1]) { const p = at(e, s, d, e.w / 2 + 1.25), x = p.x, y = p.y, z = p.z, g = terr(x, y); if (Math.abs(g - z) < .8 && freeT(x, y, z, 5.5, 1.7)) put(x, y, Math.max(g, z), .75, e.id + s * 1.3 + d); } yield; }
  if (!real) for (const k of t.gr || []) for (let n = 0; n < 2; n++) { const q = sd + k * 2.3 + n * 91; if (rand(q) > .42) continue; const x = t.x0 + clamp(k % 41 + rand(q + .2) - .5, .1, 39.9) * 12.5, y = t.y0 + clamp((k / 41 | 0) + rand(q + .5) - .5, .1, 39.9) * 12.5, z = terr(x, y); if (freeT(x, y, z, 4, 2.6)) put(x, y, z, .8 + rand(q + .8) * .2, q); } yield;
  const c = new THREE.Color(); for (let k = 0; k < 3; k++) { const K = KIND[k], m = inst(K.q, K.bm, l[k].map(o => T3(o.x, o.z, -o.y, o.s, o.s, o.s)), { recv: false, pad: 12 }); if (m) l[k].forEach((o, i) => m.setColorAt(i, c.setScalar(o.c))); yield; } treeAt[0] = 1e9;
}
let treeAt = [1e9, 0];
function nearTrees(force) {
  const x = cam.position.x, y = -cam.position.z; if (!force && Math.hypot(x - treeAt[0], y - treeAt[1]) < 5) return; treeAt = [x, y]; const all = [], r = Math.ceil(NEAR / CELL), ox = Math.round(x), oy = Math.round(y); for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const o of treeHash.get(key(x + i * CELL, y + j * CELL)) || []) { const d = Math.hypot(o.x - x, o.y - y); if (d < NEAR + 5) all.push([d, o]); }
  all.sort((a, b) => a[0] - b[0]); const n = [0, 0, 0], c = new THREE.Color(); let lim = NEAR; for (const [d, o] of all) { const K = KIND[o.k]; if (n[o.k] >= NEARN) { lim = Math.min(lim, d); break; } const m = T3(o.x - ox, o.z, oy - o.y, o.s, o.s, o.s, 0, o.a); K.wood.setMatrixAt(n[o.k], m); K.leaf.setMatrixAt(n[o.k], m); K.leaf.setColorAt(n[o.k]++, c.setScalar(o.c)); }
  uNear.value = lim; KIND.forEach((K, i) => { K.wood.count = K.leaf.count = n[i]; for (const m of [K.wood, K.leaf]) { m.position.set(ox, 0, -oy); m.updateMatrix(); m.updateMatrixWorld(true); m.instanceMatrix.needsUpdate = true; } if (K.leaf.instanceColor) K.leaf.instanceColor.needsUpdate = true; });
}
/* 가로등, 전봇대와 전선(위치는 추정) */
let PK; function poleKit() {
  const steel = [.42, .44, .45], conc = [.5, .49, .46], dark = [.06, .06, .065]; PK = { m: std({ roughness: .6, metalness: .2 }), w: new THREE.LineBasicMaterial({ color: '#15171a', transparent: true, opacity: .75 }),
    lamp: merge([[new THREE.CylinderGeometry(.06, .11, 8.6, 8), steel, T3(0, 4.3, 0)], [new THREE.CylinderGeometry(.045, .05, 2.3, 6), steel, T3(0, 8.75, -1.05, 1, 1, 1, Math.PI / 2 - .12)], [new THREE.BoxGeometry(.28, .09, .75), [.5, .5, .5], T3(0, 8.9, -2.3)], [new THREE.CylinderGeometry(.17, .19, .4, 8), steel, T3(0, .2, 0)]]),
    pole: merge([[new THREE.CylinderGeometry(.12, .19, 8.6, 10), conc, T3(0, 4.3, 0)], [new THREE.BoxGeometry(.09, .09, 1.7), steel, T3(0, 7.8, 0)], [new THREE.CylinderGeometry(.24, .24, .8, 10), [.4, .42, .42], T3(.34, 6.9, 0)], [new THREE.BoxGeometry(.3, .5, .22), [.6, .6, .57], T3(-.24, 5.7, 0)], [new THREE.CylinderGeometry(.197, .2, 1.4, 10), [.75, .6, .08], T3(0, 1, 0)], [new THREE.BoxGeometry(.06, .2, .06), dark, T3(0, 7.95, .7)], [new THREE.BoxGeometry(.06, .2, .06), dark, T3(0, 7.95, -.7)]])
  };
}
function* polesOf(t) {
  const lamp = [], pole = [], wire = [], clear = (x, y, z) => { if (inRoad(x, y, z, null)) return false; for (const s of wallHash.get(key(x, y)) || []) { const dx = s[2] - s[0], dy = s[3] - s[1], t = clamp(((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1); if (Math.hypot(x - s[0] - t * dx, y - s[1] - t * dy) < .5) return false; } return true; }; let c = 0;
  for (const e of t.R) { if (e.link || e.dp || e.L < 24 || isUnder(e) || crossing(e)) continue; const major = e.c >= 1 && e.c <= 4, alley = e.c === 5 || e.c === 6; if (!major && !alley || alley && inTown(e.p[0], e.p[1])) continue; let prev = null; const gap = major ? 32 : 30;
    for (let s = 12; s < e.L - 6; s += gap) for (const d of major && !e.one ? [1, -1] : [1]) { const p = at(e, s, d, e.w / 2 + (major ? .75 : .35)); if (!clear(p.x, p.y, p.z)) { prev = null; continue; } if (major) lamp.push(T3(p.x, p.z, -p.y, 1, 1, 1, 0, p.a)); else { pole.push(T3(p.x, p.z, -p.y, 1, 1, 1, 0, p.a)); if (prev) for (const [h, o] of [[7.9, .7], [7.9, 0], [7.9, -.7], [6.4, .12], [6.1, .12], [5.8, .12]]) { let q = null; for (let i = 0; i <= 6; i++) { const k = i / 6, w = [lerp(prev.x, p.x, k) + Math.sin(p.a) * o - OX, lerp(prev.z, p.z, k) + h - 2.2 * k * (1 - k), OY - lerp(prev.y, p.y, k) + Math.cos(p.a) * o]; if (q) wire.push(...q, ...w); q = w; } } prev = { ...p }; } } if (++c % 40 === 0) yield; }
  const far = MOBILE ? 400 : 700; inst(PK.lamp, PK.m, lamp, { cast: 1, far }); inst(PK.pole, PK.m, pole, { cast: 1, far });
  if (wire.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); const m = new THREE.LineSegments(g, PK.w); g.computeBoundingSphere(); m.position.set(OX, 0, -OY); add(m, 300); } yield;
}
/* 정류장, 담장, 간판 */
let stopsOf, FM;
function* thingsOf(t) {
  const d = t.d_; if (d.q?.length) stopsOf(d.q.map(q => [q[0], q[1], q[2], q[3], q[5]])); yield; if (d.y?.length) fences(d.y, w => wallIn(w, t)); yield;
  const mk = (txt, bg, x, y, z) => t.labels.push({ txt, bg, x, y, z, s: null }); const put = []; for (const [n, x, y, z] of d.p || []) { if (put.some(q => Math.hypot(q[0] - x, q[1] - y) < 8)) continue; put.push([x, y]); t.labels.push({ txt: n, x, y, z, s: null, wall: true }); }      // 간판이 겹치지 않게 8m 안에는 하나만
  for (const b of t.B) if (b[5] && isNaN(b[5]) && b[2] < 40 && !/^\d+동?$/.test(b[5])) { let x = 0, y = 0; for (let i = 0; i < b[6].length; i += 2) { x += b[6][i]; y += b[6][i + 1]; } const n = b[6].length / 2; mk(b[5], '#23364a', x / n, y / n, b[4] + b[2] + 2); }
  for (const [x, y, , z, n] of d.q || []) if (n) mk('버스 ' + n, '#1f64b4', x, y, z + 4.3);
}
function fences(walls, addWall) {
  const A = new Geo(), B = new Geo(), P = new Geo(), c = [.74, .73, .69], cap = [.6, .59, .56], w1 = [1, 1, 1], gr = [.42, .45, .44];
  for (const [solid, , p] of walls) { let u = 0; const h = solid ? 2.7 : 2.4; for (let i = 0; i + 3 < p.length; i += 3) {
    const [x, y, z, X, Y, Z] = p.slice(i, i + 6), l = Math.hypot(X - x, Y - y); if (l < .1) continue; const nx = (Y - y) / l, ny = (x - X) / l, t = solid ? .14 : 0, g = solid ? A : B, f = P => solid ? P / 3 : P / 2.4;
    for (const s of solid ? [1, -1] : [1]) { const q = [[x, y, z - .6, u], [X, Y, Z - .6, u + l], [X, Y, Z + h, u + l], [x, y, z + h, u]].map(([a, b, d, v], k) => g.v(a + nx * t * s, b + ny * t * s, d, ...(solid ? c : w1), f(v), k < 2 ? 0 : f(h + .6), nx * s, ny * s, 0)); g.q(...q); }
    if (solid) g.q(g.v(x - nx * .2, y - ny * .2, z + h, ...cap), g.v(X - nx * .2, Y - ny * .2, Z + h, ...cap), g.v(X + nx * .2, Y + ny * .2, Z + h, ...cap), g.v(x + nx * .2, y + ny * .2, z + h, ...cap));
    else { const k = P, n = Math.max(1, Math.round(l / 3)); for (let j = 0; j < n; j++) { const a = lerp(x, X, j / n), b = lerp(y, Y, j / n), d = lerp(z, Z, j / n); for (const [ex, ey] of [[.05, 0], [0, .05]]) k.q(k.v(a - ex, b - ey, d - .4, ...gr, 0, 0, ey * 20, ex * 20, 0), k.v(a + ex, b + ey, d - .4, ...gr, 0, 0, ey * 20, ex * 20, 0), k.v(a + ex, b + ey, d + h + .1, ...gr, 0, 0, ey * 20, ex * 20, 0), k.v(a - ex, b - ey, d + h + .1, ...gr, 0, 0, ey * 20, ex * 20, 0)); } }
    addWall([x, y, X, Y, Math.min(z, Z) - 1, Math.max(z, Z) + h]); u += l; } }
  if (!FM) { const D = THREE.DoubleSide, net = tex(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#8f9a96'; g.lineWidth = 2.2; g.beginPath(); for (let i = -128; i <= 256; i += 16) { g.moveTo(i, 0); g.lineTo(i + 128, 128); g.moveTo(i, 0); g.lineTo(i - 128, 128); } g.stroke(); }); FM = [std({ map: TT('concrete'), side: D }), std({ map: net, transparent: true, depthWrite: false, side: D, roughness: .6 }), std({ side: D, roughness: .6, metalness: .3 })]; }
  [A, B, P].forEach((g, i) => g.mesh(FM[i], { cast: !i, far: MOBILE ? 400 : 700 }));
}
const SIGNS = [['#f4f3ee', '#1d2a44'], ['#1f3f6e', '#fff'], ['#b3261e', '#fff'], ['#f4f3ee', '#a3201a'], ['#22252a', '#f0dcae'], ['#17614a', '#fff']];
function wallSign(l) {               // 실제 상호를 벽에 붙인 간판으로 그린다(모양은 임의)
  let b = null, bd = 6; for (const s of wallHash.get(key(l.x, l.y)) || []) { if (s[6] && s[6].f && s[6].f.F && !s[6].f.F[s[7]]) continue; const dx = s[2] - s[0], dy = s[3] - s[1], L = Math.hypot(dx, dy), t = clamp(((l.x - s[0]) * dx + (l.y - s[1]) * dy) / (L * L + 1e-9), 0, 1), d = Math.hypot(l.x - s[0] - t * dx, l.y - s[1] - t * dy) - Math.min(L, 6) * .05; if (d < bd && L > 2) { bd = d; b = [s, dx / L, dy / L, t, L]; } }
  const B = b && b[0][6]; if (B && B.f && B.f.shop) { const [s, dx, dy, t, L] = b, nb = Math.max(1, Math.round(L / 4)), bw = L / nb, k = clamp(Math.floor(t * nb), 0, nb - 1), W = bw * .92, H = .78, c = document.createElement('canvas'), g = c.getContext('2d'), pq = SIGNS[Math.floor(rand(l.x) * SIGNS.length)]; c.width = 512; c.height = Math.round(512 * H / W); let fs = c.height * .62; const F = () => '700 ' + fs + 'px "Gothic A1","Malgun Gothic",sans-serif'; g.font = F(); const m0 = g.measureText(l.txt).width; if (m0 > 470) { fs *= 470 / m0; g.font = F(); } g.fillStyle = pq[0]; g.fillRect(0, 0, 512, c.height); g.fillStyle = pq[1]; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(l.txt, 256, c.height * .53);
    const T = new THREE.CanvasTexture(c); T.colorSpace = THREE.SRGBColorSpace; T.anisotropy = ANI; const face = new THREE.MeshStandardMaterial({ map: T, roughness: .45, emissive: '#fff', emissiveMap: T, emissiveIntensity: .1 }), side = new THREE.MeshStandardMaterial({ color: pq[0], roughness: .6 }), m = new THREE.Mesh(new THREE.BoxGeometry(W, H, .2), [side, side, side, side, face, side]), u = (k + .5) * bw; m.position.copy(V(s[0] + dx * u + dy * .12, s[1] + dy * u - dx * .12, B[4] + .5 + 3.11)); m.rotation.y = Math.atan2(dy, dx); scene.add(m); return m; }
  const [bg, fg] = SIGNS[Math.floor(rand(l.x) * SIGNS.length)], c = document.createElement('canvas'), g = c.getContext('2d'), f = '700 76px "Gothic A1","Malgun Gothic",sans-serif'; g.font = f; const w = c.width = Math.ceil(g.measureText(l.txt).width) + 70; c.height = 128; g.font = f; g.fillStyle = bg; g.fillRect(0, 0, w, 128); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 6; g.strokeRect(0, 0, w, 128); g.fillStyle = fg; g.fillText(l.txt, 35, 91);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANI; const face = new THREE.MeshStandardMaterial({ map: t, roughness: .45, emissive: '#fff', emissiveMap: t, emissiveIntensity: .12 }), side = new THREE.MeshStandardMaterial({ color: '#777', roughness: .6 }); let h = 1, W0 = w / 128; if (b && W0 > b[4] * .94) { h = b[4] * .94 / W0; W0 *= h; }
  const m = new THREE.Mesh(new THREE.BoxGeometry(W0, h, .22), [side, side, side, side, face, side]); if (b) { const [s, dx, dy, tt, L] = b, u = clamp(tt * L, W0 / 2, Math.max(W0 / 2, L - W0 / 2)); m.position.copy(V(s[0] + dx * u + dy * .15, s[1] + dy * u - dx * .15, Math.min(l.z, s[5] - .7))); m.rotation.y = Math.atan2(dy, dx); } else m.position.copy(V(l.x, l.y, l.z)); scene.add(m); return m;
}
function labelSprite(l) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), f = '700 34px "Gothic A1","Malgun Gothic",sans-serif'; g.font = f; const w = c.width = Math.ceil(g.measureText(l.txt).width) + 32; c.height = 56; g.font = f; g.fillStyle = l.bg; g.beginPath(); g.roundRect(0, 0, w, 56, 10); g.fill(); g.fillStyle = '#fff'; g.fillText(l.txt, 16, 40);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false })); s.scale.set(w / 56 * 1.5, 1.5, 1); s.position.copy(V(l.x, l.y, l.z)); scene.add(s); return s;
}
const killLabel = l => { if (!l.s) return; scene.remove(l.s); if (l.wall) { l.s.geometry.dispose(); for (const m of new Set(l.s.material)) { m.map?.dispose(); m.dispose(); } } else { l.s.material.map.dispose(); l.s.material.dispose(); } l.s = null; }, destL = [];
function tickLabels() {
  const f = l => { const d = Math.hypot(l.x - car.x, l.y - car.y), v = d < (l.dest ? 420 : l.wall ? 160 : 90); if (v && !l.s) { l.s = l.wall ? wallSign(l) : labelSprite(l); l.s.updateMatrixWorld(true); } else if (!v && l.s && d > 500) return killLabel(l); if (l.s) { l.s.visible = v; if (v && !l.wall) { const k = .8 + d / 90; l.s.scale.set(l.s.material.map.image.width / 56 * k, k, 1); } } };
  for (const t of tiles.values()) { if (t.nearOk && t.d0 < 520) for (const l of t.labels) f(l); if (t.nearOk) for (const m of t.near) if (m.userData.far) { const b = m.isInstancedMesh ? m.boundingSphere : m.geometry.boundingSphere; m.visible = Math.hypot(b.center.x + m.position.x - car.x, b.center.z + m.position.z + car.y) - b.radius < m.userData.far; } } for (const l of destL) f(l);
}
/* 봉무동에서 손으로 만든 부분: 텍스타일콤플렉스, 팔공로 지하차도, 롯데아울렛 */
let BMS = 0, aiMat; const BMG = [];
function* bongmu() {
  landmarks({ Geo, tex, std, col, rand }); yield; const addWall = w => wallIn(w); underpass({ Geo, std, col, tex, TT, addWall }); yield;
  street({ Geo, tex, std, col, rand, R: [...RL.values()], at, terr, park: (x, y, z, a) => { const q = x * 7 + y, k = kindOf(rand(q)); push(parkHash, key(x, y), { x, y, z, a, p: 0, k, c: paintOf(k, rand(q + 1)), t: null }); parkAt = [1e9, 0]; }, scene: { add }, MOBILE, addWall }); show(BMG); BMS = 2;
}

/* ---------- 신호등 ---------- */
const OFF = [new THREE.Color('#2a0c0c'), new THREE.Color('#2a220a'), new THREE.Color('#0b2418'), new THREE.Color('#0b2418')], ON = ['#ff2a1f', '#ffb400', '#12e68a', '#12e68a'].map(h => new THREE.Color(h));
const SEQ = [['G', 14], ['Y', 3], ['L', 7], ['Y', 3]];          // 직진, 황색, 좌회전, 황색(주기는 추정)
let sigA = [], sigMesh, showEst = true, sigTime = 0; const MAXS = 420;
function phase(s, ax) {
  if (s.ped) { const t = (sigTime + s.off) % 36; return t < 22 ? 'G' : t < 25 ? 'Y' : 'R'; }
  const half = 27, t = (sigTime + s.off) % 54, a = t < half ? 0 : 1; if (a !== ax) return 'R'; let u = t % half; for (const [c, d] of SEQ) { if (u < d) return c; u -= d; } return 'R';
}
function buildSignals() {
  const n = MAXS, steel = col('#8d9499'), blk = col('#15181a'), mat = std({ roughness: .5, metalness: .3 }), P = merge([[new THREE.CylinderGeometry(.11, .15, 6.4, 8), steel, T3(0, 3.2, 0)], [new THREE.CylinderGeometry(.3, .34, .5, 8), steel, T3(0, .25, 0)]]), A = merge([[new THREE.BoxGeometry(1, .13, .13), steel, T3(.5, 0, 0)]]), B = merge([[new THREE.BoxGeometry(1.95, .62, .3), blk, T3(0, 0, 0)], [new THREE.BoxGeometry(2.1, .06, .55), blk, T3(0, .32, .12)]]);
  const arrow = new THREE.Shape(); [[-.17, 0], [0, .17], [0, .06], [.17, .06], [.17, -.06], [0, -.06], [0, -.17]].forEach((q, i) => arrow[i ? 'lineTo' : 'moveTo'](...q));
  const I = (g, m, k = n) => { const o = new THREE.InstancedMesh(g, m, k); o.frustumCulled = false; scene.add(o); return o; }, basic = () => new THREE.MeshBasicMaterial({ toneMapped: false, fog: false });
  sigMesh = { pole: I(P, mat), arm: I(A, mat), box: I(B, mat), lamp: I(new THREE.CircleGeometry(.19, 16), basic(), n * 3), arrow: I(new THREE.ShapeGeometry(arrow), basic()), tag: I(new THREE.PlaneGeometry(.9, .45), new THREE.MeshLambertMaterial({ map: tex(128, 64, g => { g.fillStyle = '#ffd400'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#111'; g.font = '900 40px "Gothic A1",sans-serif'; g.textAlign = 'center'; g.fillText('추정', 64, 47); }) })) };
  sigMesh.pole.castShadow = sigMesh.arm.castShadow = sigMesh.box.castShadow = true; sigMesh.lamp.setColorAt(0, OFF[0]); sigMesh.arrow.setColorAt(0, OFF[2]); for (const k in sigMesh) { sigMesh[k].count = 0; sigMesh[k].matrixAutoUpdate = false; }
}
function placeSignals() {
  sigDirty = false; sigA = []; for (const t of tiles.values()) if (t.near) sigA.push(...t.sg); if (sigA.length > MAXS) sigA = sigA.sort((a, b) => Math.hypot(a.x - car.x, a.y - car.y) - Math.hypot(b.x - car.x, b.y - car.y)).slice(0, MAXS);
  const ox = Math.round(car.x), oy = Math.round(car.y), m = new THREE.Matrix4(), l = new THREE.Matrix4(), z0 = new THREE.Matrix4().makeScale(0, 0, 0), M = sigMesh;
  sigA.forEach((a, i) => {
    const on = a.s.ok || showEst, z = a.zr ??= roadAt(a.px, a.py, a.z, 6) ? hit.z : terr(a.px, a.py), yaw = Math.atan2(a.dy, a.dx) - Math.PI / 2; a.z = z;       // 로컬 +z가 다가오는 차를 본다
    m.makeRotationY(yaw).setPosition(a.px - ox, z, oy - a.py); const put = (q, k, t) => q.setMatrixAt(k, on ? l.multiplyMatrices(m, t) : z0);
    put(M.pole, i, T3(0, 0, 0)); put(M.arm, i, T3(0, 6.1, 0, -a.arm, 1, 1)); put(M.box, i, T3(-a.arm + .4, 5.75, .1)); for (const [k, x] of [[0, -.7], [1, -.23], [2, .7]]) put(M.lamp, i * 3 + k, T3(-a.arm + .4 + x, 5.75, .27)); put(M.arrow, i, T3(-a.arm + .63, 5.75, .27));
    M.tag.setMatrixAt(i, on && !a.s.ok ? l.multiplyMatrices(m, T3(0, 2.6, .18)) : z0); a.now = '';
  });
  for (const k in M) { M[k].count = sigA.length * (k === 'lamp' ? 3 : 1); M[k].position.set(ox, 0, -oy); M[k].updateMatrix(); M[k].updateMatrixWorld(true); M[k].instanceMatrix.needsUpdate = true; } tickSignals(0);
}
function tickSignals(dt) {
  sigTime += dt; let ch = false;
  sigA.forEach((a, i) => { const p = phase(a.s, a.ax); if (p === a.now) return; a.now = p; ch = true; const M = sigMesh; M.lamp.setColorAt(i * 3, p === 'R' || p === 'L' ? ON[0] : OFF[0]); M.lamp.setColorAt(i * 3 + 1, p === 'Y' ? ON[1] : OFF[1]); M.lamp.setColorAt(i * 3 + 2, p === 'G' ? ON[3] : OFF[3]); M.arrow.setColorAt(i, p === 'L' ? ON[2] : OFF[2]); });
  if (ch) sigMesh.lamp.instanceColor.needsUpdate = sigMesh.arrow.instanceColor.needsUpdate = true;
}
const active = a => a && (a.s.ok || showEst);

/* ---------- 차 ---------- */
/* 다른 차: 국내 차종 열다섯 가지(cars.json, cars.py가 만듦). 반쪽 모양을 거울로 뒤집어 도장(인스턴스 색)과 나머지 두 덩어리로 나눈다.
   비율의 근거: 국토교통부 자동차 누적등록(2025년 말 2,651만 5천 대: 승용 83.1%, 승합 2.4%, 화물 13.9%, 특수 0.6%, 경형 8.3%),
   모델별 운행 대수(카이즈유, 2024년: 그랜저 6.0%, 아반떼 5.0%, 쏘나타 4.9%, 싼타페 3.7%, 모닝 3.6%), 포터 5.2%(국토부 2023년 7월), 수입 승용 12.3%(카이즈유, 2024년).
   비슷한 크기의 다른 모델은 가장 가까운 모양에 더했고, 그 나눔은 추정이다 */
const KINDW = [10, 11, 9, 3.7, 10, 11.1, 6, 6.3, 2, 4, 2.4, 10, 4.5, 8, 2], NK = 15, TAXIK = 15, BUSK = 16;
const kindOf = q => { let r = q * 100; for (let k = 0; k < NK; k++) if ((r -= KINDW[k]) < 0) return k; return 0; };
const ecar = (d, cap) => {
  const P0 = new Int16Array(bytes(d.p).buffer), N0 = new Int8Array(bytes(d.n).buffer), C0 = bytes(d.c), I0 = new Uint16Array(bytes(d.i).buffer), n = P0.length / 3, m = I0.length, K = d.k * 3, x = cap ? 24 : 0, P = new Float32Array((n * 2 + x) * 3), N = new Float32Array(P.length), C = new Float32Array(P.length), I = new Uint32Array(m * 2 + (cap ? 36 : 0));
  for (let i = 0; i < n * 3; i++) { const s = i % 3 === 2 ? -1 : 1, j = n * 3 + i; P[i] = P0[i] / 8000; P[j] = P[i] * s; N[i] = N0[i] / 127; N[j] = N[i] * s; C[i] = C[j] = (C0[i] / 255) ** 2; }
  for (let i = 0; i < K; i += 3) { I[i] = I0[i]; I[i + 1] = I0[i + 1]; I[i + 2] = I0[i + 2]; I[K + i] = I0[i] + n; I[K + i + 1] = I0[i + 2] + n; I[K + i + 2] = I0[i + 1] + n; }
  for (let i = K; i < m; i += 3) { const o = K + i, q = m + i; I[o] = I0[i]; I[o + 1] = I0[i + 1]; I[o + 2] = I0[i + 2]; I[q] = I0[i] + n; I[q + 1] = I0[i + 2] + n; I[q + 2] = I0[i + 1] + n; }
  if (cap) { const b = new THREE.BoxGeometry(.2, .15, .62).translate(-.12, 1.5, 0), A = b.attributes, o = n * 2; P.set(A.position.array, o * 3); N.set(A.normal.array, o * 3); for (let i = 0; i < 24; i++) C.set([.95, .78, .30], (o + i) * 3); for (let i = 0; i < 36; i++) I[m * 2 + i] = b.index.array[i] + o; }
  const at = (a, s) => new THREE.BufferAttribute(a, s), A = { position: at(P, 3), normal: at(N, 3), color: at(C, 3) }; return [I.subarray(0, K * 2), I.subarray(K * 2)].map(q => { const g = new THREE.BufferGeometry(); for (const k in A) g.setAttribute(k, A[k]); g.setIndex(at(q, 1)); return g; });
};
const carGeos = lo => { const l = CARS15.map(c => ecar(lo ? c.lo : c.hi)); if (!lo || MOBILE) l.push(ecar(MOBILE ? CARS15[1].lo : CARS15[1].hi, 1)); return l.flat(); };
// 창은 매끈하게, 타이어와 검은 부품은 거칠게: 색으로 가른다
const etcMat = () => { const m = std({ roughness: .6, metalness: .25, envMapIntensity: 1.1, side: THREE.DoubleSide }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(vColor.b>vColor.r*1.35&&vColor.r<.06)roughnessFactor=.05;else if(max(vColor.r,vColor.b)>.3)roughnessFactor=.28;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(vColor.r>.4&&vColor.g<.1)totalEmissiveRadiance+=vec3(.22,.004,.003);if(vColor.r>.88)totalEmissiveRadiance+=vec3(.55);'); }; return m; };
// 길 위의 차 30대: 시내버스 2, 택시 2(추정), 나머지 26대는 위 비율대로
const AIK = (() => { const q = KINDW.map(w => w * .26), n = q.map(Math.floor); let r = 26 - n.reduce((a, b) => a + b, 0); q.map((v, k) => [v - n[k], k]).sort((a, b) => b[0] - a[0]).slice(0, r).forEach(([, k]) => n[k]++); const l = [BUSK, TAXIK, BUSK, TAXIK]; n.forEach((c, k) => { while (c--) l.push(k); }); return l.map((k, i) => [Math.sin(i * 127.1 + 3) * 43758.5 % 1, k]).sort((a, b) => a[0] - b[0]).map(v => v[1]); })(), AIN = Array(17).fill(0);
// 색 비율: 액솔타 2024년 한국(흰 33, 회색 26, 검정 14, 파랑 10, 빨강 5, 초록 4, 은색 3, 나머지 5%). 새 차 기준이다. 트럭과 택시 색은 추정
const PAL = l => l.flatMap(([h, n]) => Array(n).fill(new THREE.Color(h))), CARS = PAL([['#eef0f0', 20], ['#e6e6e1', 13], ['#4d5257', 14], ['#6b7075', 12], ['#0b0c0e', 14], ['#1b3357', 6], ['#3f6286', 4], ['#7a1518', 5], ['#3d4a40', 4], ['#b4b8bb', 3], ['#b9ab93', 3], ['#5b4636', 2]]), TRUCK = PAL([['#e9eaea', 6], ['#2d5c9e', 3], ['#a4a8ab', 1]]), TAXI = window.REGION === 'seoul' ? PAL([['#c8702c', 4], ['#b9bcbe', 3], ['#e4e5e3', 2], ['#16181b', 1]]) : PAL([['#b9bcbe', 4], ['#e4e5e3', 4], ['#16181b', 2]]);
const paintOf = (k, q) => { const l = k === 11 || k === 12 ? TRUCK : k === TAXIK ? TAXI : CARS; return l[Math.floor(q * l.length) % l.length]; };
/* 길가와 단지에 세워 둔 차. 자리는 추정이며, 건물, 담장, 다른 길과 겹치지 않는 곳에만 둔다 */
const parkHash = new Map(); let parkMesh = [], parkAt = [1e9, 0]; const PN = MOBILE ? 12 : 26, PR = MOBILE ? 110 : 190;
const farWall = (x, y, z, d) => { for (const s of wallHash.get(key(x, y)) || []) { if (z > s[5] || z + 2 < s[4]) continue; const dx = s[2] - s[0], dy = s[3] - s[1], t = clamp(((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1); if (Math.hypot(x - s[0] - t * dx, y - s[1] - t * dy) < d) return false; } return true; };
const aptOf = b => b[1] === 0 && b[3] >= 5;
function parkIn(t, x, y, z, a, p, q) {
  const k = kindOf(rand(q)), L = CARS15[k].l / 2, o = { x, y, z, a, p, k, c: paintOf(k, rand(q + 1)), t }, cx = Math.cos(a), cy = Math.sin(a); for (const f of [L - .9, 0, .9 - L]) if (!farWall(x + cx * f, y + cy * f, z, 1.15)) return; push(parkHash, key(x, y), o); t.kp.add(key(x, y));
  const P = [[L, .9], [L, -.9], [-L, -.9], [-L, .9]].map(([u, v]) => [x + cx * u - cy * v, y + cy * u + cx * v]); P.forEach((u, i) => { const v = P[(i + 1) % 4], s = [u[0], u[1], v[0], v[1], z - .4, z + 1.3]; s.x = false; wallIn(s, t); });
}
function* parkOf(t) {
  if (t.kp) return; t.kp = new Set(); const old = (x, y) => Math.hypot(x, y) < 2000 && window.BM;
  for (const e of t.R) { if (e.link || e.el || e.dp || e.c < 5 || e.c > 8 || e.w < 6.4 || e.L < 34 || isUnder(e) || old(e.p[0], e.p[1])) continue; const off = e.w / 2 + (e.w < 7.6 ? .35 : e.w < 9 ? .05 : -.35);
    for (const d of e.w >= 8.4 && !e.one ? [1, -1] : [e.id % 2 && !e.one ? -1 : 1]) { const ln = lanes(e), c = (d > 0 ? ln.f : ln.b) - 1; if (c < 0 || off - 2.05 < laneLat(e, d, c)) continue; for (let s = 16; s < e.L - 16; s += 6.1) { const q = e.id * 3.1 + s * 1.7 + d; if (rand(q + 5) > .5) continue; const w = at(e, s + 1.4 * d, d, off).z, p = at(e, s, d, off), g = Math.atan((w - at(e, s - 1.4 * d, d, off, {}).z) / 2.8), x = p.x, y = p.y, z = p.z, a = p.a; const ca = Math.cos(a), sa = Math.sin(a), bend = Math.abs(Math.sin(at(e, s + 4 * d, d, off, {}).a - at(e, s - 4 * d, d, off, {}).a)); if (bend < .2 && [-3.2, 0, 3.2].every(f => [-1, 1].every(w => !inRoad(x + ca * f - sa * w, y + sa * f + ca * w, z, e)))) parkIn(t, x, y, z + .03, a, g, q); } } yield; }
  for (const b of t.B) { if (!aptOf(b) || ZONE.apt.some(([X, Y, R]) => Math.hypot(b[6][0] - X, b[6][1] - Y) < R)) continue; const r = b[6], n = r.length; let m = 0, k = 0, A = 0; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n, l = Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]); A += r[i] * r[j + 1] - r[j] * r[i + 1]; if (l > m) { m = l; k = i; } } if (m < 18 || old(r[0], r[1])) continue; const j = (k + 2) % n, dx = (r[j] - r[k]) / m, dy = (r[j + 1] - r[k + 1]) / m, sg = A > 0 ? 1 : -1;
    for (let s = 2; s < m - 2; s += 2.65) { const q = r[0] + s * 3.3; if (rand(q) > .78) continue; const x = r[k] + dx * s + dy * sg * 9.5, y = r[k + 1] + dy * s - dx * sg * 9.5, z = terr(x, y); if (Math.abs(z - b[4]) > 1.2 || Math.abs(terr(x + dy * 3, y - dx * 3) - z) > .3 || Math.abs(terr(x + dx * 3, y + dy * 3) - z) > .3 || inRoad(x, y, z, null) || inRoad(x + dy * 2, y - dx * 2, z, null) || inRoad(x - dy * 2, y + dx * 2, z, null) || !farWall(x, y, z, 1.3)) continue; parkIn(t, x, y, z + .02, Math.atan2(-dx * sg, dy * sg) + (rand(q + 2) < .5 ? Math.PI : 0), 0, q); } yield; }
}
function nearCars() {
  const x = car.x, y = car.y; if (Math.hypot(x - parkAt[0], y - parkAt[1]) < 8) return; parkAt = [x, y]; const l = [], r = Math.ceil(PR / CELL), n = Array(NK).fill(0), ox = Math.round(x), oy = Math.round(y); for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const o of parkHash.get(key(x + i * CELL, y + j * CELL)) || []) { const d = Math.hypot(o.x - x, o.y - y); if (d < PR) l.push([d, o]); }
  l.sort((a, b) => a[0] - b[0]); for (const [, o] of l) { const k = o.k; if (n[k] >= PN) continue; eA.set(0, o.a, o.p, 'YZX'); mA.compose(vA.set(o.x - ox, o.z, oy - o.y), qA.setFromEuler(eA), one); const m = mA; for (let i = 0; i < 2; i++) parkMesh[k * 2 + i].setMatrixAt(n[k], m); parkMesh[k * 2].setColorAt(n[k]++, o.c); }
  parkMesh.forEach((m, i) => { m.count = n[i >> 1]; m.visible = m.count > 0; m.position.set(ox, 0, -oy); m.updateMatrix(); m.updateMatrixWorld(true); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
}
let wheels = [], tailMat, spin = 0;
function playerCar() {
  const g = new THREE.Group(), paint = new THREE.MeshPhysicalMaterial({ color: '#060607', metalness: .3, roughness: .3, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.15, side: THREE.DoubleSide }), M = { paint, glass: std({ roughness: .04, metalness: .6, envMapIntensity: 1.3, side: THREE.DoubleSide }), trim: std({ roughness: .42, metalness: .35, side: THREE.DoubleSide }), lamp: std({ roughness: .25, emissive: '#ffffff', emissiveIntensity: .35, side: THREE.DoubleSide }) }; M.matte = std({ roughness: .78, metalness: .1, envMapIntensity: .8, side: THREE.DoubleSide }); M.wheel = std({ roughness: .5, metalness: .35, side: THREE.DoubleSide }); M.win = std({ shadowSide: THREE.DoubleSide, roughness: .03, metalness: .2, envMapIntensity: 1.5, transparent: true, opacity: .5, depthWrite: false, side: THREE.FrontSide }); M.glass.roughness = .06; paint.color.set('#08090b'); paint.envMapIntensity = 1.5; tailMat = M.lamp;
  M.lamp.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=vColor;'); };
  for (const [k, d] of CARD) { const P = new Int16Array(bytes(d.p).buffer), N = new Int8Array(bytes(d.n).buffer), C = bytes(d.c), b = new THREE.BufferGeometry(), I = d.w ? new Uint32Array(bytes(d.i).buffer) : new Uint16Array(bytes(d.i).buffer); b.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P, v => v / 8000), 3)); b.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(N, v => v / 127), 3)); b.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(C, v => (v / 255) ** 2), 3)); b.setIndex(new THREE.BufferAttribute(I, 1)); const m = new THREE.Mesh(b, M[k]); m.castShadow = true; m.receiveShadow = k !== 'glass' && k !== 'win'; if (k === 'win') m.renderOrder = 5; if (d.at) { m.position.set(...d.at); m.rotation.order = 'YXZ'; m.userData.f = d.at[0] > 0; wheels.push(m); } g.add(m); }
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -20, map: tex(128, 64, (c, w, h) => { const d = c.createImageData(w, h); for (let i = 0; i < w * h; i++) { const x = Math.abs((i % w + .5) / w * 2 - 1), y = Math.abs((Math.floor(i / w) + .5) / h * 2 - 1); d.data[i * 4 + 3] = 215 * (1 - smooth(.62, 1, x)) * (1 - smooth(.45, 1, y)); } c.putImageData(d, 0, 0); }) })); sh.rotation.x = -Math.PI / 2; sh.position.set(-.06, .05, 0); g.add(sh); return g;
}
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const car = { x: 0, y: 0, z: 0, a: 0, v: 0, st: 0, vz: 0, pitch: 0, roll: 0, e: null, on: true }, keys = { up: 0, down: 0, left: 0, right: 0, brake: 0 };
let carMesh, aiMesh, ai = [];
function placeOn(e, s, dir) { const p = at(e, s, dir, laneMid(e, dir)); Object.assign(car, { x: p.x, y: p.y, z: p.z, a: p.a, v: 0, st: 0, vz: 0, e }); safe = [e, s, dir]; }
let safe = null, bump = 0, fresh = false, trap = 0;
function ground(x, y, z) { let e = roadAt(x, y, z), f; if (!e && (f = fillAt(x, y, z)) !== null) { car.on = true; return f + .055; } if (!e && (e = roadAt(x, y, z, 2.8)) && (e.el || e.dp)) e = null; car.on = !!e; if (e) { car.e = e; return hit.z + .06; } const d = deckAt(x, y, z); if (d !== null) { car.on = true; return d; } return terr(x, y); }      // 모퉁이 곡선과 인도 위도 도로로 친다
// 도로를 따라 가장 가까운 지점까지의 거리. 안내선에서 벗어났는지 볼 때만 쓴다
const along = (e, x, y) => { let b = 1e18, r = 0; const p = e.p; for (let i = 0; i < e.n - 1; i++) { const k = i * 3, dx = p[k + 3] - p[k], dy = p[k + 4] - p[k + 1], t = clamp(((x - p[k]) * dx + (y - p[k + 1]) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1), q = (x - p[k] - t * dx) ** 2 + (y - p[k + 1] - t * dy) ** 2; if (q < b) { b = q; r = lerp(e.s[i], e.s[i + 1], t); } } along.d = Math.sqrt(b); return r; };
function tickCar(dt) {
  const k = keys, c = car, max = 45;
  if (k.up) c.v += (c.v < -.5 ? 11 : 6.4 * (1 - Math.max(0, c.v) / max)) * dt; else if (!k.down) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), (1.1 + c.v * c.v * .0016) * dt);
  if (k.down) c.v = c.v > .3 ? c.v - 11 * dt : Math.max(-7, c.v - 4 * dt); if (k.brake) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 15 * dt);
  const la = 14 + Math.abs(c.v) * 1.6, lx = c.x + Math.cos(c.a) * la, ly = c.y + Math.sin(c.a) * la; if (c.v > 2 && !tileAt(lx, ly)?.ok && C.has.has(tk(Math.floor(lx / TS), Math.floor(ly / TS)))) { c.v = Math.max(0, c.v - 22 * dt); if (T - edgeT > 3) { edgeT = T; toast('앞길을 불러오는 중', 'wait2'); } }      // 앞 칸이 아직 없으면 멈춰 기다린다
  const want = (k.left - k.right) * lerp(.58, .085, clamp(Math.abs(c.v) / 30, 0, 1)); c.st += clamp(want - c.st, -2.2 * dt, 2.2 * dt);
  c.a = wrap(c.a + c.v * Math.tan(c.st) / 2.7 * dt);
  let nx = c.x + Math.cos(c.a) * c.v * dt, ny = c.y + Math.sin(c.a) * c.v * dt; const was = c.on;
  for (const f of [1.25, -1.25]) {       // 건물 충돌
    const px = nx + Math.cos(c.a) * f, py = ny + Math.sin(c.a) * f;
    for (const s of wallHash.get(key(px, py)) || []) { if (c.z > s[5] || c.z + 1 < s[4] || overRoad(s)) continue; const dx = s[2] - s[0], dy = s[3] - s[1], t = clamp(((px - s[0]) * dx + (py - s[1]) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1), ox = px - s[0] - t * dx, oy = py - s[1] - t * dy, d = Math.hypot(ox, oy); if (d < 1.05 && d > 1e-4) { const p = 1.05 - d; nx += ox / d * p; ny += oy / d * p; crash(); c.v *= Math.abs(c.v) > 3 ? -.18 : .9; } }
  }
  let g = ground(nx, ny, c.z); if (!tileAt(nx, ny)?.ok) { nx = c.x; ny = c.y; c.v = 0; g = c.z; if (T - edgeT > 3) { edgeT = T; toast(C.has.has(tk(Math.floor((c.x + Math.cos(c.a) * 8) / TS), Math.floor((c.y + Math.sin(c.a) * 8) / TS))) ? '앞길을 불러오는 중' : '지도의 끝입니다'); } }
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
let edgeT = -9;
// 지도에서 길이 건물을 지나가는 곳(필로티, 문루, 자료 오차)은 부딪히지 않게 한다
function overRoad(s) { if (s.x !== undefined) return s.x; const cross = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), seen = new Set(), n = Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / 10); for (let j = 0; j <= n; j++) for (const [e, i] of segHash.get(key(lerp(s[0], s[2], j / n), lerp(s[1], s[3], j / n))) || []) { const id = e.id * 1000 + i; if (seen.has(id)) continue; seen.add(id); const p = e.p, k = i * 3; if (p[k + 2] > s[5] || p[k + 2] + 1 < s[4]) continue; if (cross(s[0], s[1], s[2], s[3], p[k], p[k + 1]) * cross(s[0], s[1], s[2], s[3], p[k + 3], p[k + 4]) < 0 && cross(p[k], p[k + 1], p[k + 3], p[k + 4], s[0], s[1]) * cross(p[k], p[k + 1], p[k + 3], p[k + 4], s[2], s[3]) < 0) return s.x = true; } return s.x = false; }
let lastCrash = 0; function crash() { if (Math.abs(car.v) > 4 && T - lastCrash > 2) { lastCrash = T; toast('쾅! 부딪혔습니다', 'bad'); } bump = .3; }
function reset() { if (safe) placeOn(...safe); camSnap = true; }
let near = null, pend = null, slow = 0; const score = { red: 0, ok: 0 };
function checkSignal() {
  const c = car; if (Math.abs(c.v) < .8) slow = T; let best = null, bd = 70; const cx = Math.cos(c.a), cy = Math.sin(c.a);
  for (const a of sigA) { if (!active(a) || a.dx * cx + a.dy * cy < .75) continue; const f = (a.x - c.x) * a.dx + (a.y - c.y) * a.dy, l = (c.x - a.x) * a.dy - (c.y - a.y) * a.dx; if (Math.abs(l) > a.e.w / 2 + 1 || Math.abs(a.z - c.z) > 6) continue; const g = f - 2.2; if (g > 0 && g < bd) { bd = g; best = a; } if (g <= 0 && a.g > 0 && a.g < 4 && c.v > 0) { if (a.now === 'R') pend = { a, h: c.a, t: T, stop: T - slow < 4 }; else if (a.now !== 'Y') score.ok++; } a.g = g; a.gt = T; }
  for (const a of sigA) if (a.gt !== T) a.g = 0;
  near = best;
  if (pend && (T - pend.t > 4 || Math.hypot(c.x - pend.a.x, c.y - pend.a.y) > pend.a.s.r + 14)) { const right = wrap(c.a - pend.h) < -.7; if (!right) { score.red++; toast('신호 위반! 적색 신호에 통과했습니다', 'bad'); } else if (!pend.stop) { score.red++; toast('우회전 전에 일시정지해야 합니다', 'bad'); } pend = null; }
}

/* 다른 차 */
const NAI = 30, PAINT = ['#c9cac6', '#0c0d0f', '#5d6266', '#a4a8ab', '#132a4a', '#5a1010', '#24272a', '#bdbdb8'].map(h => new THREE.Color(h));
const isBus = i => AIK[i] === BUSK, half = c => c.bus ? 5.6 : 2.4;      // 아홉 대 가운데 한 대꼴로 시내버스
const BUSBLUE = new THREE.Color('#1673c8');
const outs = (e, d) => (nodes.get(d > 0 ? e.b : e.a) || []).filter(q => !(q.e === e) && !(q.d < 0 && q.e.one) && q.e.c <= 6);
function spawn(c, r0 = 130) { c.on = false; for (let k = 0; k < 40 && nearR.length; k++) { const e = nearR[Math.floor(Math.random() * nearR.length)]; if (e.t.dead || c.bus && (e.link || e.c > 4 || e.L < 30)) continue; const s = Math.random() * e.L, d = e.one || Math.random() < .5 ? 1 : -1, p = at(e, s, d), q = Math.hypot(p.x - car.x, p.y - car.y); if (q < r0 || q > 520 || ai.some(o => o !== c && o.on && o.e === e && Math.abs(o.s - s) < 8 + half(c) + half(o) - 4.8 + 4)) continue; Object.assign(c, { e, s, d, v: 6, lane: Math.random(), x: p.x, y: p.y, z: p.z, a: p.a, next: null, stuck: 0, on: true }); return; } }
const latOf = c => { const l = lanes(c.e), n = c.d > 0 ? l.f : l.b; return laneLat(c.e, c.d, Math.floor(c.lane * n)); };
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
  spin -= car.v / .356 / 60; for (const w of wheels) w.rotation.set(0, w.userData.f ? car.st : 0, spin % TAU); tailMat.emissiveIntensity = keys.down || keys.brake ? 2.2 : .35; const ox = Math.round(car.x), oy = Math.round(car.y);
  ai.forEach((c, i) => { if (c.on) { eA.set(0, c.a, Math.atan2(c.gz || 0, 1), 'YZX'); mA.compose(vA.set(c.x - ox, c.z, oy - c.y), qA.setFromEuler(eA), one); } for (let k = 0; k < (c.bus ? 3 : 2); k++) aiMesh[c.k * 2 + k].setMatrixAt(c.i, c.on ? mA : zero); }); for (const m of aiMesh) { m.position.set(ox, 0, -oy); m.instanceMatrix.needsUpdate = true; }
}

/* ---------- 길 안내: 대구 전체 큰길 그래프에 둘레의 작은 길을 더해 찾는다 ---------- */
let goal = null, route = null, routeMesh = null, routeAt = '', rt = 0, offT = 0, routeLen = 0; const stamps = new Set();
function findRoute(skip = []) {      // skip: 막다른 일방통행이라 길이 이어지지 않은 도로
  if (!goal) return setRoute(null); const st = !skip.length && roadAt(car.x, car.y, car.z, 3) ? { e: hit.e, s: hit.s } : nearestRoad(car.x, car.y, q => !skip.includes(q)); if (!st) return setRoute(null);
  const { e, s } = st, face = Math.cos(at(e, s).a - car.a) >= 0, { D, st: S, P, head, adj } = G, gen = ++G.gen, heap = [], done = new Set(), g = roadOf(goal.id); if (!g) return setRoute(null);
  if (e.id === g.id && (!e.one || goal.s >= s)) return setRoute([[e, s, goal.s]]);
  const add = (n, d, q) => { if (S[n] !== gen || d < D[n]) { S[n] = gen; D[n] = d; P[n] = q; let i = heap.push([d, n]) - 1; while (i && heap[(i - 1) >> 1][0] > heap[i][0]) { const p = (i - 1) >> 1;[heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break;[heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r; };
  const cost = (L, v, c) => L / Math.max(4, v) * 50 * (c > 7 ? 2 : 1) + (c > 4 ? 6 : 2), dir = e.a === e.b;
  add(e.b, e.L - s + (face ? 0 : 150), [e.id, 1, -1]); if (!e.one) add(e.a, s + (face ? 150 : 0), [e.id, 0, -1]); let end = null, bd = 1e18;
  while (heap.length) {
    const [d, n] = pop(); if (done.has(n)) continue; if (d >= bd) break; done.add(n); const pe = P[n][0]; if (n === g.a && d + goal.s < bd) { bd = d + goal.s; end = [n, 0]; } if (n === g.b && !g.one && d + g.L - goal.s < bd) { bd = d + g.L - goal.s; end = [n, g.L]; }
    for (let i = head[n]; i < head[n + 1]; i++) { const k = adj[i] >> 1, r = adj[i] & 1, id = G.id[k]; add(G.nid[r ? G.a[k] : G.b[k]], d + cost(G.L[k] / 10, G.v[k], G.c[k] & 15) + (id === pe ? 200 : 0), [id, r ? 0 : 1, n]); }
    for (const { e: q, d: k } of nodes.get(n) || []) { if (k < 0 && q.one || G.at.has(q.id)) continue; add(k > 0 ? q.b : q.a, d + cost(q.L, q.lim, q.c) + (q.id === pe ? 200 : 0), [q.id, k > 0 ? 1 : 0, n]); }
  }
  if (!end) return skip.length < 4 ? findRoute([...skip, e]) : setRoute(null); const out = [[g, end[1], goal.s]]; let n = end[0]; for (let i = 0; i < 6000; i++) { const [id, r, f] = P[n], q = roadOf(id); if (f < 0) { out.unshift([q, s, r ? q.L : 0]); break; } out.unshift([q, r ? 0 : q.L, r ? q.L : 0]); n = f; } setRoute(out);
}
function setRoute(r) { route = r; offT = 0; routeAt = ''; bindRoute(); }
function bindRoute() {                 // 새로 불러온 도로를 안내선에 연결하고, 비운 도로는 요약으로 돌린다
  routeDirty = false; if (!route) { routeLen = 0; drawRoute(); return; } routeLen = 0; for (const q of route) { const e = roadOf(q[0].id); if (e && e !== q[0]) { const L = q[0].L; q[1] = q[1] <= .01 ? 0 : q[1] >= L - .01 ? e.L : Math.min(q[1], e.L); q[2] = q[2] <= .01 ? 0 : q[2] >= L - .01 ? e.L : Math.min(q[2], e.L); q[0] = e; } routeLen += Math.abs(q[2] - q[1]); } routeAt = ''; drawRoute();
}
function drawRoute() {
  const k = route ? route[0][0].id + '/' + route.length : ''; if (k === routeAt && routeMesh) return; routeAt = k; if (routeMesh) { scene.remove(routeMesh); routeMesh.geometry.dispose(); routeMesh = null; } if (!route) return; [OX, OY] = [Math.floor(car.x / TS) * TS, Math.floor(car.y / TS) * TS]; const g = new Geo(), c = col('#1d7bff'); let m = 0;
  for (const [e, a, b] of route) { if (e.stub || m > 900) break; const d = b >= a ? 1 : -1, l = d * laneMid(e, d); ribbon(g, e, l - .55, l + .55, .13, c, Math.min(a, b), Math.max(a, b)); m += Math.abs(b - a); } routeMesh = g.mesh(routeMat, { recv: false }) || null; OX = OY = 0;
}
const routeMat = new THREE.MeshBasicMaterial({ color: '#1d7bff', transparent: true, opacity: .6, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 });
function setGoal(g) { goal = g; findRoute(); drawDest(); if (g && !route) toast('그곳까지 이어지는 길을 찾지 못했습니다', 'bad'); }
const destGoal = i => { const d = C.dest[i]; return { i, name: d[0], id: d[4], s: d[5], x: d[6], y: d[7] }; };
function tickGoal(dt) {
  if (!goal) return; const d = Math.hypot(goal.x - car.x, goal.y - car.y);
  if (d < 16 && Math.abs(car.v) < 4) { if (goal.i != null) { stamps.add(goal.i); save(); toast(goal.name + ' 도착! 스탬프 ' + stamps.size + '/' + C.dest.length, 'good'); const n = C.dest.map((_, i) => i).filter(i => !stamps.has(i)).sort((a, b) => Math.hypot(C.dest[a][6] - car.x, C.dest[a][7] - car.y) - Math.hypot(C.dest[b][6] - car.x, C.dest[b][7] - car.y))[0]; setGoal(n == null ? null : destGoal(n)); } else { toast('목적지에 도착했습니다', 'good'); setGoal(null); } return; }
  rt += dt; if (rt < .3) return; rt = 0; if (!route) { if ((offT += .3) > 3) findRoute(); return; }
  let i = -1; roadAt(car.x, car.y, car.z, 3); const he = hit.e, hs = hit.s; for (let k = 0; k < Math.min(8, route.length); k++) if (route[k][0] === he) { i = k; break; }
  if (i < 0) for (let k = 0; k < Math.min(3, route.length); k++) { const e = route[k][0]; if (!e.stub) { along(e, car.x, car.y); if (along.d < e.w / 2 + 4) { i = k; break; } } }          // 교차로 안에서 다른 도로를 밟은 것은 이탈이 아니다
  if (i < 0) { if ((offT += .3) > 1) findRoute(); return; } offT = 0; if (i > 0) route.splice(0, i); const q = route[0]; if (q[0] === he && (q[2] > q[1] ? hs > q[1] : hs < q[1])) q[1] = hs; routeLen = 0; for (const r of route) routeLen += Math.abs(r[2] - r[1]); drawRoute();
  const D = q[2] >= q[1] ? 1 : -1; if (q[0] === he && car.v > 2 && Math.cos(at(q[0], hs, D).a - car.a) < -.3 && (turnT += .3) > 1.2) { turnT = 0; findRoute(); } else if (q[0] !== he || car.v < 2) turnT = 0;
} let turnT = 0;

/* ---------- 지도 그림 ---------- */
const MS = .5, mX = x => x * MS, mY = y => -y * MS;
function mapOf(t) {
  const N = TS * MS, c = t.map = document.createElement('canvas'), K = ['#dfe3d2', '#bfd3aa', '#cfe0b4', '#e6e0c2', '#e6e4de', '#e0d8c4', '#f2e3b3']; c.width = c.height = N; const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, -mX(t.x0), -mY(t.y0 + TS));
  for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) { g.fillStyle = K[t.C[j * 41 + i] & 7]; g.fillRect(mX(t.x0 + i * 12.5), mY(t.y0 + (j + 1) * 12.5), 6.9, 6.9); }
  g.fillStyle = '#8fbfdc'; for (const [r3, hs] of t.d_.w || []) { const w = t.P3(r3); g.beginPath(); for (let i = 0; i < w.length; i += 3) g.lineTo(mX(w[i]), mY(w[i + 1])); g.closePath(); for (const h0 of hs) { const h = t.P2(h0); for (let i = 0; i < h.length; i += 2) g[i ? 'lineTo' : 'moveTo'](mX(h[i]), mY(h[i + 1])); g.closePath(); } g.fill('evenodd'); }
  g.fillStyle = '#b5b2ab'; for (const b of t.B) { g.beginPath(); for (let i = 0; i < b[6].length; i += 2) g.lineTo(mX(b[6][i]), mY(b[6][i + 1])); g.fill(); }
  const L = []; around(t, q => { if (!q?.R) return true; for (const e of q.R) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < e.n * 3; i += 3) { a = Math.min(a, e.p[i]); b = Math.max(b, e.p[i]); c = Math.min(c, e.p[i + 1]); d = Math.max(d, e.p[i + 1]); } if (b > t.x0 - 25 && a < t.x0 + TS + 25 && d > t.y0 - 25 && c < t.y0 + TS + 25) L.push(e); } return true; });
  g.lineCap = g.lineJoin = 'round'; for (const ps of [0, 1]) for (let c = 8; c >= 0; c--) { g.strokeStyle = ps ? (c < 2 ? '#f0a04b' : c < 4 ? '#ffd873' : '#fff') : '#8d8a83'; for (const e of L) if (e.c === c) { g.lineWidth = Math.max(1.6, e.w * MS) + (ps ? 0 : 1.6); g.beginPath(); for (let i = 0; i < e.n; i++) g.lineTo(mX(e.p[i * 3]), mY(e.p[i * 3 + 1])); g.stroke(); } }
}
function overlay(g, k, names, lim = 1e9) {     // k: 화면 1px에 해당하는 지도 단위
  if (route) { g.strokeStyle = '#0b57c4'; g.lineWidth = 5 * k; g.lineCap = g.lineJoin = 'round'; g.beginPath(); let m = 0; for (const [e, a, b] of route) { if (m > lim) break; m += Math.abs(b - a); if (e.stub) { const [x, y, X, Y] = e.P, u = a / e.L, v = b / e.L; g.moveTo(mX(lerp(x, X, u)), mY(lerp(y, Y, u))); g.lineTo(mX(lerp(x, X, v)), mY(lerp(y, Y, v))); continue; } let p = at(e, a); g.moveTo(mX(p.x), mY(p.y)); const d = b > a ? 1 : -1; for (let i = d > 0 ? 0 : e.n - 1; i >= 0 && i < e.n; i += d) if ((e.s[i] - a) * d > 0 && (b - e.s[i]) * d > 0) g.lineTo(mX(e.p[i * 3]), mY(e.p[i * 3 + 1])); p = at(e, b); g.lineTo(mX(p.x), mY(p.y)); } g.stroke(); }
  if (k < 1.5) for (const t of tiles.values()) if (t.near && t.d0 < lim) for (const s of t.d_.s || []) if (s.ok || showEst) { g.beginPath(); g.arc(mX(s.x), mY(s.y), 5 * k, 0, TAU); if (s.ok) { g.fillStyle = '#d8232a'; g.fill(); } g.strokeStyle = s.ok ? '#fff' : '#d8232a'; g.lineWidth = 1.8 * k; g.stroke(); }
  W.dest.forEach((d, i) => { const x = mX(d[6]), y = mY(d[7]); g.fillStyle = stamps.has(i) ? '#7a857f' : '#00643c'; g.beginPath(); g.arc(x, y, 8 * k, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2 * k; g.stroke(); if (names) {
      g.font = `700 ${14 * k}px "Gothic A1",sans-serif`; const w = g.measureText(d[0]).width, h = 17 * k;       // 겹치지 않는 자리를 고른다
      const at4 = [[x + 12 * k, y + 5 * k], [x - w - 12 * k, y + 5 * k], [x - w / 2, y + 25 * k], [x - w / 2, y - 13 * k]], free = ([a, b]) => names.every(q => a > q[0] + q[2] || a + w < q[0] || b - h > q[1] || b < q[1] - h), p = at4.find(free);
      if (p) { names.push([p[0], p[1], w]); g.lineWidth = 4 * k; g.lineJoin = 'round'; g.strokeText(d[0], ...p); g.fillStyle = '#10201a'; g.fillText(d[0], ...p); }
    } });
  if (goal) { g.strokeStyle = '#0b57c4'; g.lineWidth = 4 * k; g.beginPath(); g.arc(mX(goal.x), mY(goal.y), 13 * k, 0, TAU); g.stroke(); }
}
const arrow = (g, k) => { g.beginPath(); g.moveTo(0, -13 * k); g.lineTo(9 * k, 10 * k); g.lineTo(0, 5 * k); g.lineTo(-9 * k, 10 * k); g.closePath(); g.fillStyle = '#d8232a'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2.5 * k; g.stroke(); };
const mg = ui.mini.getContext('2d');
function drawMini() {
  const z = 1.7 - Math.min(.7, Math.abs(car.v) * .03), r = Math.PI / 2 - car.a; mg.setTransform(1, 0, 0, 1, 0, 0); mg.fillStyle = '#c9d6c2'; mg.fillRect(0, 0, 440, 440); mg.translate(220, 260); mg.scale(z, z); mg.rotate(-r); mg.translate(-mX(car.x), -mY(car.y));
  for (const t of tiles.values()) if (t.map && t.d0 < 560 / z) mg.drawImage(t.map, mX(t.x0), mY(t.y0 + TS), TS * MS + .4, TS * MS + .4); overlay(mg, 1.8 / z, null, 900);
  mg.setTransform(1, 0, 0, 1, 220, 260); arrow(mg, 1.8); mg.save(); mg.setTransform(1, 0, 0, 1, 220, 220); mg.rotate(-r); mg.fillStyle = '#10201a'; mg.font = '900 32px "Gothic A1",sans-serif'; mg.textAlign = 'center'; mg.textBaseline = 'middle'; mg.translate(0, -194); mg.rotate(r); mg.fillText('N', 0, 0); mg.restore(); mg.textAlign = 'start'; mg.textBaseline = 'alphabetic';
}
// 큰 지도: 끌어서 옮기고, 벌리거나 휠로 확대한다. 누른 곳까지 길을 안내한다
const big = { x: 0, y: 0, s: 0, paths: null, sel: null }; let bigQ = false;
function drawBig() {
  bigQ = false; const c = ui.big, d = devicePixelRatio || 1, w = c.clientWidth * d, h = c.clientHeight * d; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d');
  if (!big.paths) { big.paths = Array.from({ length: 6 }, () => new Path2D()); for (let k = 0; k < G.id.length; k++) { const q = Math.min(5, G.c[k] & 15), p = big.paths[q]; p.moveTo(mX(G.nx[G.a[k]]), mY(G.ny[G.a[k]])); p.lineTo(mX(G.nx[G.b[k]]), mY(G.ny[G.b[k]])); } const poly = (l, p) => { for (const q of l) { for (let i = 0; i < q.length; i += 2) p[i ? 'lineTo' : 'moveTo'](mX(q[i]), mY(q[i + 1])); p.closePath(); } return p; }; big.water = poly(C.water, new Path2D()); big.area = poly([C.area], new Path2D()); }
  const s = big.s * d; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#cfd6cb'; g.fillRect(0, 0, w, h); g.setTransform(s, 0, 0, s, w / 2 - mX(big.x) * s, h / 2 - mY(big.y) * s); g.fillStyle = '#e4ead9'; g.fill(big.area); g.fillStyle = '#8fbfdc'; g.fill(big.water, C.sea ? 'evenodd' : 'nonzero'); g.lineCap = 'round';
  const px = d / s, show = [1, 1, 1, .02, .09, .3]; for (const q of [5, 4, 3, 2, 1, 0]) if (big.s >= show[q] || q < 3) { const wd = Math.max([2.6, 2.4, 2, 1.6, 1.3, 1][q] * px, [20, 18, 16, 12, 8, 6][q] * MS); g.strokeStyle = '#8d8a83'; g.lineWidth = wd + 1.4 * px; if (q < 4) g.stroke(big.paths[q]); g.strokeStyle = q < 2 ? '#f0a04b' : q < 4 ? '#ffd873' : '#fff'; g.lineWidth = wd; g.stroke(big.paths[q]); }
  if (big.s > .35) for (const t of tiles.values()) if (t.map) g.drawImage(t.map, mX(t.x0), mY(t.y0 + TS), TS * MS + .3, TS * MS + .3); overlay(g, px, C.dest.map(d => [mX(d[6]) - 9 * px, mY(d[7]) + 8 * px, 18 * px])); g.translate(mX(car.x), mY(car.y)); g.rotate(Math.PI / 2 - car.a); arrow(g, px); ui.jump.hidden = !goal;
}
const bigSoon = () => { if (!bigQ) { bigQ = true; requestAnimationFrame(drawBig); } };
function bindBig() {
  const P = new Map(), c = ui.big; let moved = 0, d0 = 0; const zoom = (k, x, y) => { const s = clamp(big.s * k, .008, 4), r = c.getBoundingClientRect(), u = (x - r.left - r.width / 2) / big.s / MS, v = -(y - r.top - r.height / 2) / big.s / MS; big.x += u * (1 - big.s / s); big.y += v * (1 - big.s / s); big.s = s; bigSoon(); }, mid = () => { const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  $(c).on('pointerdown', ({ originalEvent: e }) => { c.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) moved = 0; d0 = 0; }).on('pointermove', ({ originalEvent: e }) => { const q = P.get(e.pointerId); if (!q) return; const dx = e.clientX - q[0], dy = e.clientY - q[1]; P.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.hypot(dx, dy); if (P.size === 1) { big.x -= dx / big.s / MS; big.y += dy / big.s / MS; bigSoon(); } else { moved = 99; const [a, b] = [...P.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d0) zoom(l / d0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); d0 = l; } })
    .on('pointerup pointercancel', ({ originalEvent: e }) => { const had = P.delete(e.pointerId); d0 = 0; if (had && !P.size && moved < 8 && e.type === 'pointerup') tapBig(e); });
  c.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0015), e.clientX, e.clientY); }, { passive: false }); $('#zin').on('click', () => zoom(1.7, ...mid())); $('#zout').on('click', () => zoom(1 / 1.7, ...mid())); $('#jump').on('click', () => { if (goal) jump(goal); });
}
function tapBig(e) {
  const r = ui.big.getBoundingClientRect(), x = big.x + (e.clientX - r.left - r.width / 2) / big.s / MS, y = big.y - (e.clientY - r.top - r.height / 2) / big.s / MS, reach = 22 / big.s / MS; let i = -1, bd = reach; C.dest.forEach((d, k) => { const q = Math.hypot(d[6] - x, d[7] - y); if (q < bd) { bd = q; i = k; } }); if (i >= 0) { setGoal(destGoal(i)); return drawBig(); }
  const n = tileAt(x, y)?.ok ? nearestRoad(x, y, q => q.c > 0) : null; if (n && n.d < 120) { const p = at(n.e, n.s); setGoal({ name: n.e.name || '지정한 곳', id: n.e.id, s: n.s, x: p.x, y: p.y }); return drawBig(); }
  let b = 1e18, g = null; for (let k = 0; k < G.id.length; k++) { if ((G.c[k] & 15) === 0) continue; const ax = G.nx[G.a[k]], ay = G.ny[G.a[k]], dx = G.nx[G.b[k]] - ax, dy = G.ny[G.b[k]] - ay, u = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1), q = (x - ax - u * dx) ** 2 + (y - ay - u * dy) ** 2; if (q < b) { b = q; g = { k, u, x: ax + u * dx, y: ay + u * dy }; } }
  if (g && Math.sqrt(b) < Math.max(reach * 2, 150)) { const q = stubOf(G.id[g.k]); setGoal({ name: q.name || '지정한 곳', id: q.id, s: g.u * q.L, x: g.x, y: g.y }); } drawBig();
}
// 고른 곳에서 출발: 그 둘레를 다 불러온 뒤에 차를 놓는다
let jumping = null;
async function jump(g) {
  if (jumping) return; const p = jumping = { ...g }; ui.map.hidden = true; ui.menu.hidden = true; ui.hud.hidden = false; run = false; for (const c of ai) c.on = false; const z = farH(p.x, p.y); Object.assign(car, { x: p.x, y: p.y, z, v: 0, st: 0, vz: 0 }); route = null; bindRoute(); toast((p.name || '고른 곳') + ' 둘레를 불러오는 중', 'wait'); want();
  while (!near2(p.x, p.y, 260)) { await new Promise(r => setTimeout(r, 40)); if (window.noLoop) { T += .1; want(); pump(30); } }
  const e = RL.get(p.id), s = e ? clamp(p.s, 3, Math.max(3, e.L - 3)) : 0, n = e ? { e, s } : nearestRoad(p.x, p.y, q => q.c > 0); placeOn(n.e, Math.min(n.s, n.e.L), 1); jumping = null; pend = near = null; for (const k in keys) keys[k] = 0; for (const a of sigA) a.g = 0; run = true; camSnap = true; goal = null; farT = -99; lowDirty = true; const i = p.i ?? -1; if (i >= 0) { stamps.add(i); save(); } fresh = false; setGoal(null); toast('여기서 출발합니다', 'good'); want(); for (const c of ai) spawn(c, 40);
}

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
const KEY = 'drive-' + window.REGION; function save() { try { localStorage.setItem(KEY, JSON.stringify([...stamps].map(i => C.dest[i][0]))); } catch { } }
// 여행지 목록: 종류 단추로 고르고, 차에서 가까운 차례로 보여 준다
let kind = ''; const km = d => { const m = Math.hypot(d[6] - car.x, d[7] - car.y); return m < 950 ? Math.max(50, Math.round(m / 50) * 50) + 'm' : (m / 1000).toFixed(m < 9950 ? 1 : 0) + 'km'; };
$('#kinds').on('click', 'button', function () {
  const k = this.dataset.k; if (k !== '?') { kind = k; return drawDest(); }
  const l = C.dest.map((d, i) => i).filter(i => inKind(i) && i !== goal?.i), o = l.filter(i => !stamps.has(i)), q = o.length ? o : l; if (!q.length) return;
  setGoal(destGoal(q[Math.floor(Math.random() * q.length)])); toast(goal.name + '까지 안내합니다', 'good');
});
const inKind = i => !kind || C.dest[i][9] === kind;
function drawDest() {
  ui.cnt.textContent = `스탬프 ${stamps.size}/${C.dest.length}`; const n = {}; for (const d of C.dest) n[d[9]] = (n[d[9]] || 0) + 1;
  const chip = (k, t) => { const b = document.createElement('button'); b.textContent = t; b.dataset.k = k; b.setAttribute('aria-pressed', kind === k); return b; };
  ui.kinds.replaceChildren(chip('', '전체 ' + C.dest.length), ...['명소', '자연', '시장', '문화', '교통', '생활'].filter(k => n[k]).map(k => chip(k, k + ' ' + n[k])), chip('?', '아무 곳이나'));
  ui.dest.replaceChildren(...C.dest.map((d, i) => i).filter(inKind).sort((a, b) => (goal?.i === b) - (goal?.i === a) || Math.hypot(C.dest[a][6] - car.x, C.dest[a][7] - car.y) - Math.hypot(C.dest[b][6] - car.x, C.dest[b][7] - car.y)).map(i => { const d = C.dest[i], l = document.createElement('li'), b = document.createElement('button'), s = document.createElement('small'), m = document.createElement('em'); b.append(d[0], s, m); s.textContent = d[1]; m.textContent = stamps.has(i) ? '스탬프 완료' : goal?.i === i ? '안내 중' : km(d); b.dataset.i = i; if (goal?.i === i) b.className = 'sel'; l.append(b); return l; }));
}
function play(on) { run = on; ui.menu.hidden = on; ui.hud.hidden = !on; ui.map.hidden = true; camSnap = true; for (const k in keys) keys[k] = 0; if (on) { ui.go.textContent = '이어서 운전'; if (!ready) toast('출발 준비 중', 'wait'); } else drawDest(); }
function bigMap(on) { ui.map.hidden = !on; run = !on; if (on) { if (!big.s) big.s = .12; big.x = car.x; big.y = car.y; drawBig(); } }
let ac, osc, gain, snd = false;
function sound() { snd = !snd; if (!ac) { ac = new AudioContext(); osc = ac.createOscillator(); osc.type = 'sawtooth'; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; gain = ac.createGain(); gain.gain.value = 0; osc.connect(f).connect(gain).connect(ac.destination); osc.start(); } ui['b-snd'].textContent = snd ? '소리 끄기' : '소리 켜기'; }
function bind() {
  const K = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'brake' };
  $(window).on('keydown', ({ originalEvent: e }) => { const k = K[e.code]; if (k && run) { keys[k] = 1; e.preventDefault(); return; } if (e.repeat || !W) return; if (e.code === 'KeyM' && ui.menu.hidden) bigMap(ui.map.hidden); else if (e.code === 'KeyC' && run) nextCam(); else if (e.code === 'KeyR' && run) reset(); else if (e.code === 'Escape') { if (!ui.map.hidden) bigMap(false); else play(!run); } })
    .on('keyup', ({ originalEvent: e }) => { const k = K[e.code]; if (k) keys[k] = 0; }).on('blur', () => { for (const k in keys) keys[k] = 0; }).on('resize', () => { resize(); if (!ui.map.hidden) drawBig(); });
  $('#go').on('click', () => { if (!goal) setGoal(destGoal([2, ...W.dest.keys()].find(i => !stamps.has(i)) ?? 0)); face(); play(true); }); $('#dest').on('click', 'button', function () { setGoal(destGoal(+this.dataset.i)); face(); play(true); });
  $('#b-map').on('click', () => bigMap(true)); $('#mapx').on('click', () => bigMap(false)); $('#b-cam').on('click', nextCam); $('#b-reset').on('click', reset); $('#b-menu').on('click', () => play(false)); $('#b-snd').on('click', sound); $('#btns button').on('click', function () { this.blur(); });
  $('#est').on('change', function () { showEst = this.checked; placeSignals(); });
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
function world(ms) {               // 칸 관리: 0.25초마다 필요한 칸을 살피고, 그리기 사이에 조금씩 만든다
  if (T - wantT > .25 || T < wantT) { wantT = T; want(); tickPorts(); for (const m of BMG) if (BMS === 2) m.visible = Math.hypot(car.x + 200, car.y) < 2300; } const t = tileAt(car.x, car.y); pump(ms ?? (t?.nearOk && near2(car.x, car.y, 180) ? (MOBILE ? 3 : 5) : 14)); if (routeDirty) bindRoute(); if (sigDirty) placeSignals(); farLand();
}
function draw(dt) { world(); drawCars(); camera(dt); nearTrees(); nearCars(); waterTex.offset.set(T0() * .012, T0() * .007); if (fr % 12 === 0) tickLabels(); if (run) { if (fr % 3 === 0) { hud(); drawMini(); } if (gain) { osc.frequency.value = 42 + Math.abs(car.v) % 14 * 7; gain.gain.value = snd ? .035 + keys.up * .03 : 0; } } else if (gain) gain.gain.value = 0; renderer.render(scene, cam); fr++; }
function loop(t) {
  requestAnimationFrame(loop); const dt = Math.min((t - prevT) / 1000, .25); prevT = t; if (!ui.map.hidden) return; if (jumping) { T += dt; world(40); if (++fr % 5 === 0) draw(dt); return; }
  if (!run && MOBILE) { T += dt; if (jobNow || inflight || !near2(car.x, car.y, 180)) { world(8); draw(dt); } return; } step(dt); draw(dt);
  if (dt < .2) { slowT += dt; if (++slowN === 90) { const a = slowT / 90; if (a > .024 && ratio > .7) { ratio = Math.max(.7, ratio * .82); renderer.setPixelRatio(ratio); resize(); if (ratio < 1 && sun.shadow.mapSize.x > 1024 && MOBILE) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; } } slowT = slowN = 0; } }   // 느리면 해상도를 낮춘다
}
const FACTS_ = () => [['도로', '모양, 이름, 일방통행, 다리와 터널 위치는 OpenStreetMap 데이터입니다. 차로 수는 지도에 기록된 도로는 기록대로, 가까운 같은 이름의 도로에 기록이 있으면 그 값으로, 나머지는 이름과 등급, 건물 사이 간격으로 추정했습니다. 대구, 여수, 서울, 부산은 도로 폭, 중심, 교차로 모퉁이, 인도의 위치와 폭을 국토지리정보원 국가기본도(2026년 7월)의 차도경계면과 보도경계면에 맞췄고, 차로 수도 그 폭과 국가기본도의 차로 수로 확인했습니다. 자료에 없는 좁은 진입로는 추정입니다. 대구, 서울, 부산의 땅 높이는 국가기본도 등고선과 표고점으로 계산했고, 여수의 땅 높이는 위성 높이를 국가기본도 표고점으로 바로잡은 것이라 표고점 사이의 높이는 추정입니다. 차로 폭, 정지선 위치, 다리 높이, 터널 모양은 추정입니다. 노면 화살표는 회전차로가 기록된 도로만 기록대로이고 나머지는 추정입니다.'], ['건물', '위치, 바닥 모양, 용도, 층수는 국토교통부 GIS건물통합정보(2026년 12월)입니다. 지붕 색은 유럽우주국 센티널2 위성이 2025년과 2026년 맑은 날 찍은 사진(한 점 10m)에서 건물마다 잰 색입니다. 바닥이 400㎡보다 작은 건물은 이웃과 섞여 부정확하고, 70㎡보다 작은 건물은 추정입니다. 층수가 비어 있는 건물의 층수와 벽의 색은 추정입니다. 이 자료에 없는 건물 일부는 OpenStreetMap과 Overture에서, 비닐하우스는 GlobalBuildingAtlas(뮌헨공과대학교)에서 가져왔습니다. 외벽은 종류별로 만든 재질이며 실제 모습이 아닙니다. ' + (SEAR ? '' : '봉무동의 주요 건물은 대구시 3D지도와 신문 기사 사진을 눈으로 보고 비슷하게 다시 그렸습니다.')], ['신호등·횡단보도', '지도에 기록된 신호 교차로는 ' + C.nsig[0] + '곳이고 ' + C.nsig[1] + '곳은 도로 등급으로 추정했습니다. 횡단보도도 일부만 기록된 자리입니다. 기둥 위치와 신호 주기는 모두 추정입니다.'], ['지형', '산과 언덕은 공개 고도 데이터이고, 풀밭과 맨땅의 색은 센티널2 위성 사진에 맞췄습니다. 도로 주변은 매끈하게 다듬었습니다.'], ['버스정류장', '위치는 지도 데이터이고, 모양은 대구 정류장이 나온 신문 기사 사진을 보고 직접 만들었습니다.' + (SEAR ? ' 여수 정류장의 실제 모양은 확인하지 못했습니다.' : '') + ' 유리 승강장은 큰길에만 두었습니다(추정).'], ['여행지·상호', 'Overture Maps 장소 데이터입니다. 폐업이나 이전이 반영되지 않았을 수 있습니다.'], ['내 차', '테슬라 모델 Y(2025, 주니퍼)의 공식 길이, 너비, 높이, 축거에 맞춰 직접 그렸습니다. 세부 곡선과 램프 모양은 추정입니다.'], ['나무', '길가와 단지, 공원의 나무 가운데 일부는 메타와 세계자원연구소의 1m 나무 높이 지도(CHM v2, CC BY 4.0)에서 찾은 자리와 높이입니다. 그 지도의 사진이 오래되어 빠진 곳은 2025년과 2026년 센티널2 위성 사진에서 초록이 보이는 자리에 심었고, 이 나무들의 10m 안 자리와 높이는 추정입니다. 나무 종류와 산속 나무 한 그루씩의 자리도 추정입니다.'], ['전봇대·다른 차', '실사에 가깝게 보이도록 임의로 배치했습니다.']];
async function start() {
  buildSky(); landKit(); roadKit(); buildKit(); treeKit(); poleKit(); buildSignals(); stopsOf = stopKit({ merge, col, tex, std, put: (g, m, l) => inst(g, m, l.map(([x, y, a, z]) => new THREE.Matrix4().makeRotationY(a).setPosition(x, z, -y)), { cast: 1, far: MOBILE ? 350 : 600 }) });
  for (const d of C.dest) destL.push({ txt: d[0], bg: '#00643c', x: d[2], y: d[3], z: farH(d[2], d[3]) + 16, s: null, dest: 1 });
  carMesh = playerCar(); scene.add(carMesh);
  aiMat = [new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .36, metalness: .3, clearcoat: 1, clearcoatRoughness: .06, side: THREE.DoubleSide }), std({ roughness: .05, metalness: .55, envMapIntensity: 1.2, side: THREE.DoubleSide }), std({ roughness: .4, metalness: .25, side: THREE.DoubleSide })];
  const ETC = etcMat(); aiMesh = [...carGeos(MOBILE), ...busGeo({ merge, col })].map((g, i) => { const m = new THREE.InstancedMesh(g, i < 32 ? [aiMat[0], ETC][i & 1] : aiMat[i - 32], Math.max(1, AIK.filter(k => k === Math.min(BUSK, i >> 1)).length)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; });
  try { for (const n of JSON.parse(localStorage.getItem(KEY) || '[]')) { const i = C.dest.findIndex(d => d[0] === n); if (i >= 0) stamps.add(i); } } catch { }
  OX = C.start[0]; OY = C.start[1]; cables(); OX = OY = 0;
  parkMesh = carGeos(true).slice(0, NK * 2).map((g, i) => { const m = new THREE.InstancedMesh(g, i & 1 ? ETC : aiMat[0], PN); m.count = 0; m.castShadow = !(i & 1); m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); return m; });
  for (let i = 0; i < NAI; i++) { const k = AIK[i], n = AIN[k]++; ai.push({ on: false, bus: isBus(i), k, i: n }); aiMesh[k * 2].setColorAt(n, k === BUSK ? BUSBLUE : paintOf(k, rand(i + 5))); }
  for (const [a, b] of FACTS_()) { const r = ui.facts.insertRow(); r.insertCell().textContent = a; r.insertCell().textContent = b; } bind(); bindBig(); resize();
  const [SX, SY, SN] = C.start; Object.assign(car, { x: SX, y: SY, z: farH(SX, SY) }); const bar = ui.load.querySelector('i'), sp = ui.load.querySelector('span'); sp.textContent = SN + ' 도로와 건물을 세우는 중';
  for (let n = 0; ; n++) { T += .3; want(); pump(40); let a = 0, b = 0; for (const t of tiles.values()) if (t.d0 < 420) { b++; a += t.nearOk ? 1 : t.lowOk ? .5 : t.ok ? .3 : 0; } bar.style.width = (b ? a / b * 100 : 0) + '%'; if (b && near2(car.x, car.y, 420)) break; await new Promise(r => setTimeout(r, 4)); }
  const s = nearestRoad(SX, SY, e => e.c >= (/busan|seoul/.test(window.REGION) ? 2 : 3) && e.c <= (window.REGION === 'yeosu' ? 6 : 4)); placeOn(s.e, s.s, 1); fresh = true; want(); placeSignals(); T += 2; farLand(); tickPorts(); for (const c of ai) spawn(c, 40); drawDest(); tickSignals(0);
  const open = () => { ready = true; ui.load.hidden = true; ui.go.hidden = false; ui.go.disabled = false; if (run) toast('출발!'); };
  window.game = { laneMid, car, keys, ai, step, draw, world, pump, want, tiles, jump, play, setGoal, destGoal, renderer, scene, RL, C, near2, nearestRoad, placeOn, at, terr, score, BMG, get R() { return [...RL.values()]; }, get sigA() { return sigA; }, get jobs() { return !!jobNow || inflight; }, get route() { return route; }, get routeLen() { return routeLen; }, cam: m => { camMode = m; camSnap = true; }, get goal() { return goal; } };
  ui.gl.addEventListener('webglcontextlost', () => window.fail('그래픽 메모리 부족'));
  if (window.noLoop) return open();
  sp.textContent = '화면을 준비하는 중'; drawCars(); camera(0);
  Promise.race([renderer.compileAsync(scene, cam), new Promise(r => setTimeout(r, 12000))]).catch(() => { }).then(() => { draw(.01); requestAnimationFrame(() => setTimeout(() => { open(); requestAnimationFrame(t => { prevT = t; loop(t); }); })); });
}
load().then(d => { prepare(d); return start(); }).catch(e => { console.error(e); window.fail(e.message); });
