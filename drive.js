// 브이월드 3D 지도(실시간 표시) 위에서 자동차를 운전한다. 지도 자료는 저장하거나 복사하지 않는다.
(function () {
  'use strict';
  var $ = function (i) { return document.getElementById(i); };
  var PLACES = [['강남역', 127.02709, 37.49907, 340, 'gangnam'], ['해운대', 129.15880, 35.16290, 90, 'haeundae'], ['봉무동', 128.63926, 35.92189, 0, 'bongmu']];   // 이름, 경도, 위도, 방향(북쪽 0도)
  var msg = function (t) { $('msg').textContent = t; $('panel').hidden = false; };

  $('form').onsubmit = function (e) {
    e.preventDefault(); var k = $('key').value.trim();
    if (!/^[0-9A-Za-z-]{20,60}$/.test(k)) return msg('인증키 형식이 아닙니다. 영문, 숫자, - 만 붙여 넣어 주세요.');
    try { localStorage.setItem('vworld-key', k); location.reload(); } catch (x) { msg('브라우저가 저장을 막고 있습니다. 개인정보 보호 모드를 꺼 주세요.'); }
  };
  $('reset').onclick = function () { try { localStorage.removeItem('vworld-key'); } catch (x) { } location.reload(); };
  if (!KEY) return;
  $('form').hidden = true; $('reset').hidden = false;
  if (!window.vw) return msg('브이월드에 연결하지 못했습니다. 인증키와 등록한 주소(' + location.origin + ')가 맞는지 확인해 주세요.');
  msg('브이월드 3D 지도를 불러오는 중입니다.');
  var slow = setTimeout(function () { msg('30초가 지나도 지도가 열리지 않습니다. 인증키에 등록한 주소가 ' + location.origin + ' 인지 확인해 주세요.'); }, 30000);

  var viewer, scene, car, C, keys = { up: 0, down: 0, left: 0, right: 0 };
  var s = { lon: 0, lat: 0, h: 0, a: 0, v: 0, st: 0, cam: 0, ready: false }, map, block = 0, frame = 0, last = 0, pos, quat, carto, hpr;

  function groundAt(lon, lat) { carto.longitude = lon; carto.latitude = lat; return scene.globe.getHeight(carto); }
  var roads, got = {};
  function place(p) {
    now = p; put(p);
    if (got[p[4]]) return;
    got[p[4]] = 1; fetch('roads/' + p[4] + '.json').then(function (q) { if (!q.ok) throw 0; return q.json(); }).then(function (d) {
      viewer.imageryLayers.addImageryProvider(roads.add(d)); if (now === p && Math.abs(s.v) < 1) put(p);
    }).catch(function () { got[p[4]] = 0; });
  }
  var now;
  function put(p) {
    var q = roads.snap(p[1], p[2], C.Math.toRadians(p[3])); if (q) p = [p[0], q[0], q[1], C.Math.toDegrees(q[2])];
    s.lon = C.Math.toRadians(p[1]); s.lat = C.Math.toRadians(p[2]); s.a = s.cam = C.Math.toRadians(p[3]); s.v = s.st = 0; s.ready = false; sinceMove = 0; s.h = groundAt(s.lon, s.lat) || 40;
  }
  // 건물 레이어를 켜고, 달리는 동안에도 건물을 계속 불러오게 한다. 화면에 잡힌 건물 묶음 수를 세어 보여 준다
  var layer, sets = [], seen = 0, shown = 0, failed = 0, sinceMove = 0;
  function findSets(c) { for (var i = 0; c && i < c.length; i++) { var q = c.get(i); if (C.Cesium3DTileset && q instanceof C.Cesium3DTileset) addSet(q); else if (q && q.get && q.length !== undefined) findSets(q); } }
  function addSet(t) {
    if (sets.indexOf(t) >= 0) return; sets.push(t);
    t.show = true; t.cullRequestsWhileMoving = false; t.foveatedTimeDelay = 0; t.dynamicScreenSpaceError = false; t.maximumScreenSpaceError = 12;
    t.tileVisible.addEventListener(function () { seen++; }); t.tileFailed.addEventListener(function () { failed++; });
  }
  function buildings() {
    try { layer = map.getLayerElement('facility_build'); if (layer && layer.show) layer.show(); if (layer && layer._tileset) addSet(layer._tileset); } catch (e) { layer = null; }
    findSets(scene.primitives);
    var wait = sets.some(function (t) { return !t.tilesLoaded; }), code = ' (건물층 ' + (layer ? 1 : 0) + ', 묶음 ' + sets.length + ', 표시 ' + shown + ', 실패 ' + failed + ')';
    if (ownBuildings() && !shown) { $('info').textContent = own.length ? '직접 만든 봉무동 건물 표시 중 (' + ownShown + '묶음)' : '봉무동 건물 불러오는 중'; return; }
    $('info').textContent = (shown ? '건물 표시 중' : !sets.length ? '건물 레이어를 찾지 못함' : wait || ++sinceMove < 5 ? '건물 불러오는 중' : failed ? '건물을 받지 못함' : '이 근처에는 건물 자료가 없음') + code;
  }
  // 브이월드에 건물이 없는 지역은 봉무 드라이브에서 만든 건물을 가까운 곳부터 세운다
  var own = [], ownGot = 0, ownShown = 0;
  function ownBuildings() {
    if (!now || now[4] !== 'bongmu') return false;
    if (!ownGot) { ownGot = 1; fetch('bld/bongmu/index.json').then(function (q) { if (!q.ok) throw 0; return q.json(); }).then(function (l) { own = l; }).catch(function () { ownGot = 0; }); }
    ownShown = 0; var cx = C.Math.toDegrees(s.lon), cy = C.Math.toDegrees(s.lat), add = own.map(function (o) { return [Math.hypot((o[1] - cx) * 90200, (o[2] - cy) * 110950) - o[3], o]; }).sort(function (a, b) { return a[0] - b[0]; }), n = 0;
    add.forEach(function (d) {
      var o = d[1]; if (!o.e && d[0] < 900 && n < 12) { n++; o.e = viewer.entities.add({ position: C.Cartesian3.fromDegrees(o[1], o[2]), model: { uri: 'bld/bongmu/' + o[0], heightReference: C.HeightReference.CLAMP_TO_GROUND } }); }
      else if (o.e && d[0] > 1300) { viewer.entities.remove(o.e); o.e = null; } if (o.e) ownShown++;
    }); return true;
  }
  function tick() {
    var now = performance.now(), dt = Math.min((now - last) / 1000, .05); last = now; frame++; shown = seen; seen = 0;
    s.v += (keys.up ? 6 * (1 - s.v / 33) : -1.2 * Math.sign(s.v)) * dt; if (keys.down) s.v = s.v > .3 ? s.v - 11 * dt : Math.max(-5, s.v - 4 * dt);
    if (!keys.up && !keys.down && Math.abs(s.v) < .05) s.v = 0;
    var want = (keys.right - keys.left) * (.5 - .4 * Math.min(1, Math.abs(s.v) / 28)); s.st += Math.max(-2 * dt, Math.min(2 * dt, want - s.st));
    s.a += s.v * Math.tan(s.st) / 2.9 * dt;
    // 방향 버튼을 누르지 않으면 도로를 따라가게 돕는다. 5m 앞의 도로 방향을 보고, 폭 밖으로 나가려 하면 안으로 당긴다
    if (!keys.left && !keys.right && s.v > 1) {
      var la = 5 + s.v * .4, rn = roads.near(C.Math.toDegrees(s.lon + Math.sin(s.a) * la / (6378137 * Math.cos(s.lat))), C.Math.toDegrees(s.lat + Math.cos(s.a) * la / 6378137), s.a);
      if (rn && rn.c > .75) { var hi = rn.w / 2 - 1.5, lo = rn.one ? -hi : 1.4, ex = rn.off > hi ? rn.off - hi : rn.off < lo ? rn.off - lo : 0, dh = Math.atan2(Math.sin(rn.h - s.a), Math.cos(rn.h - s.a)) - Math.max(-.35, Math.min(.35, ex * .09)); s.a += dh * Math.min(1, dt * (.6 + s.v * .09)); }
    }
    // 앞쪽(빠를수록 멀리)에 바닥보다 2.5m 넘게 솟은 것(건물)이 있으면 멈춘다. 매 프레임 재면 느려서 3프레임에 한 번만 잰다
    var R = 6378137, dir = s.v < 0 ? -1 : 1;
    if (frame % 3 === 0 && Math.abs(s.v) > .5 && scene.sampleHeightSupported) {
      var ah = 4 + Math.abs(s.v) * .2, lon = s.lon + Math.sin(s.a) * ah * dir / (R * Math.cos(s.lat)), lat = s.lat + Math.cos(s.a) * ah * dir / R, g = groundAt(lon, lat), top = scene.sampleHeight(carto, [car]);
      block = g !== undefined && top !== undefined && top - g > 2.5 && top - g < 400 ? block + 1 : 0;
      if (block) { s.v = -dir * 1.5; block = 0; }
    }
    s.lon += Math.sin(s.a) * s.v * dt / (R * Math.cos(s.lat)); s.lat += Math.cos(s.a) * s.v * dt / R;
    var h = groundAt(s.lon, s.lat); if (h !== undefined) { s.h = s.ready ? s.h + (h - s.h) * Math.min(1, 12 * dt) : h; s.ready = true; }
    C.Cartesian3.fromRadians(s.lon, s.lat, s.h + .03, undefined, pos);
    // 앞뒤 높이 차이로 차를 기울인다
    var f = 1.4 / R, h1 = groundAt(s.lon + Math.sin(s.a) * f / Math.cos(s.lat), s.lat + Math.cos(s.a) * f), h0 = groundAt(s.lon - Math.sin(s.a) * f / Math.cos(s.lat), s.lat - Math.cos(s.a) * f);
    hpr.heading = s.a - Math.PI / 2; hpr.pitch = h1 !== undefined && h0 !== undefined ? Math.atan(Math.max(-.3, Math.min(.3, (h1 - h0) / 2.8))) : 0;
    C.Transforms.headingPitchRollQuaternion(pos, hpr, undefined, undefined, quat);
    s.cam += (s.a - s.cam) * Math.min(1, 4 * dt);
    viewer.camera.lookAtTransform(C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromRadians(s.lon, s.lat, s.h + 1.4)), new C.HeadingPitchRange(s.cam, -.16, 9));
    if (frame % 4 === 0) $('kmh').textContent = Math.round(Math.abs(s.v) * 3.6);
  }
  function start() {
    clearTimeout(slow); C = window.Cesium; viewer = window.ws3d && window.ws3d.viewer;
    if (!C || !viewer) return msg('브이월드 3D 화면을 찾지 못했습니다.');
    scene = viewer.scene; scene.screenSpaceCameraController.enableInputs = false;
    pos = new C.Cartesian3(); quat = new C.Quaternion(); carto = new C.Cartographic(); hpr = new C.HeadingPitchRoll();
    roads = new window.RoadLayer(C, viewer); place(PLACES[0]); buildings(); setInterval(buildings, 1000);
    viewer.useBrowserRecommendedResolution = false; viewer.resolutionScale = Math.min(1, 2 / (window.devicePixelRatio || 1)); scene.globe.maximumScreenSpaceError = 1.3;   // 아이폰에서 흐리게 보이지 않게
    car = viewer.entities.add({ position: new C.CallbackProperty(function (t, r) { return C.Cartesian3.clone(pos, r); }, false), orientation: new C.CallbackProperty(function (t, r) { return C.Quaternion.clone(quat, r); }, false), model: { uri: 'car.glb' } });
    PLACES.forEach(function (p) { var b = document.createElement('button'); b.textContent = p[0]; b.onclick = function () { place(p); }; $('places').appendChild(b); });
    var back = document.createElement('button'); back.textContent = '도로로'; back.onclick = function () { put([0, C.Math.toDegrees(s.lon), C.Math.toDegrees(s.lat), C.Math.toDegrees(s.a)]); }; $('places').appendChild(back);
    last = performance.now(); scene.preUpdate.addEventListener(tick);
    $('panel').hidden = true; $('hud').hidden = false;
  }
  function hold(k, v) { return function (e) { e.preventDefault(); keys[k] = v; }; }
  document.querySelectorAll('[data-k]').forEach(function (b) { b.onpointerdown = hold(b.dataset.k, 1); b.onpointerup = b.onpointercancel = b.onpointerleave = hold(b.dataset.k, 0); b.oncontextmenu = function (e) { e.preventDefault(); }; });
  var MAP = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
  addEventListener('keydown', function (e) { if (MAP[e.code]) { keys[MAP[e.code]] = 1; e.preventDefault(); } }); addEventListener('keyup', function (e) { if (MAP[e.code]) keys[MAP[e.code]] = 0; });
  addEventListener('blur', function () { for (var k in keys) keys[k] = 0; });

  try {
    vw.ws3dInitCallBack = start;
    var p = PLACES[0]; map = new vw.Map();
    map.setOption({ mapId: 'vmap', initPosition: new vw.CameraPosition(new vw.CoordZ(p[1], p[2], 400), new vw.Direction(0, -90, 0)), logo: true, navigation: false });
    map.start();
  } catch (e) { clearTimeout(slow); msg('지도를 시작하지 못했습니다. (' + e.message + ')'); }
  window.__drive = { s: s, keys: keys };
})();
