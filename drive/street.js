// 팔공로~롯데아울렛 구간: 대구3D지도와 항공사진을 눈으로 보고 배치한 주차장, 갓길 주차, 아울렛 광장과 탑. 위치와 크기는 눈대중(추정)이다.
import * as THREE from 'three';
export const inTown = (x, y) => window.REGION === 'bongmu' && x > -760 && x < 160 && y > -480 && y < 620;                       // 이시아폴리스: 전선이 땅에 묻힌 새 동네
export const parkEdge = e => e.c === 6 && e.w >= 10.5 && inTown(e.p[0], e.p[1]) ? 2.2 : 0;         // 양쪽 갓길 주차 폭
export const laneMid = e => (e.w / 2 - parkEdge(e)) / 2;
export function street({ Geo, tex, std, col, rand, R, at, terr, aiGeo, aiMat, paint, addWall, scene, MOBILE }) {
  const D = THREE.DoubleSide, G = {}, put = (m, c = '#ffffff') => { const g = G[m] ||= new Geo(); g.w = col(c); return g; };
  const quad = (m, P, c, up = .07) => { const g = put(m, c); g.q(...P.map(([x, y]) => g.v(x, y, terr(x, y) + up, ...g.w, x / 6, y / 6))); };
  const drape = (m, x0, y0, x1, y1, c, up = .07) => { const nx = Math.ceil((x1 - x0) / 6), ny = Math.ceil((y1 - y0) / 6), X = i => x0 + (x1 - x0) * i / nx, Y = j => y0 + (y1 - y0) * j / ny; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) quad(m, [[X(i), Y(j)], [X(i + 1), Y(j)], [X(i + 1), Y(j + 1)], [X(i), Y(j + 1)]], c, up); };
  const box = (m, x, y, z, w, d, h, c, a = 0, tw = 4, th = 4, roof = m) => { const g = put(m, c), C = Math.cos(a), S = Math.sin(a), P = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([p, q]) => [x + (p * C - q * S) / 2, y + (p * S + q * C) / 2]); for (let i = 0; i < 4; i++) { const A = P[i], B = P[(i + 1) % 4], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, nx = (B[1] - A[1]) / l, ny = (A[0] - B[0]) / l, u = Math.max(1, Math.round(l / tw)) * (l > tw * .5 ? 1 : l / tw), v = h / th; g.q(g.v(...A, z, ...g.w, 0, 0, nx, ny, 0), g.v(...B, z, ...g.w, u, 0, nx, ny, 0), g.v(...B, z + h, ...g.w, u, v, nx, ny, 0), g.v(...A, z + h, ...g.w, 0, v, nx, ny, 0)); } const r = put(roof, roof === m ? c : '#b7b2a8'); r.q(...P.map(q => r.v(...q, z + h, ...r.w, q[0] / 6, q[1] / 6))); };
  const ring = (m, x, y, z, r0, r1, h, c, n = 20, u = 1) => { const g = put(m, c); let p = null; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, X = Math.cos(a), Y = Math.sin(a), q = [g.v(x + X * r0, y + Y * r0, z, ...g.w, i / n * u, 0, X, Y, 0), g.v(x + X * r1, y + Y * r1, z + h, ...g.w, i / n * u, 1, X, Y, 0)]; if (p) g.q(p[0], q[0], q[1], p[1]); p = q; } };
  const cone = (m, x, y, z, r, h, C, n = 16) => { for (let i = 0; i < n; i++) { const g = put(m, C[i % C.length]), a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, k = [g.v(x + Math.cos(a) * r, y + Math.sin(a) * r, z, ...g.w, 0, 0, Math.cos(a) * .5, Math.sin(a) * .5, .8), g.v(x + Math.cos(b) * r, y + Math.sin(b) * r, z, ...g.w, 1, 0, Math.cos(b) * .5, Math.sin(b) * .5, .8), g.v(x, y, z + h, ...g.w, .5, 1, 0, 0, 1)]; g.i.push(...k); } };
  const wallBox = (x, y, w, d, z, h) => { const P = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([p, q]) => [x + p / 2, y + q / 2]); P.forEach((A, i) => addWall([...A, ...P[(i + 1) % 4], z, z + h])); };

  /* 롯데아울렛: 광장, 큰 홀, 모서리 탑 */
  drape('stone', -588, -157, -250, -55, '#d5cfc4', .05);
  const T = (x, y, w, d, h, c = '#f3e6cf', m = 'stucco') => { const z = terr(x, y) - .5; box(m, x, y, z, w, d, h, c, 0, 5, 5.5, 'plain'); box('plain', x, y, z + h, w + .7, d + .7, .7, '#efe6d4'); wallBox(x, y, w, d, z, h); return z + h + .7; };
  for (const y of [-92, -131]) { const z = T(-267, y, 17, 17, 16.5); ring('plain', -267, y, z, 6, 6, 2.6, '#d9d5cb'); ring('plain', -267, y, z, 5.2, 5.2, 2.6, '#a9a59b'); ring('plain', -267, y, z + 2.6, 5.2, 6, .02, '#ece8de'); }
  T(-307, -63.5, 10, 10, 17); T(-302, -142, 9.5, 9.5, 17); T(-380, -62.5, 11, 11, 17.5, '#f2dcd2'); T(-564, -79, 17, 14, 17.5, '#f5ecd9'); T(-564, -127, 17, 17, 17.5, '#f5ecd9'); T(-522, -70, 6.5, 9, 21, '#d8d6d2');
  { const z = T(-363, -121, 3.6, 3.6, 17, '#f7edd6'); cone('plain', -363, -121, z, 2.4, 3.4, ['#c8b79a', '#b9a688'], 8); }
  { const z = terr(-478, -72) - .5; box('panelW', -478, -72, z, 106, 33, 18.5, '#eceff0', 0, 8, 9, 'panelW'); for (let i = 0; i < 6; i++) ring('panelW', -510 + i * 7, -91, z, 2.6, 2.6, 15, '#cfd4d7', 14, 3); wallBox(-478, -72, 106, 33, z, 18.5); }          // 흰 금속 지붕의 큰 홀
  { const z = terr(-384, -147) - .5; ring('plain', -384, -147, z, 5.6, 5.6, 14.5, '#f3f1ec'); ring('plain', -384, -147, z + 13.6, 5.7, 6.3, 1.6, '#ef9a2e'); cone('plain', -384, -147, z + 15.2, 6.3, .8, ['#ef9a2e', '#f2a63e', '#4a3420'], 24); wallBox(-384, -147, 9, 9, z, 15); box('plain', -406, -142, z + 7, 36, 4, 3.2, '#e9e6df'); }  // 주황색 둥근 탑과 구름다리
  cone('plain', -407, -117, terr(-407, -117) + 3.2, 5.6, 2.6, ['#d8362e', '#f7f4ee']); ring('plain', -407, -117, terr(-407, -117), .4, .4, 5, '#e9d9a8', 8); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; ring('plain', -407 + Math.cos(a) * 5, -117 + Math.sin(a) * 5, terr(-407, -117), .1, .1, 3.3, '#e9d9a8', 6); }                       // 회전목마
  cone('plain', -421, -118, terr(-421, -118) + 3, 5, 1.6, ['#8fae5f', '#f4f3ea']); cone('plain', -429, -108, terr(-429, -108) + 3, 3, 1.2, ['#f2f0ea']); cone('plain', -420, -107, terr(-420, -107) + 3, 3, 1.2, ['#f2f0ea']);
  for (let i = 0; i < 11; i++) { const x = -385 + i * 9.6, g = put('plain', i % 3 ? '#5f86b4' : '#e4e8ea'), z = terr(x, -80) + 11.6; if (Math.abs(x + 307) < 7) continue; for (const [a, b, c] of [[[x, -79], [x + 9, -79], [x + 4.5, -86]]]) { const k = [a, b, c].map(([p, q], j) => g.v(p, q, z + (j === 2 ? .3 : 1.6), ...g.w)); g.i.push(...k); } }           // 옥상 통로의 파란 삼각 천막
  for (const x of [-406, -334.5, -321, -302.5]) for (const y of [-38.4]) { const z = terr(x, y) - .2, w = x === -302.5 ? 13 : 12; if (x < -400) continue; box('plain', x, y, z + 3.1, w, .4, 1.5, '#a5332c'); }                                                             // 파란 지붕 상가의 붉은 간판띠(글자 없음)
  for (const x of [-335.5, -321, -302.5]) box('plain', x, 6.4, terr(x, 6) + 2.9, 12, .4, 1.5, '#a5332c');

  for (const [x, y, w, d, c] of [[-350, -68.5, 44, 4, '#8b3f46'], [-398, -78, 12, 14, '#8b4347'], [-395, -93, 10, 12, '#7c4a43'], [-306, -112, 34, 6, '#6f7f4a']]) box('plain', x, y, terr(x, y) + 10.6, w, d, 1.5, c);          // 옥상 화단
  /* 주차장: [왼쪽, 아래, 오른쪽, 위, 줄 y 목록, 찬 정도] */
  const cars = [], stall = (x0, x1, y, dir, fill) => { for (let x = x0, i = 0; x + 2.5 <= x1 + .01; x += 2.5, i++) { quad('line', [[x - .06, y], [x + .06, y], [x + .06, y + dir * 5], [x - .06, y + dir * 5]], '#e6e6e0', .12); const r = rand(x * 3.1 + y * 7.7); if (r < fill) cars.push([x + 1.25 + (rand(x + y) - .5) * .25, y + dir * 2.55, dir * Math.PI / 2 * (rand(x * 5 + y) < .7 ? 1 : -1)]); } };
  const LOT = [[-295, -205, -253, -174, [[-204, 1], [-191, -1], [-190.8, 1], [-175, -1]], .45], [-584, -42, -543, -6, [[-41, 1], [-27, -1], [-26.8, 1], [-13, -1]], .5], [-148, -466, -94, -433, [[-465, 1], [-452, -1], [-451.8, 1], [-434, -1]], .4]];
  for (const [x0, y0, x1, y1, rows, f] of LOT) { drape('asph', x0, y0, x1, y1, '#bfc0c2'); for (const [y, d] of rows) stall(x0 + 1.5, x1 - 1.5, y, d, f); }
  for (const x of [-34, -21]) { if (x === -34) drape('asph', -38, -368, -15, -266, '#bfc0c2'); for (let y = -366; y < -268; y += 2.5) { quad('line', [[x - 2.5, y - .06], [x + 2.5, y - .06], [x + 2.5, y + .06], [x - 2.5, y + .06]], '#e6e6e0', .12); if (rand(x + y * 3.3) < .5) cars.push([x, y + 1.25, rand(y) < .5 ? 0 : Math.PI]); } }
  /* 갓길 주차 */
  const pk = []; for (const e of R) { const w = parkEdge(e); if (!w || e.L < 18) continue; for (const d of [1, -1]) for (let s = 11; s < e.L - 11; s += 6.1) { if (rand(s * 1.7 + e.p[0] * .3 + d) > .62) continue; const p = at(e, s, d, e.w / 2 - 1.08); pk.push([p.x, p.y, p.a, p.z + .06]); } }
  /* 팔공로 사거리 남쪽 두 상가: 짙은 회색 벽, 유리 1층, 옥상 주차장. 대구3D지도를 보고 만들었고 높이와 창 배치는 추정 */
  const shop = (P, z, h, floor, rim, rows, solids, banner) => {
    const n = P.length, lo = z - .6, hi = z + h;
    P.forEach((A, i) => {
      const B = P[(i + 1) % n], l = Math.hypot(B[0] - A[0], B[1] - A[1]), nx = (B[1] - A[1]) / l, ny = (A[0] - B[0]) / l, u = Math.max(1, Math.round(l / 12)), side = (m, c, o, z0, z1, k = 1) => { const g = put(m, c), v = (q, zz, uu, vv) => g.v(q[0] + nx * o, q[1] + ny * o, zz, ...g.w, uu, vv, nx, ny, 0); g.q(v(A, z0, 0, 0), v(B, z0, u, 0), v(B, z1, u, k), v(A, z1, 0, k)); };
      side('mall', '#ffffff', 0, lo, hi); side('plain', rim, .12, hi - .1, hi + 1.05); side('plain', rim, -.25, hi - .1, hi + 1.05); const g = put('plain', rim), t = (q, o) => g.v(q[0] + nx * o, q[1] + ny * o, hi + 1.05, ...g.w); g.q(t(A, .12), t(B, .12), t(B, -.25), t(A, -.25));
      if (i === banner) { side('plain', '#a8322b', .1, z + 5, z + h - .7); side('plain', '#e9e4da', .16, z + 4.6, z + 5); }
    });
    const g = put('deck', floor), T = THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(...p)), []), I = P.map(([x, y]) => g.v(x, y, hi + .02, ...g.w, x / 6, y / 6)); for (const t of T) g.i.push(...t.map(k => I[k]));
    for (const [x0, x1, y, d] of rows) for (let x = x0; x <= x1 + .01; x += 2.5) { const k = put('line', '#e9ebe6'); k.q(...[[x - .06, y], [x + .06, y], [x + .06, y + d * 5], [x - .06, y + d * 5]].map(q => k.v(...q, hi + .06, ...k.w))); if (x + 2.5 <= x1 && rand(x * 2.3 + y) < .5) cars.push([x + 1.25, y + d * 2.5, d * Math.PI / 2, hi + .04]); }
    for (const [x, y, w, d, t, c] of solids) box('plain', x, y, hi, w, d, t, c);
  };
  shop([[-167.2, -125.7], [-168.4, -197.8], [-103.9, -198.8], [-102.9, -138.3], [-115.6, -126.6]], 29.1, 9, '#46776a', '#d9d0bd', [[-160, -120, -127.5, -1], [-140, -106, -197, 1], [-140, -112, -183, -1]], [[-122, -155, 13, 34, .9, '#8a7a62'], [-128, -155, .8, 34, 2, '#b9b7ae'], [-152, -163, 10, 20, 3.6, '#8f918f'], [-152, -163, 6, 5, 5, '#c9c9c4'], [-108, -150, 4, 6, 3, '#b9a78c'], [-108, -160, 4, 4, 2.4, '#c9c9c4']], 3);
  shop([[15.5, -140], [-40.9, -138.5], [-42.4, -199.5], [-33.9, -206.9], [16.8, -206.8]], 27.9, 10, '#a9a69e', '#cfc9bc', [[-37, -9, -140.6, -1], [-37, -12, -155, -1], [-32, 12, -205.5, 1], [-32, 12, -190, -1]], [[0, -166, 13, 15, 5.5, '#c9cdc6'], [0, -166, 13.1, 13, .5, '#5c6a70'], [5, -176, 5, 5, 7, '#bdb8ac'], [12.5, -161, 5, 24, 3.4, '#4f8f7c']], -1);
  const all = [...pk, ...cars.map(c => c.length > 3 ? c : [...c, terr(c[0], c[1]) + .08])].filter((_, i) => !MOBILE || i % 3), m4 = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const cell = new Map(); for (const c of all) { const k = Math.floor(c[0] / 130) + ',' + Math.floor(c[1] / 130); cell.has(k) ? cell.get(k).push(c) : cell.set(k, [c]); }
  for (const l of cell.values()) aiGeo.forEach((g, k) => { const L = l.filter((c, i) => (k > 2) === (i % 4 === 0)); if (!L.length) return; const m = new THREE.InstancedMesh(g, aiMat[k % 3], L.length); L.forEach((c, i) => { m.setMatrixAt(i, m4.compose(new THREE.Vector3(c[0], c[3], -c[1]), q.setFromAxisAngle(up, c[2]), one)); if (k % 3 === 0) m.setColorAt(i, paint[Math.floor(rand(c[0] * 7 + c[1]) * paint.length)]); }); m.castShadow = !MOBILE; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); });
  for (const c of all) { const C = Math.cos(c[2]), S = Math.sin(c[2]), P = [[-2.2, -.85], [2.2, -.85], [2.2, .85], [-2.2, .85]].map(([a, b]) => [c[0] + a * C - b * S, c[1] + a * S + b * C]); P.forEach((A, i) => addWall([...A, ...P[(i + 1) % 4], c[3] - .5, c[3] + 1.4])); }

  const line = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const M = {
    stone: { roughness: .9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, map: tex(256, 256, (g, w, h) => { line(g, '#d8d4cb', 0, 0, w, h); for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { const v = 205 + rand(i * 13 + j) * 26 | 0; line(g, `rgb(${v},${v - 4},${v - 12})`, i * 21.33 + 1, j * 21.33 + 1, 19.6, 19.6); } }) },
    asph: { roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, map: tex(256, 256, (g, w, h) => { line(g, '#6c6d70', 0, 0, w, h); for (let i = 0; i < 5000; i++) { const v = 80 + rand(i) * 60 | 0; line(g, `rgb(${v},${v},${v + 3})`, rand(i * 3.3) * w, rand(i * 7.1) * h, 1.5, 1.5); } }) },
    line: { roughness: .8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }, plain: { roughness: .75 },
    deck: { roughness: .9 },
    mall: { roughness: .5, metalness: .15, map: tex(512, 384, (g, w, h) => {                            // 가로 12m, 세로는 벽 전체
      line(g, '#4a4d50', 0, 0, w, h); for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) { const v = 84 + rand(i * 5 + j * 3) * 16 | 0; line(g, `rgb(${v},${v + 2},${v + 5})`, i * 64 + 1, j * 40 + 1, 62, 38); }
      line(g, '#22282d', 32, 62, 448, 62); for (let i = 0; i < 8; i++) { line(g, `rgba(150,180,195,${.12 + rand(i) * .2})`, 34 + i * 56, 64, 52, 26); line(g, '#6a6f73', 31 + i * 56, 62, 3, 62); }
      line(g, '#2b2e31', 0, 200, w, 40); line(g, '#1b2024', 0, 240, w, 144); for (let i = 0; i < 6; i++) { const x = i * 85.3; line(g, i % 3 === 1 ? '#c9b78f' : i % 2 ? '#6d7d84' : '#93897a', x + 5, 246, 76, 100); line(g, 'rgba(20,26,30,.45)', x + 5, 300, 76, 46); line(g, 'rgba(225,240,245,.18)', x + 10, 248, 18, 98); line(g, '#83888b', x, 240, 5, 144); } line(g, '#77766f', 0, 366, w, 18); }) },
    panelW: { roughness: .5, metalness: .25, map: tex(128, 128, (g, w, h) => { line(g, '#f1f3f4', 0, 0, w, h); for (let i = 0; i < 8; i++) line(g, 'rgba(110,120,126,.4)', i * 16, 0, 1.5, h); line(g, 'rgba(110,120,126,.35)', 0, 0, w, 1.5); }) },
    stucco: { roughness: .85, map: tex(256, 256, (g, w, h) => {                                        // 크림색 벽, 아치창, 처마띠
      line(g, '#fbf7ee', 0, 0, w, h); for (let i = 0; i < 900; i++) line(g, `rgba(150,130,100,${rand(i) * .07})`, rand(i * 2.1) * w, rand(i * 5.7) * h, 6, 3); line(g, '#d9ccb4', 0, 0, w, 10); line(g, 'rgba(90,70,50,.25)', 0, 10, w, 4);
      g.fillStyle = '#cdbfa6'; g.beginPath(); g.arc(128, 108, 50, Math.PI, 0); g.rect(78, 108, 100, 96); g.fill(); g.fillStyle = '#39454c'; g.beginPath(); g.arc(128, 110, 40, Math.PI, 0); g.rect(88, 110, 80, 88); g.fill(); line(g, '#dfd8c8', 125, 70, 6, 128); line(g, '#dfd8c8', 88, 140, 80, 5); line(g, 'rgba(160,195,210,.35)', 92, 112, 30, 26); line(g, '#cdbfa6', 70, 200, 116, 9); }) }
  };
  for (const n in G) G[n].mesh(std({ side: D, ...M[n] }), { cast: n !== 'stone' && n !== 'asph' && n !== 'line' && n !== 'deck' });
}
