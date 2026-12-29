/* TAHADDI — motor gráfico: desempenho (união de malhas, luzes fixas, qualidade
   automática) e visual (relevo, céu com nuvens, reflexo ambiente, sombras). */
(function () {
  'use strict';
  var T = window.THREE, ctx = null;
  var TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  var LEVELS = {
    low:    { ratio: 0.9,  shadow: 0,    radius: 0,  lights: 0, env: false, relief: false, label: 'BAIXO' },
    medium: { ratio: 1.25,  shadow: 1024, radius: 34, lights: 2, env: true,  relief: false, label: 'MÉDIO' },
    high:   { ratio: 1.75,  shadow: 2048, radius: 42, lights: 4, env: true,  relief: true,  label: 'ALTO' }
  };
  function load(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var choice = load('tahaddi_gfx', 'auto');
  if (choice !== 'auto' && !LEVELS[choice]) choice = 'auto';
  var level = choice === 'auto' ? 'medium' : choice;
  var showFps = load('tahaddi_fps', '1') === '1';

  var lampSpots = [], pool = [], flashLight = null, flashTimer = 0, envTex = null;
  var sunDir = new T.Vector3(), sunSet = new T.Vector3();
  var normalCache = new Map(), matCache = new Map(), bumpOf = new WeakMap();
  var lambertCache = new Map(), worldMeshes = [], scale = 1;

  function setResolution() {
    var q = LEVELS[level], dpr = window.devicePixelRatio || 1;
    ctx.renderer.setPixelRatio(Math.max(0.6, Math.min(dpr, q.ratio) * scale));
    ctx.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  /* ---------- união de malhas ---------- */
  var MASONRY = ['lime', 'limeWarm', 'limePale', 'whiteStone', 'whiteWarm', 'stucco', 'stuccoWarm', 'concrete', 'darkConcrete'];

  function prepare(mesh, matrix, opts) {
    var g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    Object.keys(g.attributes).forEach(function (n) {
      if (n !== 'position' && n !== 'normal' && n !== 'uv') g.deleteAttribute(n);
    });
    g.clearGroups();
    g.applyMatrix4(matrix);
    var p = g.attributes.position, nr = g.attributes.normal, uv = g.attributes.uv;
    if (opts) {
      var colors = new Float32Array(p.count * 3);
      for (var i = 0; i < p.count; i++) {
        var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        var ax = Math.abs(nr.getX(i)), ay = Math.abs(nr.getY(i)), az = Math.abs(nr.getZ(i));
        if (opts.worldUV && uv) {
          var sc = opts.worldUV;
          if (ay > ax && ay > az) uv.setXY(i, x / sc, z / sc);
          else if (ax > az) uv.setXY(i, z / sc, y / sc);
          else uv.setXY(i, x / sc, y / sc);
        }
        /* sombra de contato: base das paredes e objetos um pouco mais escura */
        var k = ay > 0.7 ? 1 : 0.66 + 0.34 * Math.min(1, Math.max(0, y / 2.2));
        colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = k;
      }
      g.setAttribute('color', new T.BufferAttribute(colors, 3));
    }
    return g;
  }

  function mergeWorld(world, fabrics, MAT) {
    var skip = new Set(fabrics.map(function (f) { return f.mesh; }));
    var masonry = new Set(MASONRY.map(function (k) { return MAT[k]; }));
    var buckets = new Map(), originals = [];
    matCache.forEach(function (m) { m.dispose(); });
    matCache.clear();
    lambertCache.forEach(function (m) { m.dispose(); });
    lambertCache.clear();
    worldMeshes = [];
    world.updateMatrixWorld(true);
    var tmp = new T.Vector3();
    world.traverse(function (o) {
      if (!o.isMesh || o.isInstancedMesh || skip.has(o) || Array.isArray(o.material)) return;
      var m = o.material;
      if (!m.isMeshStandardMaterial && !m.isMeshBasicMaterial) return;
      if (m.transparent && !m.alphaTest) return;
      tmp.setFromMatrixPosition(o.matrixWorld);
      var cell = Math.floor(tmp.x / 56) + ',' + Math.floor(tmp.z / 56);
      /* materiais iguais (mesma textura e cor) contam como um só */
      var sig = [m.type, m.map ? (m.map.uuid) : 0,
        m.color.getHex(), m.roughness, m.metalness, m.side, m.alphaTest].join('|');
      var lit = m.isMeshStandardMaterial;
      var worldUV = m.userData.uvScale && !m.alphaTest ? m.userData.uvScale
        : (masonry.has(m) && o.geometry.type === 'BoxGeometry' ? 3.6 : 0);
      var key = sig + '#' + cell + '#' + o.castShadow + o.receiveShadow + worldUV;
      var b = buckets.get(key);
      if (!b) buckets.set(key, b = { src: m, sig: sig, lit: lit, cast: o.castShadow, recv: o.receiveShadow, geos: [] });
      b.geos.push(prepare(o, o.matrixWorld, lit ? { worldUV: worldUV } : null));
      originals.push(o);
    });
    originals.forEach(function (o) { o.removeFromParent(); o.geometry.dispose(); });
    buckets.forEach(function (b) {
      var geo = T.BufferGeometryUtils.mergeGeometries(b.geos, false);
      b.geos.forEach(function (g) { g.dispose(); });
      if (!geo) return;
      var mat = matCache.get(b.sig);
      if (!mat) {
        mat = b.src.clone();
        if (b.lit) mat.vertexColors = true;
        if (mat.alphaTest) mat.transparent = false;
        matCache.set(b.sig, mat);
      }
      var mesh = new T.Mesh(geo, mat);
      /* versão leve do material (muito mais barata por pixel) para Baixo/Médio */
      if (b.lit) {
        var lam = lambertCache.get(mat);
        if (!lam) {
          lam = new T.MeshLambertMaterial({ map: mat.map, color: mat.color, side: mat.side, alphaTest: mat.alphaTest,
            vertexColors: true, emissive: mat.emissive, emissiveMap: mat.emissiveMap, emissiveIntensity: mat.emissiveIntensity });
          lambertCache.set(mat, lam);
        }
        mesh.userData.std = mat; mesh.userData.lam = lam;
        worldMeshes.push(mesh);
      }
      mesh.castShadow = b.cast; mesh.receiveShadow = b.recv;
      mesh.matrixAutoUpdate = false;
      world.add(mesh);
    });
  }

  /* junta as peças de cada membro do personagem (mesma animação, menos draw calls) */
  function mergeFighter(model) {
    var nodes = [];
    model.group.traverse(function (o) { if (!o.isMesh) nodes.push(o); });
    nodes.forEach(function (node) {
      var by = new Map();
      node.children.slice().forEach(function (c) {
        if (!c.isMesh || c.isSkinnedMesh || c === model.flash || c.children.length) return;
        var m = c.material;
        var key = m.color.getHex() + '|' + m.roughness + '|' + m.metalness + '|' + m.side + '|' + c.castShadow;
        if (!by.has(key)) by.set(key, []);
        by.get(key).push(c);
      });
      by.forEach(function (list) {
        if (list.length < 2) return;
        var geos = list.map(function (c) { c.updateMatrix(); return prepare(c, c.matrix, null); });
        var geo = T.BufferGeometryUtils.mergeGeometries(geos, false);
        if (!geo) return;
        var mesh = new T.Mesh(geo, list[0].material);
        mesh.castShadow = list[0].castShadow;
        list.forEach(function (c) { node.remove(c); });
        node.add(mesh);
      });
    });
  }

  /* ---------- relevo: normal map gerado da própria textura ---------- */
  function normalFrom(tex) {
    if (normalCache.has(tex)) return normalCache.get(tex);
    var src = tex.image, w = src.width, h = src.height;
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d', { willReadFrequently: true });
    g.filter = 'blur(1px)'; g.drawImage(src, 0, 0); g.filter = 'none';
    var d = g.getImageData(0, 0, w, h).data, out = g.createImageData(w, h), o = out.data;
    var H = new Float32Array(w * h);
    for (var i = 0; i < w * h; i++) H[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var dx = (H[y * w + (x + 1) % w] - H[y * w + (x + w - 1) % w]) * 3;
      var dy = (H[((y + 1) % h) * w + x] - H[((y + h - 1) % h) * w + x]) * 3;
      var l = Math.sqrt(dx * dx + dy * dy + 1), j = (y * w + x) * 4;
      o[j] = (-dx / l * 0.5 + 0.5) * 255;
      o[j + 1] = (dy / l * 0.5 + 0.5) * 255;
      o[j + 2] = (1 / l * 0.5 + 0.5) * 255;
      o[j + 3] = 255;
    }
    g.putImageData(out, 0, 0);
    var n = new T.CanvasTexture(c);
    n.wrapS = n.wrapT = T.RepeatWrapping;
    n.anisotropy = tex.anisotropy;
    normalCache.set(tex, n);
    return n;
  }
  function applyRelief(on) {
    ctx.scene.traverse(function (o) {
      var m = o.isMesh && o.material;
      if (!m || !m.isMeshStandardMaterial || !m.map || m.alphaTest || m.transparent) return;
      if (m.userData.noRelief || !m.map.image || m.map.image.width < 128) return;
      if (!bumpOf.has(m)) bumpOf.set(m, m.bumpMap);
      m.bumpMap = null;
      if (on && bumpOf.get(m)) {
        var n = normalFrom(m.map);
        n.repeat.copy(m.map.repeat);
        m.normalMap = n; m.normalScale.set(0.9, 0.9);
      } else m.normalMap = null;
      m.needsUpdate = true;
    });
  }

  /* ---------- céu com nuvens + luz ambiente ---------- */
  function hex(n) { return new T.Color(n).getStyle(); }
  function makeSky(meta, mapId) {
    var c = document.createElement('canvas'); c.width = 2048; c.height = 1024;
    var g = c.getContext('2d');
    var zen = { alhajar: '#2c66ab', dubai: '#1f5fb8', qatar: '#2676b4', floresta: '#3f7fc0' }[mapId] || '#2c66ab';
    var gr = g.createLinearGradient(0, 0, 0, 512);
    var mid = '#' + new T.Color(zen).lerp(new T.Color(meta.bg), 0.4).getHexString();
    gr.addColorStop(0, zen); gr.addColorStop(0.72, mid); gr.addColorStop(1, hex(meta.fog));
    g.fillStyle = gr; g.fillRect(0, 0, 2048, 512);
    g.fillStyle = hex(meta.fog); g.fillRect(0, 512, 2048, 80);
    var low = g.createLinearGradient(0, 592, 0, 1024);
    low.addColorStop(0, hex(meta.fog)); low.addColorStop(1, '#8a7452');
    g.fillStyle = low; g.fillRect(0, 592, 2048, 432);
    var s = 7;
    function r() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (var k = 0; k < 46; k++) {
      var cx = r() * 2048, cy = 150 + r() * 270, size = 30 + r() * 90;
      for (var j = 0; j < 22; j++) {
        var x = cx + (r() - 0.5) * size * 4, y = cy + (r() - 0.5) * size * 0.55, rad = size * (0.25 + r() * 0.55);
        [-2048, 0, 2048].forEach(function (off) {
          var rg = g.createRadialGradient(x + off, y, 0, x + off, y, rad);
          rg.addColorStop(0, 'rgba(255,250,240,0.13)'); rg.addColorStop(1, 'rgba(255,250,240,0)');
          g.fillStyle = rg; g.fillRect(x + off - rad, y - rad, rad * 2, rad * 2);
        });
      }
    }
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  function buildSky(meta, mapId) {
    var tex = makeSky(meta, mapId), mat = ctx.sky.material;
    if (mat.map) mat.map.dispose();
    mat.map = tex; mat.needsUpdate = true;
    var eq = tex.clone(); eq.mapping = T.EquirectangularReflectionMapping; eq.needsUpdate = true;
    var pm = new T.PMREMGenerator(ctx.renderer);
    if (envTex) envTex.dispose();
    envTex = pm.fromEquirectangular(eq).texture;
    pm.dispose(); eq.dispose();
  }

  /* ---------- luzes: quantidade fixa evita recompilar shader no meio do jogo ---------- */
  function collectLamps(world) {
    lampSpots = [];
    var found = [];
    world.traverse(function (o) { if (o.isPointLight) found.push(o); });
    world.updateMatrixWorld(true);
    found.forEach(function (l) {
      lampSpots.push({ pos: l.getWorldPosition(new T.Vector3()), color: l.color.clone(), intensity: l.intensity, distance: l.distance, decay: l.decay });
      l.removeFromParent();
    });
  }
  function setPool(n) {
    while (pool.length < n) { var l = new T.PointLight(0xffd9a0, 0, 17, 1.8); ctx.scene.add(l); pool.push(l); }
    while (pool.length > n) ctx.scene.remove(pool.pop());
  }
  function placeLamps() {
    var cam = ctx.camera.position;
    var near = lampSpots.slice().sort(function (a, b) { return a.pos.distanceToSquared(cam) - b.pos.distanceToSquared(cam); });
    pool.forEach(function (l, i) {
      var s = near[i];
      if (!s) { l.intensity = 0; return; }
      l.position.copy(s.pos); l.color.copy(s.color); l.intensity = s.intensity; l.distance = s.distance; l.decay = s.decay;
    });
  }
  function flash(pos, color, intensity, distance, ms) {
    flashLight.position.copy(pos); flashLight.color.setHex(color);
    flashLight.intensity = intensity; flashLight.distance = distance;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(function () { flashLight.intensity = 0; }, ms);
  }

  /* ---------- qualidade ---------- */
  function apply() {
    var q = LEVELS[level], R = ctx.renderer;
    setResolution();
    worldMeshes.forEach(function (m) { m.material = level === 'high' ? m.userData.std : m.userData.lam; });
    R.shadowMap.enabled = q.shadow > 0;
    var sun = ctx.sun, sh = sun.shadow;
    if (q.shadow) {
      sh.mapSize.set(q.shadow, q.shadow);
      if (sh.map) { sh.map.dispose(); sh.map = null; }
      var c = sh.camera;
      c.left = c.bottom = -q.radius; c.right = c.top = q.radius; c.near = 5; c.far = 220;
      c.updateProjectionMatrix();
      sh.bias = -0.0004; sh.normalBias = 0.035;
    }
    ctx.scene.environment = q.env ? envTex : null;
    ctx.scene.environmentIntensity = 0.38;
    ctx.hemi.intensity = level === 'high' ? baseHemi * 0.72 : baseHemi * 0.95;
    setPool(q.lights); placeLamps();
    applyRelief(q.relief);
    ctx.scene.traverse(function (o) { if (o.material && !Array.isArray(o.material)) o.material.needsUpdate = true; });
    R.shadowMap.needsUpdate = true;
    /* compila os shaders já, para não engasgar no meio da partida */
    try { R.compile(ctx.scene, ctx.camera); } catch (e) {}
  }
  var baseHemi = 0.85;

  function init(c) {
    ctx = c;
    flashLight = new T.PointLight(0xffa03e, 0, 22, 1.8); ctx.scene.add(flashLight);
    /* a luz do disparo fica na câmera: esconder a arma não muda o nº de luzes */
    ctx.gunLight.position.set(0.25, -0.15, -1.1); ctx.camera.add(ctx.gunLight);
    buildUI();
  }
  function afterBuild(world, fabrics, MAT, meta, mapId) {
    baseHemi = meta.hemi;
    ctx.sun.target.position.set(0, 0, 0); ctx.sun.position.fromArray(meta.sunPos);
    collectLamps(world);
    mergeWorld(world, fabrics, MAT);
    buildSky(meta, mapId);
    apply();
  }

  /* ---------- por quadro: sombra acompanha o jogador, FPS e ajuste automático ---------- */
  var frames = 0, acc = 0, last = 0, slow = 0, fast = 0, fpsEl = null, tick = 0;
  function frame(playing) {
    var now = performance.now();
    if (last) { var d = now - last; if (d < 1000) { acc += d; frames++; } }
    last = now;
    var q = LEVELS[level];
    if (q.shadow) {
      /* alguém de fora mudou o sol (mapa novo ou pôr do sol do online): adota a direção */
      if (!ctx.sun.position.equals(sunSet)) sunDir.copy(ctx.sun.position).normalize();
      var step = (q.radius * 2) / q.shadow * 8, cam = ctx.camera.position;
      var x = Math.round(cam.x / step) * step, z = Math.round(cam.z / step) * step;
      if (!playing) x = z = 0;
      ctx.sun.target.position.set(x, 0, z);
      sunSet.copy(ctx.sun.position.set(x, 0, z).addScaledVector(sunDir, 100));
      ctx.sun.target.updateMatrixWorld();
    }
    if (++tick % 15 === 0) placeLamps();
    if (acc >= 1000) {
      var fps = Math.round(frames * 1000 / acc);
      acc = 0; frames = 0;
      fpsEl.style.display = showFps && playing ? 'block' : 'none';
      fpsEl.textContent = fps + ' FPS · ' + q.label + (choice === 'auto' ? ' (AUTO)' : '');
      if (choice === 'auto' && playing && !document.hidden) {
        /* primeiro mexe só na resolução (não engasga); troca de nível é o último recurso */
        slow = fps < 48 ? slow + 1 : 0;
        fast = fps > 57 ? fast + 1 : 0;
        if (slow >= 2 && scale > 0.66) { scale = Math.max(0.65, scale - (fps < 30 ? 0.2 : 0.1)); slow = 0; setResolution(); }
        else if (slow >= 8 && level !== 'low') { level = level === 'high' ? 'medium' : 'low'; slow = 0; apply(); }
        else if (fast >= 6 && scale < 0.99) { scale = Math.min(1, scale + 0.1); fast = 0; setResolution(); }
      }
    }
  }

  function buildUI() {
    fpsEl = document.createElement('div'); fpsEl.id = 'fpsBadge';
    fpsEl.style.cssText = 'position:fixed;right:10px;top:66px;z-index:6;display:none;pointer-events:none;font:11px monospace;color:#f4ead2;background:rgba(0,0,0,.45);padding:3px 7px;border-radius:4px';
    document.body.appendChild(fpsEl);
    var grid = document.querySelector('#settingsMenu .setGrid');
    if (!grid) return;
    var row = document.createElement('div');
    row.className = 'setRow';
    row.innerHTML = '<div class="setLab"><span>QUALIDADE GRÁFICA</span></div>' +
      '<select id="setGfx" style="width:100%;height:34px;background:#1b1d20;color:#f4ead2;border:1px solid #6d6450;border-radius:6px">' +
      '<option value="auto">Automática</option><option value="low">Baixa (mais FPS)</option>' +
      '<option value="medium">Média</option><option value="high">Alta (mais bonito)</option></select>' +
      '<label style="display:block;margin-top:6px;font-size:12px"><input type="checkbox" id="setFps"> Mostrar FPS</label>';
    grid.appendChild(row);
    var sel = row.querySelector('#setGfx'), cb = row.querySelector('#setFps');
    sel.value = choice; cb.checked = showFps;
    sel.addEventListener('change', function () {
      choice = sel.value; save('tahaddi_gfx', choice);
      level = choice === 'auto' ? 'medium' : choice; scale = 1; slow = fast = 0;
      apply();
    });
    cb.addEventListener('change', function () { showFps = cb.checked; save('tahaddi_fps', showFps ? '1' : '0'); });
  }

  /* texturas chegaram depois do mapa montado: refaz o relevo */
  function refresh() { if (ctx) apply(); }

  window.addEventListener('resize', function () { if (ctx) setTimeout(setResolution, 60); });

  window.TahaddiGfx = { refresh: refresh, init: init, afterBuild: afterBuild, mergeFighter: mergeFighter, frame: frame, flash: flash };
})();
