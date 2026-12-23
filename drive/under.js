// 팔공로 지하차도와 덮개 위 녹지: 항공사진을 보고 직접 만들었다. 북쪽 입구 위치, 깊이, 벽 모양은 추정
import * as THREE from 'three';
const S = [[-430, 31.55], [-330, 30.75], [-255, 30.5], [-147, 30.3], [-110, 30.2], [-72, 29.9], [-20, 29.5], [50, 29.55], [140, 29.9], [205, 30.2]], Y0 = -430, Y1 = 205, C0 = -255, C1 = 25;
const surf = y => { let i = 0; while (i < S.length - 2 && S[i + 1][0] < y) i++; const [a, b] = S[i], [c, d] = S[i + 1]; return b + (d - b) * Math.min(1, Math.max(0, (y - a) / (c - a))); };
const depth = y => 6.3 * (y >= C0 && y <= C1 ? 1 : y < C0 ? Math.max(0, (y - Y0) / 175) : Math.max(0, (Y1 - y) / 180)), cx = y => -66.1 + (y - 22) * (y > 22 ? .0155 : .0105), W = 7.6;
const ISLE = [[C0 + 1, -151], [-64, C1 - 1]], isleW = (y, a, b) => 4.9 * Math.sqrt(Math.min(1, Math.max(.02, Math.min(y - a, b - y) / 7)));
export const deckAt = (x, y, z) => { if (window.REGION !== 'bongmu' || y < C0 || y > C1 || Math.abs(x - cx(y)) > W + .5 || z < surf(y) - 2) return null; const i = ISLE.find(q => y > q[0] && y < q[1]); return surf(y) + (i && Math.abs(x - cx(y)) < isleW(y, ...i) ? .25 : .05); };   // 덮개 위에 있을 때의 높이
export const isUnder = e => window.REGION === 'bongmu' && e.name === '팔공로' && e.w === 15;
export const crossing = e => { if (window.REGION !== 'bongmu') return false; const x = Math.abs(e.p[(e.n >> 1) * 3] + 67), y = Math.abs(e.p[(e.n >> 1) * 3 + 1] + 110); return x < 24 && y < 9 || x < 9 && y < 40 && !isUnder(e); };            // 팔공로 사거리 안쪽
export const hole = window.REGION !== 'bongmu' ? '' : 'float hy=-wp.z,hx=-66.1+(hy-22.)*(hy>22.?.0155:.0105);if(hy>-430.&&hy<205.&&abs(wp.x-hx)<7.6)discard;';      // 땅에 지하차도 자리를 뚫는다
export function underpass({ Geo, std, col, tex, TT, addWall }) {
  const D = THREE.DoubleSide, G = {}, put = (m, c) => { const g = G[m] ||= new Geo(); g.w = col(c); return g; };
  const strip = (m, y0, y1, f, c, step = 5) => { const g = put(m, c); let p = null; const n = Math.ceil((y1 - y0) / step); for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n, q = f(y).map(([x, z, nx, nz]) => g.v(cx(y) + x, y, z, ...g.w, (nx ? z : cx(y) + x) / 6, y / 6, nx, 0, nz)); if (p) { const P = i => [0, 1, 2].map(k => g.p[i * 3 + k]), A = P(p[0]), B = P(q[0]), C = P(q[1]), u = B.map((v, k) => v - A[k]), v = C.map((w, k) => w - A[k]), N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], t = g.n.slice(p[0] * 3, p[0] * 3 + 3); N[0] * t[0] + N[1] * t[1] + N[2] * t[2] >= 0 ? g.q(p[0], q[0], q[1], p[1]) : g.q(p[0], p[1], q[1], q[0]); } p = q; } };
  const box = (m, x, y, z, w, d, h, c) => { const g = put(m, c), P = [[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2]]; for (let i = 0; i < 4; i++) { const A = P[i], B = P[(i + 1) % 4], l = Math.hypot(B[0] - A[0], B[1] - A[1]), nx = (B[1] - A[1]) / l, ny = (A[0] - B[0]) / l; g.q(g.v(...A, z, ...g.w, 0, z / 6, nx, ny, 0), g.v(...B, z, ...g.w, l / 6, z / 6, nx, ny, 0), g.v(...B, z + h, ...g.w, l / 6, (z + h) / 6, nx, ny, 0), g.v(...A, z + h, ...g.w, 0, (z + h) / 6, nx, ny, 0)); } for (const k of [0, h]) g.q(...P.map(q => g.v(...q, z + k, ...g.w, q[0] / 6, q[1] / 6, 0, 0, k ? 1 : -1))); };
  const bot = y => surf(y) - depth(y) - .3;
  for (const s of [-1, 1]) {
    strip('wall', C0, C1, y => [[s * W, bot(y), -s, 0], [s * W, surf(y) - .5, -s, 0]], '#c9c8c2');
    for (const [a, b] of [[Y0, C0], [C1, Y1]]) {                                                           // 입구 양쪽 옹벽과 방호벽
      strip('wall', a, b, y => [[s * W, bot(y), -s, 0], [s * W, surf(y) + .95, -s, 0]], '#d6d5cf'); strip('wall', a, b, y => [[s * (W + .3), surf(y) + .95, 0, 1], [s * W, surf(y) + .95, 0, 1]], '#e2e1db'); strip('wall', a, b, y => [[s * (W + .3), surf(y) - .3, s, 0], [s * (W + .3), surf(y) + .95, s, 0]], '#d6d5cf');
      strip('tile', a, b, y => [[s * (W - .04), bot(y) + .9, -s, 0], [s * (W - .04), Math.max(bot(y) + .9, surf(y) - 1.2), -s, 0]], '#e9ecec');
    }
    strip('tile', C0, C1, y => [[s * (W - .04), bot(y) + 1, -s, 0], [s * (W - .04), surf(y) - 1.9, -s, 0]], '#eef0ee'); strip('lamp', C0 + 3, C1 - 3, y => [[s * 3.2 - .12, surf(y) - .74, 0, -1], [s * 3.2 + .12, surf(y) - .74, 0, -1]], '#fff3d6');
    for (let y = Y0; y < Y1; y += 12) { const b = Math.min(Y1, y + 12), t = y >= C0 - 6 && b <= C1 + 6; addWall([cx(y) + s * W, y, cx(b) + s * W, b, bot((y + b) / 2) - 1, surf((y + b) / 2) + (t ? -1.5 : 1)]); }
  }
  for (const [y, d] of [[C0, -1], [C1, 1]]) { box('wall', cx(y), y + d * .3, surf(y) - 1.5, 2 * W + 1.2, .8, 2.6, '#dddcd6'); addWall([cx(y) - W, y, cx(y) + W, y, surf(y) - .5, surf(y) + 1]); }
  strip('ceil', C0, C1, y => [[-W, surf(y) - .7, 0, -1], [W, surf(y) - .7, 0, -1]], '#8d8d88');
  strip('deck', C0, C1, y => [[-W - .5, surf(y) + .045, 0, 1], [W + .5, surf(y) + .045, 0, 1]], '#c4c4c6');
  for (const s of [-1, 1]) strip('deck', C0, C1, y => [[s * (W + .5), surf(y) + .045, 0, 1], [s * (W + 4), surf(y) - .03, 0, 1]], '#c4c4c6');      // 옆길과 덮개 사이 틈을 메운다
  for (const [a, b] of ISLE) {                                                    // 나무가 있는 가운데 섬
    const w = y => isleW(y, a, b);
    strip('grass', a, b, y => [[-w(y), surf(y) + .24, 0, 1], [w(y), surf(y) + .24, 0, 1]], '#c3d39a', 1.4); for (const s of [-1, 1]) { strip('wall', a, b, y => [[s * w(y), surf(y), s, 0], [s * w(y), surf(y) + .26, s, 0]], '#d8d7d1', 1.4); strip('wall', a, b, y => [[s * w(y), surf(y) + .26, 0, 1], [s * Math.max(0, w(y) - .22), surf(y) + .26, 0, 1]], '#d8d7d1', 1.4); }
  }
  for (const [a, b] of [[-136, -129], [-91, -84]]) for (let y = a; y < b; y += 1.6) { const g = put('paint', '#d9d9d2'); g.q(...[[-3.6, 0], [3.6, 1.8], [3.6, 2.2], [-3.6, .4]].map(([x, d]) => g.v(cx(y) + x, y + d, surf(y) + .1, ...g.w))); }   // 안전지대 빗금
  const M = {
    wall: { map: TT('concrete') }, ceil: { map: TT('concrete') }, grass: { map: TT('grass') }, paint: { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }, deck: { map: TT('asphalt'), normalMap: TT('asphalt_n', false), roughness: .88 }, lamp: { emissive: '#fff0c8', emissiveIntensity: 2.2 },
    tile: { roughness: .35, map: tex(128, 128, (g, w, h) => { g.fillStyle = '#eceeed'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(120,130,135,.55)'; for (let i = 0; i < 4; i++) { g.fillRect(i * 32, 0, 1.5, h); g.fillRect(0, i * 32, w, 1.5); } }) }
  };
  for (const n in G) G[n].mesh(std({ side: D, ...M[n] }), { cast: n === 'wall' || n === 'deck' });
}
