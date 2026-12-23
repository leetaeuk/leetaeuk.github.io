// 흐린 항공사진 바닥 위에 도로와 차선을 그려 덮는다. 지도 조각이 필요할 때마다 그 조각만 캔버스에 그린다
window.RoadLayer = function (C, viewer) {
  'use strict';
  var SIZE = 512, R = 6378137, cells = new Map(), scheme = new C.WebMercatorTilingScheme(), WORLD = Math.PI * R;
  var K = 200;                                              // 도로를 찾는 칸의 크기(메르카토르 미터)
  var mx = function (lon) { return lon * Math.PI / 180 * R; }, my = function (lat) { return Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * R; };
  var noise = document.createElement('canvas'); noise.width = noise.height = 128;
  (function () { var g = noise.getContext('2d'), d = g.createImageData(128, 128); for (var i = 0; i < 16384; i++) { var v = Math.random() < .5 ? 0 : 255; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = Math.random() * 13; } g.putImageData(d, 0, 0); })();
  function put(o, b) { for (var x = Math.floor(b[0] / K); x <= Math.floor(b[2] / K); x++) for (var y = Math.floor(b[1] / K); y <= Math.floor(b[3] / K); y++) { var k = x + ',' + y, a = cells.get(k); a ? a.push(o) : cells.set(k, [o]); } }
  // 중심선을 옆으로 d만큼 민 선. 교차로 쪽 끝은 잘라 차선이 교차로 안으로 들어가지 않게 한다
  function offset(p, d, ta, tb) {
    var n = p.length / 2, s = [0], o = [], i; for (i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]);
    var a = ta, b = s[n - 1] - tb; if (b - a < 2) return null;
    function at(t) { var i = 1; while (i < n - 1 && s[i] < t) i++; var L = s[i] - s[i - 1] || 1, f = (t - s[i - 1]) / L, x0 = p[i * 2 - 2], y0 = p[i * 2 - 1], dx = p[i * 2] - x0, dy = p[i * 2 + 1] - y0; o.push(x0 + dx * f + dy / L * d, y0 + dy * f - dx / L * d); }
    at(a); for (i = 1; i < n - 1; i++) if (s[i] > a + .5 && s[i] < b - .5) at(s[i]); at(b); return o;
  }
  this.roads = [];
  // 자료를 더하고, 그 지역 넓이만큼만 덮는 지도 층을 돌려준다
  this.add = function (data) {
    var lo = [180, 90, -180, -90];
    for (var r of data.roads) {
      var q = r[6], p = [], b = [1e12, 1e12, -1e12, -1e12], i, m = 1 / Math.cos(q[1] * Math.PI / 180);      // m: 실제 1미터의 메르카토르 길이
      for (i = 0; i < q.length; i += 2) { lo = [Math.min(lo[0], q[i]), Math.min(lo[1], q[i + 1]), Math.max(lo[2], q[i]), Math.max(lo[3], q[i + 1])]; var x = mx(q[i]), y = my(q[i + 1]); p.push(x, y); b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; }
      var w = r[2], c = r[0], pad = w * m, o = { p: p, w: w * m, m: m, one: r[1], c: c, lines: [], big: c < 5 }; this.roads.push(o);
      if (c <= 6 && w >= 6) {
        var ta = (r[4] ? 11 : 0) * m, tb = (r[5] ? 11 : 0) * m, h = w / 2, L = function (d, col, dash) { var l = offset(p, d * m, ta, tb); if (l) o.lines.push([l, col, dash]); };
        var n = Math.max(1, Math.round((r[1] ? w : h) / 3.25)), lw, k;
        if (r[1]) { lw = (w - .8) / n; L(-h + .3, '#e8b730'); L(h - .3, '#f2f2ee'); for (k = 1; k < n; k++) L(-h + .4 + lw * k, '#f2f2ee', 1); }
        else { L(-.14, '#e8b730'); L(.14, '#e8b730'); lw = (h - .5) / n; for (k = 1; k < n; k++) { L(.1 + lw * k, '#f2f2ee', 1); L(-.1 - lw * k, '#f2f2ee', 1); } if (c < 5) { L(h - .3, '#f2f2ee'); L(-h + .3, '#f2f2ee'); } }
      }
      put(o, [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad]);
    }
    for (var z of data.cross) { var zx = mx(z[0]), zy = my(z[1]), zm = 1 / Math.cos(z[1] * Math.PI / 180), e = (z[3] / 2 + 4) * zm; put({ z: [zx, zy, z[2], z[3]], m: zm }, [zx - e, zy - e, zx + e, zy + e]); }
    return provider(C.Rectangle.fromDegrees(lo[0], lo[1], lo[2], lo[3]));
  };
  function path(g, p) { g.beginPath(); g.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }
  function tile(x, y, level) {
    var span = 2 * WORLD / (1 << level), x0 = -WORLD + x * span, y1 = WORLD - y * span, s = SIZE / span, set = new Set(), c = document.createElement('canvas'); c.width = c.height = SIZE;
    for (var i = Math.floor(x0 / K); i <= Math.floor((x0 + span) / K); i++) for (var j = Math.floor((y1 - span) / K); j <= Math.floor(y1 / K); j++) for (var o of cells.get(i + ',' + j) || []) set.add(o);
    if (!set.size) return c;
    var g = c.getContext('2d'), all = Array.from(set), rd = all.filter(function (o) { return o.p; }).sort(function (a, b) { return b.c - a.c; });
    g.setTransform(s, 0, 0, -s, -x0 * s, y1 * s); g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = '#a9a7a1'; for (o of rd) if (o.big) { g.lineWidth = o.w + .5 * o.m; path(g, o.p); }          // 경계석
    g.strokeStyle = '#4b4d50'; for (o of rd) { g.lineWidth = o.w; path(g, o.p); }
    if (level > 16) {
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = g.createPattern(noise, 'repeat'); g.fillRect(0, 0, SIZE, SIZE); g.restore();
      g.lineCap = 'butt'; for (o of rd) for (var l of o.lines) { g.strokeStyle = l[1]; g.lineWidth = .15 * o.m; g.setLineDash(l[2] ? [3 * o.m, 5 * o.m] : []); path(g, l[0]); } g.setLineDash([]);
      for (o of all) if (o.z) { g.save(); g.translate(o.z[0], o.z[1]); g.rotate(o.z[2]); g.scale(o.m, o.m); g.fillStyle = '#4b4d50'; g.fillRect(-2.4, -o.z[3] / 2, 4.8, o.z[3]); g.fillStyle = '#efefe9'; for (var t = -o.z[3] / 2 + .4; t < o.z[3] / 2 - .4; t += 1) g.fillRect(-2, t, 4, .5); g.restore(); }
    }
    return c;
  }
  this.tile = tile;
  function provider(rect) { return {
    tileWidth: SIZE, tileHeight: SIZE, minimumLevel: 13, maximumLevel: 21, tilingScheme: scheme, rectangle: rect, hasAlphaChannel: true, ready: true, readyPromise: Promise.resolve(true),
    errorEvent: new C.Event(), credit: undefined, proxy: undefined, tileDiscardPolicy: undefined, defaultAlpha: undefined,
    getTileCredits: function () { return []; }, pickFeatures: function () { return undefined; }, requestImage: function (x, y, level) { return Promise.resolve(tile(x, y, level)); }
  }; }
  // 지금 달리는 도로: 가까운 칸만 뒤져 차 방향과 가장 잘 맞는 도로의 방향, 중심에서 벗어난 거리(오른쪽이 +), 폭을 준다
  this.near = function (lon, lat, a) {
    var x = mx(lon), y = my(lat), best = 1e9, r = null;
    for (var o of cells.get(Math.floor(x / K) + ',' + Math.floor(y / K)) || []) if (o.p && o.c <= 7) for (var i = 0; i < o.p.length - 2; i += 2) {
      var ax = o.p[i], ay = o.p[i + 1], dx = o.p[i + 2] - ax, dy = o.p[i + 3] - ay, L = Math.hypot(dx, dy); if (L < .01) continue;
      var t = Math.max(0, Math.min(L, ((x - ax) * dx + (y - ay) * dy) / L)), d = Math.hypot(ax + dx / L * t - x, ay + dy / L * t - y); if (d > o.w / 2 + 3 * o.m) continue;
      var h = Math.atan2(dx, dy), c = Math.cos(h - a), sg = c < 0 ? -1 : 1, v = d - o.w / 2 + (1 - Math.abs(c)) * 40; if (v < best) { best = v; r = { h: sg > 0 ? h : h + Math.PI, off: ((x - ax) * dy - (y - ay) * dx) / L * sg / o.m, w: o.w / o.m, one: o.one, c: Math.abs(c) }; }
    } return r;
  };
  // 가장 가까운 큰길의 오른쪽 차로 위치와 방향
  this.snap = function (lon, lat, a) {
    var x = mx(lon), y = my(lat), best = 1e9, r = null; for (var o of this.roads) if (o.c <= 4) for (var i = 0; i < o.p.length - 2; i += 2) {
      var ax = o.p[i], ay = o.p[i + 1], dx = o.p[i + 2] - ax, dy = o.p[i + 3] - ay, L = Math.hypot(dx, dy) || 1, t = Math.max(0, Math.min(L, ((x - ax) * dx + (y - ay) * dy) / L)), qx = ax + dx / L * t, qy = ay + dy / L * t, h = Math.atan2(dx, dy), turn = Math.cos(h - a), d = Math.hypot(qx - x, qy - y) + (Math.abs(turn) < .7 || (o.one && turn < 0) ? 60 : 0);
      if (d < best) { best = d; var sg = turn < 0 && !o.one ? -1 : 1, side = o.one ? 0 : o.w / 4; r = [(qx + sg * dy / L * side) / R * 180 / Math.PI, (2 * Math.atan(Math.exp((qy - sg * dx / L * side) / R)) - Math.PI / 2) * 180 / Math.PI, sg > 0 ? h : h + Math.PI]; }
    } return best < 300 ? r : null;
  };
};
