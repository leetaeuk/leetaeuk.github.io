// 기사 사진과 대구3D지도를 눈으로 보고 직접 만든 두 건물. 사진은 쓰지 않았고 치수는 눈대중(추정)이다.
import * as THREE from 'three';
export function landmarks({ Geo, tex, std, col, rand }) {
  const D = THREE.DoubleSide, G = {}, put = (m, w = '#ffffff') => { const g = G[m] ||= new Geo(), c = col(w); g.w = c; return g; };
  // 꼭짓점을 둥글리고 약 1m 간격으로 나눈 길. [x, y, 바깥 방향 x, y, 거리]
  const path = (P, r = 0, closed = false) => {
    const n = P.length, o = [];
    for (let i = 0; i < n; i++) {
      const p = P[i], a = P[(i - 1 + n) % n], b = P[(i + 1) % n];
      if (!r || (!closed && (i === 0 || i === n - 1))) { o.push(p); continue; }
      const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), k = Math.min(r, la * .45, lb * .45), A = [p[0] + (a[0] - p[0]) / la * k, p[1] + (a[1] - p[1]) / la * k], B = [p[0] + (b[0] - p[0]) / lb * k, p[1] + (b[1] - p[1]) / lb * k];
      for (let t = 0; t <= 8; t++) { const u = t / 8, v = 1 - u; o.push([v * v * A[0] + 2 * u * v * p[0] + u * u * B[0], v * v * A[1] + 2 * u * v * p[1] + u * u * B[1]]); }
    }
    if (closed) o.push(o[0]);
    const q = []; let s = 0;
    for (let i = 0; i + 1 < o.length; i++) { const [x, y] = o[i], [X, Y] = o[i + 1], l = Math.hypot(X - x, Y - y); if (l < 1e-6) continue; const m = Math.max(1, Math.ceil(l)); for (let j = 0; j < m; j++) q.push([x + (X - x) * j / m, y + (Y - y) * j / m, 0, 0, s + l * j / m]); s += l; }
    q.push([...o[o.length - 1], 0, 0, s]);
    q.forEach((p, i) => { const a = q[i ? i - 1 : closed ? q.length - 2 : 0], b = q[i < q.length - 1 ? i + 1 : closed ? 1 : i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; p[2] = (b[1] - a[1]) / l; p[3] = (a[0] - b[0]) / l; });
    return q;
  };
  // 길을 따라 세운 띠. lo, hi는 높이(수 또는 거리의 함수), off는 바깥으로 민 거리, d는 두께
  const band = (m, p, lo, hi, { off = 0, d = 0, from = -1e9, to = 1e9, tw = 1, th = 1, c, z = 0, u0 = 0 } = {}) => {
    const g = put(m, c), f = (h, s) => typeof h === 'function' ? h(s) : h, w = g.w; let a = null;
    for (const [x, y, nx, ny, s] of p) {
      if (s < from || s > to) continue;
      const l = f(lo, s), h = f(hi, s); if (h - l < .02) { a = null; continue; }
      const X = x + nx * off, Y = y + ny * off, u = (s - u0) / tw, I = [X - nx * d, Y - ny * d], b = [g.v(X, Y, z + l, ...w, u, l / th, nx, ny, 0), g.v(X, Y, z + h, ...w, u, h / th, nx, ny, 0)];
      if (d) b.push(g.v(X, Y, z + l, ...w, u, 0, 0, 0, -1), g.v(...I, z + l, ...w, u, d / th, 0, 0, -1), g.v(X, Y, z + h, ...w, u, 0, 0, 0, 1), g.v(...I, z + h, ...w, u, d / th, 0, 0, 1));
      if (a) { g.q(a[0], b[0], b[1], a[1]); if (d) { g.q(a[2], a[3], b[3], b[2]); g.q(a[4], b[4], b[5], a[5]); } } a = b;
    }
  };
  const flat = (m, P, z, c, t = 6) => { const g = put(m, c), k = g.p.length / 3; for (const [x, y] of P) g.v(x, y, z, ...g.w, x / t, y / t); for (const f of THREE.ShapeUtils.triangulateShape(P.map(q => new THREE.Vector2(q[0], q[1])), [])) g.i.push(...f.map(v => v + k)); };
  const box = (m, x, y, z, w, d, h, c, a = 0, lean = 0) => { const C = Math.cos(a), S = Math.sin(a), g = put(m, c), P = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([p, q]) => [x + (p * C - q * S) / 2, y + (p * S + q * C) / 2]); for (let i = 0; i < 4; i++) { const A = P[i], B = P[(i + 1) % 4], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, nx = (B[1] - A[1]) / l, ny = (A[0] - B[0]) / l, e = [C * lean, S * lean]; g.q(g.v(...A, z, ...g.w, 0, 0, nx, ny, 0), g.v(...B, z, ...g.w, l / 3, 0, nx, ny, 0), g.v(B[0] + e[0], B[1] + e[1], z + h, ...g.w, l / 3, h / 3, nx, ny, 0), g.v(A[0] + e[0], A[1] + e[1], z + h, ...g.w, 0, h / 3, nx, ny, 0)); } g.q(...P.map(q => g.v(q[0] + C * lean, q[1] + S * lean, z + h, ...g.w))); };
  const sm = (a, b, s) => { const t = Math.min(1, Math.max(0, (s - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;

  /* 대구텍스타일콤플렉스 */
  {
    const z = 28.1, S = path([[-161, -366], [-227, -369], [-227, -405], [-178, -409], [-155, -420], [-115, -421], [-117, -386], [-126, -371]], 7), at = (x, y) => S.reduce((a, p) => Math.hypot(p[0] - x, p[1] - y) < Math.hypot(a[0] - x, a[1] - y) ? p : a)[4];
    const k = at(-227, -405), a = k + 27, b = k + 50, c1 = at(-155, -420), e = at(-115, -421), o = { z, tw: 4.8, th: 2.4 };
    const up = s => mix(11.4, 24.6, sm(a, b, s)), top = s => mix(28, 22, sm(b - 4, c1 + 10, s)) - 4 * sm(c1 + 6, c1 + 22, s);
    band('metal', S, up, top, { ...o, to: b, d: 2.2 });                                                     // 위쪽 은색 덩어리
    band('metal', S, s => mix(5, 15.6, sm(a, b + 4, s)), s => mix(10, 18.2, sm(a, b + 4, s)), { ...o, d: 2.4, c: '#f4f6f7', from: k - 32, to: c1 - 1 }); // 아래에서 위로 올라가는 띠
    band('metal', S, s => top(s) - 2.6, top, { ...o, from: b - 1, to: c1 + 8, d: 3, off: .5 });              // 지붕에서 동쪽으로 내려오는 띠
    band('metal', S, s => mix(12.6, 14, sm(c1, e, s)), s => Math.max(17.8, top(s)), { ...o, from: c1 - 2, d: 2.4, off: .5 }); band('metal', S, 2.4, 3.6, { ...o, from: c1 + 2, d: 2, off: .5 });
    band('dark', S, 9.8, 11.6, { z, off: -1.2, to: b }); band('dark', S, 0, 5.2, { z, off: -7, to: a + 4 });   // 띠창과 필로티 안쪽
    band('glass', S, 0, s => s < c1 ? 21 : 14, { z, off: -1, tw: 6, th: 4, from: a - 4 }); band('red', S, 13.2, 14.4, { z, off: -.2, from: c1 + 10 });
    for (let s = k - 20; s < a + 2; s += 9) { const p = S.find(q => q[4] >= s); box('white', p[0] - p[2] * 2.4, p[1] - p[3] * 2.4, z - .3, 1.1, 1.1, 5.4, '#c9c8c3'); }
    for (const h of [13.6, 14.9]) band('dark', S, h, h + .22, { z, off: .05, from: k + 13, to: a + 6 });
    for (let i = 0; i < 9; i++) { const h = 16 + i * .95; let s = a; while (up(s) < h && s < b) s += .5; band('dark', S, h, h + .22, { z, off: .05, from: s - 11 + i * .5, to: s - 1.4 }); }
    { const p = S.find(q => q[4] >= c1 - 9); box('metal', p[0], p[1] - .6, z - .3, 5, 2.6, 18.6, '#c3c8cb', -.25, 9); }    // 기울어진 기둥벽
    const R = S.map(p => [p[0] - p[2] * 2, p[1] - p[3] * 2]), W = R.filter((p, i) => S[i][4] <= b), F = R.filter((p, i) => S[i][4] >= b);
    flat('white', W, z + 27, '#a5a096'); flat('white', [...F, W[0]], z + 16.8, '#7f3b31'); flat('white', S.map(p => [p[0] - p[2] * .3, p[1] - p[3] * .3]).filter((p, i) => S[i][4] <= b), z + 5.05, '#b9bcbd');
    band('metal', path([W[W.length - 1], W[0]]), 0, 27.6, { ...o }); band('glass', path([R[R.length - 1], R[0]]), 0, 17, { z, tw: 6, th: 4 }); box('solar', -190, -385, z + 27.1, 14, 8, .5, '#ffffff'); box('white', -204, -392, z + 27, 18, 4, .5, '#6f5a4c'); box('white', -206, -378, z + 27, 34, 3, .5, '#6f5a4c'); box('white', -184, -396, z + 27, 6, 5, 3, '#b8b3a8'); box('white', -122, -385, z + 16.8, 5, 5, 6, '#c9c9c5');
    // 업무동: 위 네 층은 흰 격자창, 아래는 유리 외벽, 남동쪽 모서리는 흰 벽이 바닥까지 내려온다
    const P = [[-152, -376], [-127, -372], [-116, -358], [-113, -336], [-114, -311], [-152, -311]], T = path(P, 6, true), ht = 42, n = T[T.length - 1][4], c = T.reduce((q, p) => Math.hypot(p[0] + 116, p[1] + 358) < Math.hypot(q[0] + 116, q[1] + 358) ? p : q)[4];
    const low = s => { const d = Math.abs(s - c); return mix(0, 25.2, sm(4.5, 10, d)); };
    band('grid', T, low, ht - 1.4, { z, off: .5, d: .5, tw: 6.4, th: 4.2, u0: c }); band('glass', T, 0, 26, { z, tw: 6, th: 4 }); band('white', T, ht - 1.4, ht, { z, off: .9, d: 1.4, c: '#f1f2f0' }); flat('white', P, z + ht - .5, '#8d8f91');
    box('solar', -120, -334, z + ht + .6, 8, 40, .3, '#ffffff', .06); box('white', -140, -335, z + ht - .5, 12, 20, 4.2, '#cfd0cd'); void n;
    // 사진에서 확인한 벽 글자(로고 모양은 옮기지 않고 글자만)
    { const p = S.find(q => q[4] >= k + 17), q = S.find(r => r[4] >= k + 27), g = put('sign'), v = (r, h, u, w) => g.v(r[0] + r[2] * .12, r[1] + r[3] * .12, z + h, 1, 1, 1, u, w, r[2], r[3], 0); g.q(v(p, 20.6, 0, 0), v(q, 20.6, 1, 0), v(q, 25, 1, 1), v(p, 25, 0, 1)); }
  }
  /* DGB혁신센터 */
  {
    const z = 29.5, A = [[-726, -4], [-662, -4], [-662, 19], [-726, 19]], w = path(A, 0, true);
    band('scale', w, 12, 55, { z, tw: 64, th: 43 }); band('white', w, 54.6, 55.2, { z, off: .1, d: .6, c: '#f5f6f6' }); flat('white', A, z + 52.5, '#77797a'); box('white', -694, 8, z + 52.5, 40, 12, 2, '#9a9c9d');
    band('dark', w, 11.4, 12.2, { z, off: -.4 });
    const B = [[-735, -21], [-684, -21], [-684, 19], [-735, 19]]; band('slit', path(B, 0, true), 0, 11.6, { z, tw: 5.1, th: 11.6 }); flat('white', B, z + 11.5, '#b9b8b1');
    const C = [[-684, -25], [-643, -25], [-643, 22], [-662, 22], [-662, -4], [-684, -4]]; band('glass', path(C, 0, true), 0, 21, { z, tw: 6, th: 3.6, c: '#dff6ff' }); flat('white', C, z + 21, '#a89670'); band('white', path(C, 0, true), 20.8, 21.3, { z, off: .15, d: .3, c: '#55666c' });
    const F = [[-643, -26.5], [-617, -26.5], [-617, 40], [-643, 40]], f = path(F, 0, true); band('glass', path(F.map(([x, y]) => [x, y < 0 ? y + 1.5 : y]), 0, true), 0, 12, { z, tw: 6, th: 3.6, c: '#dff6ff' }); band('glass', f, 11.4, 27.5, { z, tw: 6, th: 3.6, c: '#cfeeff' }); flat('white', F, z + 11.4, '#4a5a60'); flat('white', F, z + 27.2, '#24504a'); band('white', f, 27.2, 27.8, { z, off: .15, d: .3, c: '#55666c' });
    box('white', -630, 14, z + 27.2, 10, 12, 3.4, '#d8dad9'); for (let i = 0; i < 7; i++) box('dark', -681 + i * 5.4, -22.5, z + 21, 1.4, 1.4, 1.3 + rand(i) * .8, '#5c7a48');
  }
  const line = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const M = {
    metal: { metalness: .72, roughness: .36, map: tex(256, 128, (g, w, h) => { line(g, '#d9dcde', 0, 0, w, h); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) line(g, `rgba(${rand(i * 9 + j) > .5 ? '255,255,255' : '120,128,134'},${.05 + rand(i * 5 + j * 3) * .1})`, i * 64 + (j % 2) * 32 - 32, j * 32, 64, 32); for (let j = 0; j < 4; j++) { line(g, 'rgba(90,98,104,.55)', 0, j * 32, w, 1); for (let i = 0; i < 4; i++) line(g, 'rgba(90,98,104,.45)', i * 64 + (j % 2) * 32, j * 32, 1, 32); } }) },
    glass: { metalness: .4, roughness: .12, envMapIntensity: 1.3, map: tex(256, 256, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#a9ccd3'); l.addColorStop(.75, '#7fb0bb'); l.addColorStop(.78, '#648f99'); l.addColorStop(1, '#6f9ba5'); line(g, l, 0, 0, w, h); for (let i = 0; i < 4; i++) { line(g, `rgba(255,255,255,${rand(i * 3) * .13})`, i * 64, 0, 64, h); line(g, '#2f4247', i * 64, 0, 4, h); } line(g, '#2f4247', 0, 0, w, 4); line(g, '#2f4247', 0, 194, w, 3); }) },
    grid: { metalness: .1, roughness: .45, map: tex(256, 168, (g, w, h) => { line(g, '#f1f2ef', 0, 0, w, h); for (let i = 0; i < 3; i++) { const x = i * 85.3 + 17; line(g, '#aeb2b2', x - 3, 27, 57, 112); line(g, '#35576a', x, 31, 52, 104); const l = g.createLinearGradient(0, 31, 0, 135); l.addColorStop(0, '#8db6cb'); l.addColorStop(1, '#3d6076'); line(g, l, x + 3, 34, 46, 98); line(g, '#dfe3e2', x + 24, 34, 3, 98); } }) },
    scale: { metalness: .05, roughness: .5, map: tex(1536, 1032, (g, w, h) => {                            // 접힌 삼각 비늘: 그늘은 오른쪽 아래로 갈수록 옅어진다
      line(g, '#f3f5f5', 0, 0, w, h); const nx = 56, ny = 27, a = w / nx, b = h / ny, T = (x, y, u, c) => { g.fillStyle = c; g.beginPath(); u ? (g.moveTo(x, y + b), g.lineTo(x + a, y + b), g.lineTo(x + a / 2, y)) : (g.moveTo(x, y), g.lineTo(x + a, y), g.lineTo(x + a / 2, y + b)); g.fill(); };
      for (let j = 0; j < ny; j++) for (let i = -1; i < nx; i++) { const x = (i + (j % 2) / 2) * a, y = j * b, k = Math.min(1, Math.max(.06, 1.35 - (i / nx + j / ny))), r = rand(i * 31 + j * 7), t = g.createLinearGradient(x, y, x + a, y + b); t.addColorStop(0, `rgba(92,112,120,${.95 * k})`); t.addColorStop(.6, `rgba(150,166,172,${.45 * k})`); t.addColorStop(1, 'rgba(255,255,255,0)'); T(x, y, 0, t); line(g, `rgba(120,134,140,${.35 * k})`, x, y, a, 1.5); if (r > .972) T(x, y, 1, k > .5 ? '#4b5b6e' : '#8fa6bf'); else if (r < .012) T(x, y, 0, '#a9c0d6'); } }) },
    slit: { metalness: .3, roughness: .55, map: tex(128, 256, (g, w, h) => { line(g, '#3a3c42', 0, 0, w, h); for (let i = 0; i < 8; i++) line(g, 'rgba(0,0,0,.35)', i * 16, 0, 2, h); line(g, '#dfe4e6', 60, 38, 8, 40); line(g, '#dfe4e6', 60, 158, 8, 40); line(g, 'rgba(0,0,0,.4)', 0, 126, w, 3); }) },
    solar: { metalness: .4, roughness: .3, map: tex(64, 64, (g, w, h) => { line(g, '#1f2b44', 0, 0, w, h); for (let i = 0; i < 4; i++) { line(g, '#7f8a99', i * 16, 0, 1, h); line(g, '#7f8a99', 0, i * 16, w, 1); } }) },
    white: { roughness: .7 }, dark: { color: '#262a2d', roughness: .35, metalness: .3 }, red: { color: '#8e3a2c', roughness: .7 },
    sign: { transparent: true, roughness: .4, polygonOffset: true, polygonOffsetFactor: -2, map: tex(256, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#c8202c'; g.font = '900 104px "Gothic A1",sans-serif'; g.textAlign = 'center'; g.fillText('DTC', w / 2, 102); }) }
  };
  for (const n in G) G[n].mesh(std({ side: D, ...M[n] }), { cast: n !== 'sign' });
}
