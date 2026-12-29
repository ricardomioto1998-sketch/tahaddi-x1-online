/* TAHADDI — mapas grandes (208 x 208 m): AL-HAJAR, DUBAI, QATAR e FLORESTA.
   Cada mapa é montado em metade e espelhado em 180° (justo para os dois times).
   Tudo que é sólido gera colisão; enfeites não. Rotas principais ficam livres:
   objetos soltos só entram onde sobra espaço para passar dos lados. */
(function () {
  'use strict';
  var T = window.THREE;
  var ARENA = 104;
  var SITES = { A: { x: -62, z: 0 }, B: { x: 62, z: 0 } };
  /* zonas de nascimento (metade norte; o time de lá usa o espelho) */
  var SPAWN_ZONES = [
    { name: 'BASE CENTRAL', pts: [[-14, 94], [-8, 94], [-2.5, 94], [2.5, 94], [8, 94], [14, 94]] },
    { name: 'FLANCO ESQUERDO', pts: [[-78, 90], [-71, 93], [-64, 90], [-74, 84], [-56, 93], [-86, 90]] },
    { name: 'FLANCO DIREITO', pts: [[78, 90], [71, 93], [64, 90], [74, 84], [56, 93], [86, 90]] },
    { name: 'ALDEIA NORTE', pts: [[-28, 84], [-18, 87], [-8, 84], [8, 84], [18, 87], [28, 84]] },
    { name: 'LINHA AVANÇADA', pts: [[-48, 80], [-32, 92], [-12, 76], [12, 76], [32, 92], [48, 80]] },
    { name: 'BASE CENTRAL', pts: [[-14, 94], [-8, 94], [-2.5, 94], [2.5, 94], [8, 94], [14, 94]] }
  ];

  /* ---------- materiais ---------- */
  var loader = new T.TextureLoader(), pending = 0, onLoaded = null, mats = {};
  function texture(file) {
    pending++;
    function done() { pending--; if (!pending && onLoaded) onLoaded(); }
    var t = loader.load('tex/env/' + file, done, undefined, done);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  var tex = {};
  ['mudbrick', 'limestone', 'whitestone', 'redbrick', 'stonewall', 'cobble', 'plaster', 'concrete',
    'whiteplaster', 'sand', 'dirt', 'asphalt', 'grass', 'planks', 'planksdark', 'bark', 'rock',
    'rooftile', 'metal', 'water'].forEach(function (n) { tex[n] = texture(n + '.jpg'); });
  ['foliage', 'pine', 'frond', 'tuft'].forEach(function (n) { tex[n] = texture(n + '.png'); });

  function mat(key, opts) {
    if (mats[key]) return mats[key];
    var m = new T.MeshStandardMaterial({
      map: opts.tex ? tex[opts.tex] : null,
      color: opts.color == null ? 0xffffff : opts.color,
      roughness: opts.rough == null ? 0.93 : opts.rough,
      metalness: opts.metal || 0
    });
    if (m.map) { m.bumpMap = m.map; m.bumpScale = 0.2; m.userData.uvScale = opts.uv || 3; }
    if (opts.cut) { m.alphaTest = 0.45; m.side = T.DoubleSide; m.bumpMap = null; }
    return (mats[key] = m);
  }
  function M(name, color) {
    var base = {
      mud: { tex: 'mudbrick' }, lime: { tex: 'limestone' }, white: { tex: 'whitestone' },
      brick: { tex: 'redbrick', uv: 2.4 }, stone: { tex: 'stonewall', uv: 3.4 },
      cobble: { tex: 'cobble', uv: 3.2 }, plaster: { tex: 'plaster', uv: 4 },
      concrete: { tex: 'concrete', uv: 4 }, stucco: { tex: 'whiteplaster', uv: 4 },
      sand: { tex: 'sand', uv: 6, rough: 1 }, dirt: { tex: 'dirt', uv: 5, rough: 1 },
      asphalt: { tex: 'asphalt', uv: 6 }, grass: { tex: 'grass', uv: 5, rough: 1 },
      planks: { tex: 'planks', uv: 2.4 }, wood: { tex: 'planksdark', uv: 2.4 },
      bark: { tex: 'bark', uv: 2 }, rock: { tex: 'rock', uv: 4 },
      rooftile: { tex: 'rooftile', uv: 3 }, metal: { tex: 'metal', uv: 3, rough: 0.55, metal: 0.55 },
      water: { tex: 'water', uv: 9, rough: 0.12, metal: 0.45 },
      foliage: { tex: 'foliage', cut: true }, pine: { tex: 'pine', cut: true },
      frond: { tex: 'frond', cut: true }, tuft: { tex: 'tuft', cut: true },
      glass: { color: 0x2b4a63, rough: 0.12, metal: 0.85 }, dark: { color: 0x14100d, rough: 1 },
      iron: { color: 0x2a2c30, rough: 0.5, metal: 0.7 }, paint: { rough: 0.5, metal: 0.3 }
    }[name] || {};
    if (color == null) return mat(name, base);
    var o = {}; for (var k in base) o[k] = base[k];
    o.color = color;
    return mat(name + '#' + color, o);
  }

  /* ---------- aleatório fixo (todo jogador online vê o mesmo mapa) ---------- */
  var seed = 1;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  function range(a, b) { return a + rnd() * (b - a); }

  /* ---------- estado da construção ---------- */
  var W = null; // { g, push, rects, pois, used, water, inst }

  function solid(x0, x1, y0, y1, z0, z1, walk) { W.push(x0, x1, y0, y1, z0, z1, walk); }
  function mesh(geo, m, x, y, z, opts) {
    var o = new T.Mesh(geo, m);
    o.position.set(x, y, z);
    if (opts && opts.ry) o.rotation.y = opts.ry;
    if (opts && opts.rx) o.rotation.x = opts.rx;
    if (opts && opts.rz) o.rotation.z = opts.rz;
    o.castShadow = !(opts && opts.cast === false);
    o.receiveShadow = true;
    W.g.add(o);
    return o;
  }
  function box(x, y, z, w, h, d, m, opts) {
    var o = mesh(new T.BoxGeometry(w, h, d), m, x, y, z, opts);
    if (!opts || opts.collide !== false) {
      solid(x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2, opts && opts.walk);
    }
    return o;
  }
  function deco(x, y, z, w, h, d, m, opts) {
    opts = opts || {}; opts.collide = false;
    return box(x, y, z, w, h, d, m, opts);
  }
  function cyl(x, y, z, r1, r2, h, m, seg, opts) {
    var o = mesh(new T.CylinderGeometry(r1, r2, h, seg || 10), m, x, y, z, opts);
    if (!opts || opts.collide !== false) {
      var r = Math.max(r1, r2) * 0.9;
      solid(x - r, x + r, y - h / 2, y + h / 2, z - r, z + r, opts && opts.walk);
    }
    return o;
  }
  function floor(x, z, w, d, m, y) {
    var geo = new T.PlaneGeometry(w, d), uv = geo.attributes.uv, s = m.userData.uvScale || 4;
    for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / s, uv.getY(i) * d / s);
    var o = mesh(geo, m, x, y || 0, z, { rx: -Math.PI / 2, cast: false });
    return o;
  }
  function occupy(x, z, w, d) { W.used.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 }); }
  function isFree(x, z, w, d, margin) {
    var x0 = x - w / 2 - margin, x1 = x + w / 2 + margin, z0 = z - d / 2 - margin, z1 = z + d / 2 + margin;
    if (x0 < -ARENA + 1 || x1 > ARENA - 1 || z0 < -ARENA + 1 || z1 > ARENA - 1) return false;
    if (Math.abs(z) > 80) return false; // bases livres
    for (var k = 0; k < SPAWN_ZONES.length; k++) {
      for (var q = 0; q < SPAWN_ZONES[k].pts.length; q++) {
        var sp = SPAWN_ZONES[k].pts[q];
        for (var sg = -1; sg <= 1; sg += 2) {
          if (sp[0] * sg > x0 - 1 && sp[0] * sg < x1 + 1 && sp[1] * sg > z0 - 1 && sp[1] * sg < z1 + 1) return false;
        }
      }
    }
    for (var n in SITES) if (Math.hypot(x - SITES[n].x, z - SITES[n].z) < 12 + Math.max(w, d) / 2) return false;
    for (var i = 0; i < W.used.length; i++) {
      var u = W.used[i];
      if (x0 < u.x1 && x1 > u.x0 && z0 < u.z1 && z1 > u.z0) return false;
    }
    return true;
  }
  function lamp(x, y, z, strength) {
    var l = new T.PointLight(0xffca80, strength || 14, 14, 1.8);
    l.position.set(x, y, z);
    W.g.add(l);
    mesh(new T.SphereGeometry(0.12, 8, 6), W.glow, x, y + 0.14, z, { cast: false });
  }

  /* ---------- paredes com portas e janelas ---------- */
  /* axis 'x': parede ao longo de x em z=c; 'z': ao longo de z em x=c.
     holes: [{at, w, y0, y1}] em coordenada do eixo. */
  function wall(axis, a, b, c, h, th, m, holes) {
    function piece(u0, u1, y0, y1) {
      if (u1 - u0 < 0.05 || y1 - y0 < 0.05) return;
      var mid = (u0 + u1) / 2, len = u1 - u0;
      if (axis === 'x') box(mid, (y0 + y1) / 2, c, len, y1 - y0, th, m);
      else box(c, (y0 + y1) / 2, mid, th, y1 - y0, len, m);
    }
    var at = a;
    (holes || []).slice().sort(function (p, q) { return p.at - q.at; }).forEach(function (o) {
      var u0 = o.at - o.w / 2, u1 = o.at + o.w / 2;
      piece(at, u0, 0, h);
      piece(u0, u1, 0, o.y0);
      piece(u0, u1, o.y1, h);
      at = u1;
    });
    piece(at, b, 0, h);
  }
  function frame(axis, at, c, w, y0, y1, m, th) {
    var t = 0.14, d = th + 0.12;
    function put(u, y, lu, lh) {
      if (axis === 'x') deco(u, y, c, lu, lh, d, m); else deco(c, y, u, d, lh, lu, m);
    }
    put(at - w / 2 - t / 2 + 0.02, (y0 + y1) / 2, t, y1 - y0);
    put(at + w / 2 + t / 2 - 0.02, (y0 + y1) / 2, t, y1 - y0);
    put(at, y1 + t / 2 - 0.02, w + t * 2, t);
    if (y0 > 0) put(at, y0, w + t * 3, t);
  }

  /* escada encostada numa parede: sobe ao longo de `axis`, de `from` no sentido `dir` */
  function stairs(axis, from, dir, c, top, width, m) {
    var n = Math.ceil(top / 0.36), rise = top / n, tread = 0.5;
    for (var i = 0; i < n; i++) {
      var h = rise * (i + 1), u = from + dir * (i * tread + tread / 2);
      if (axis === 'z') box(c, h / 2, u, width, h, tread + 0.02, m);
      else box(u, h / 2, c, tread + 0.02, h, width, m);
    }
    return from + dir * (n * tread - tread / 2); // centro do último degrau
  }

  var SIDES = {
    N: { axis: 'x', sx: 0, sz: 1 }, S: { axis: 'x', sx: 0, sz: -1 },
    E: { axis: 'z', sx: 1, sz: 0 }, W: { axis: 'z', sx: -1, sz: 0 }
  };
  var OPP = { N: 'S', S: 'N', E: 'W', W: 'E' };

  /* Casa entrável: duas portas, janelas, escada externa até o telhado. */
  function house(x, z, w, d, o) {
    var h = o.h || 3.7, th = 0.4, m = o.wall, trim = o.trim || M('wood');
    var doors = o.doors || ['N', 'S'];
    var stair = o.stairs; // lado sem porta
    var roofTop = h + 0.26;
    occupy(x, z, w + (stair === 'E' || stair === 'W' ? 3.6 : 0), d + (stair === 'N' || stair === 'S' ? 3.6 : 0));
    W.rects.push({ x: x, z: z, w: w, d: d });
    floor(x, z, w - 0.2, d - 0.2, o.floor || M('planks'), 0.03);
    ['N', 'S', 'E', 'W'].forEach(function (s) {
      var S = SIDES[s], along = S.axis === 'x';
      var len = along ? w : d - th * 2;
      var mid = along ? x : z;
      var c = along ? z + S.sz * (d / 2 - th / 2) : x + S.sx * (w / 2 - th / 2);
      var holes = [];
      if (doors.indexOf(s) >= 0) holes.push({ at: mid, w: 2.3, y0: 0, y1: 2.65 });
      else if (s !== stair) {
        var n = len > 9.5 ? 2 : 1;
        for (var i = 0; i < n; i++) holes.push({ at: mid + (n === 2 ? (i ? 1 : -1) * len * 0.24 : 0), w: 1.5, y0: 1.15, y1: 2.35 });
      }
      wall(S.axis, mid - len / 2, mid + len / 2, c, h, th, m, holes);
      holes.forEach(function (hl) {
        frame(S.axis, hl.at, c, hl.w, hl.y0, hl.y1, trim, th);
        if (hl.y0 === 0) {
          var ox = along ? hl.at : c, oz = along ? c : hl.at;
          W.pois.push({ x: ox, z: oz, kind: 'door' });
          W.pois.push({ x: ox + S.sx * 2, z: oz + S.sz * 2, kind: 'doorOut' });
          W.pois.push({ x: ox - S.sx * 1.8, z: oz - S.sz * 1.8, kind: 'doorIn' });
        }
      });
      /* rodapé de pedra entre as portas */
      var u = mid - len / 2;
      holes.filter(function (hl) { return hl.y0 === 0; }).concat([{ at: mid + len / 2, w: 0 }]).forEach(function (hl) {
        var end = hl.at - hl.w / 2, l = end - u;
        if (l > 0.2) {
          var out = th / 2 + 0.03;
          if (along) deco(u + l / 2, 0.28, c + S.sz * out, l, 0.56, 0.08, o.base || M('stone'));
          else deco(c + S.sx * out, 0.28, u + l / 2, 0.08, 0.56, l, o.base || M('stone'));
        }
        u = hl.at + hl.w / 2;
      });
    });
    /* laje do telhado + cornija + vigas */
    box(x, h + 0.13, z, w, 0.26, d, o.roof || m);
    deco(x, h + 0.14, z + d / 2 + 0.09, w + 0.36, 0.2, 0.18, trim);
    deco(x, h + 0.14, z - d / 2 - 0.09, w + 0.36, 0.2, 0.18, trim);
    deco(x + w / 2 + 0.09, h + 0.14, z, 0.18, 0.2, d, trim);
    deco(x - w / 2 - 0.09, h + 0.14, z, 0.18, 0.2, d, trim);
    for (var bx = -w / 2 + 1.2; bx < w / 2 - 0.8; bx += 2.4) deco(x + bx, h - 0.12, z, 0.2, 0.22, d - th * 2, trim);
    /* mureta do telhado (cobertura), com vão onde a escada chega */
    var gapAt = null;
    if (stair) {
      var St = SIDES[stair], ax = St.axis === 'x' ? 'x' : 'z';
      var length = Math.ceil(roofTop / 0.36) * 0.5;
      var centre = ax === 'x' ? x : z;
      var sc = ax === 'x' ? z + St.sz * (d / 2 + 0.85) : x + St.sx * (w / 2 + 0.85);
      var dir = o.dir || 1, from = centre - dir * length / 2;
      gapAt = stairs(ax, from, dir, sc, roofTop, 1.7, o.stairMat || M('stone'));
      var sx = ax === 'x' ? from - dir * 1.2 : sc, szz = ax === 'x' ? sc : from - dir * 1.2;
      W.pois.push({ x: sx, z: szz, kind: 'stairs' });
    }
    ['N', 'S', 'E', 'W'].forEach(function (s) {
      var S = SIDES[s], along = S.axis === 'x';
      var len = along ? w : d - 0.6, mid = along ? x : z;
      var c = along ? z + S.sz * (d / 2 - 0.15) : x + S.sx * (w / 2 - 0.15);
      var segs = [[mid - len / 2, mid + len / 2]];
      if (s === stair) segs = [[mid - len / 2, gapAt - 1.3], [gapAt + 1.3, mid + len / 2]];
      segs.forEach(function (g) {
        var l = g[1] - g[0]; if (l < 0.3) return;
        if (along) box(g[0] + l / 2, roofTop + 0.45, c, l, 0.9, 0.3, m);
        else box(c, roofTop + 0.45, g[0] + l / 2, 0.3, 0.9, l, m);
      });
    });
    /* mobília encostada nos cantos (não fecha as portas) */
    var cx = x - w / 2 + 1.1, cz = z + d / 2 - 1.1;
    if (w > 8 && d > 8) {
      crate(cx, cz, 0.95);
      barrel(x + w / 2 - 1.0, z - d / 2 + 1.0, 0x6b4a2a);
      box(x + w / 2 - 1.1, 0.42, z + d / 2 - 1.0, 1.5, 0.84, 0.8, M('wood'));
    }
    lamp(x, h - 0.55, z, 12);
    W.pois.push({ x: x, z: z, kind: 'house' });
  }

  /* Túnel / passagem coberta. axis 'x' ou 'z'. side: vãos no meio das paredes. */
  function tunnel(axis, x, z, len, o) {
    var wIn = o.width || 4.4, h = 3.2, th = 1.0, m = o.wall;
    var mid = axis === 'x' ? x : z, c = axis === 'x' ? z : x;
    var holes = o.side ? [{ at: mid, w: 6.4, y0: 0, y1: h }] : [];
    [-1, 1].forEach(function (s) {
      wall(axis, mid - len / 2, mid + len / 2, c + s * (wIn / 2 + th / 2), h, th, m, holes);
    });
    var W2 = wIn + th * 2;
    if (axis === 'x') { box(x, h + 0.25, z, len, 0.5, W2, o.roof || m); occupy(x, z, len + 3, W2 + 1); }
    else { box(x, h + 0.25, z, W2, 0.5, len, o.roof || m); occupy(x, z, W2 + 1, len + 3); }
    W.rects.push(axis === 'x' ? { x: x, z: z, w: len, d: W2 } : { x: x, z: z, w: W2, d: len });
    for (var u = -len / 2 + 3; u <= len / 2 - 3; u += 8) {
      if (axis === 'x') lamp(x + u, h - 0.35, z, 10); else lamp(x, h - 0.35, z + u, 10);
    }
    [-1, 1].forEach(function (s) {
      var e = mid + s * len / 2;
      var ex = axis === 'x' ? e : c, ez = axis === 'x' ? c : e;
      W.pois.push({ x: ex + (axis === 'x' ? s * 2.2 : 0), z: ez + (axis === 'z' ? s * 2.2 : 0), kind: 'tunnelOut' });
      W.pois.push({ x: ex - (axis === 'x' ? s * 1.5 : 0), z: ez - (axis === 'z' ? s * 1.5 : 0), kind: 'tunnel' });
      var y = h + 0.1;
      if (axis === 'x') deco(e, y, z, 0.3, 0.55, W2 + 0.2, o.trim || M('wood'));
      else deco(x, y, e, W2 + 0.2, 0.55, 0.3, o.trim || M('wood'));
    });
    W.pois.push({ x: x, z: z, kind: 'tunnel' });
  }

  /* plataforma elevada (mirante / passarela) com pilares e escada nas pontas */
  function deck(x, z, w, d, top, m, o) {
    o = o || {};
    box(x, top - 0.15, z, w, 0.3, d, m);
    [-1, 1].forEach(function (a) {
      [-1, 1].forEach(function (b) {
        var px = x + a * (w / 2 - 0.3), pz = z + b * (d / 2 - 0.3);
        box(px, (top - 0.3) / 2, pz, 0.45, top - 0.3, 0.45, o.post || m);
      });
    });
    var along = d >= w ? 'z' : 'x';
    var rail = o.post || m;
    if (along === 'z') { box(x - w / 2 + 0.12, top + 0.45, z, 0.2, 0.9, d, rail); box(x + w / 2 - 0.12, top + 0.45, z, 0.2, 0.9, d, rail); }
    else { box(x, top + 0.45, z - d / 2 + 0.12, w, 0.9, 0.2, rail); box(x, top + 0.45, z + d / 2 - 0.12, w, 0.9, 0.2, rail); }
    var len = Math.ceil(top / 0.36) * 0.5, half = along === 'z' ? d / 2 : w / 2, centre = along === 'z' ? z : x;
    var sw = Math.min(2.4, along === 'z' ? w : d);
    (o.ends || [-1, 1]).forEach(function (s) {
      stairs(along, centre + s * (half + len), -s, along === 'z' ? x : z, top, sw, o.stair || m);
      var foot = centre + s * (half + len + 1.4);
      W.pois.push({ x: along === 'z' ? x : foot, z: along === 'z' ? foot : z, kind: 'stairs' });
    });
    occupy(x, z, along === 'x' ? w + len * 2 + 2 : w + 1, along === 'z' ? d + len * 2 + 2 : d + 1);
  }

  /* ---------- objetos ---------- */
  function crate(x, z, s, y) {
    y = y || 0;
    var geo = T.RoundedBoxGeometry ? new T.RoundedBoxGeometry(s, s, s, 2, 0.05) : new T.BoxGeometry(s, s, s);
    mesh(geo, M('planks'), x, y + s / 2, z);
    [-1, 1].forEach(function (a) {
      deco(x, y + s / 2 + a * (s / 2 - 0.07), z, s + 0.04, 0.1, s + 0.04, M('wood'));
    });
    solid(x - s / 2, x + s / 2, y, y + s, z - s / 2, z + s / 2);
  }
  function barrel(x, z, color) {
    cyl(x, 0.55, z, 0.4, 0.4, 1.1, M('paint', color), 14);
    [0.2, 0.9].forEach(function (y) { cyl(x, y, z, 0.425, 0.425, 0.07, M('iron'), 14, { collide: false }); });
  }
  function sandbags(x, z, alongX) {
    var m = M('plaster', 0xbfa878);
    for (var row = 0; row < 3; row++) {
      for (var i = 0; i < 4 - (row % 2); i++) {
        var u = (i - (3 - (row % 2)) / 2) * 0.8;
        var g = new T.CapsuleGeometry(0.2, 0.42, 3, 8);
        mesh(g, m, x + (alongX ? u : 0), 0.2 + row * 0.36, z + (alongX ? 0 : u), alongX ? { rz: Math.PI / 2 } : { rx: Math.PI / 2 });
      }
    }
    solid(x - (alongX ? 1.6 : 0.3), x + (alongX ? 1.6 : 0.3), 0, 1.12, z - (alongX ? 0.3 : 1.6), z + (alongX ? 0.3 : 1.6));
  }
  function lowWall(x, z, len, alongX, m) {
    box(x, 0.55, z, alongX ? len : 0.55, 1.1, alongX ? 0.55 : len, m || M('stone'));
    deco(x, 1.16, z, alongX ? len + 0.12 : 0.67, 0.13, alongX ? 0.67 : len + 0.12, M('concrete'));
  }
  function car(x, z, alongX, color) {
    var p = M('paint', color), w = alongX ? 4.4 : 2.0, d = alongX ? 2.0 : 4.4;
    var rb = function (a, b, c) { return T.RoundedBoxGeometry ? new T.RoundedBoxGeometry(a, b, c, 3, 0.22) : new T.BoxGeometry(a, b, c); };
    mesh(rb(w, 0.75, d), p, x, 0.72, z);
    mesh(rb(alongX ? 2.4 : 1.85, 0.66, alongX ? 1.85 : 2.4), M('glass'), x - (alongX ? 0.2 : 0), 1.38, z - (alongX ? 0 : 0.2));
    deco(x - (alongX ? 0.2 : 0), 1.73, z - (alongX ? 0 : 0.2), alongX ? 2.1 : 1.8, 0.08, alongX ? 1.8 : 2.1, p);
    [-1.45, 1.45].forEach(function (a) {
      [-0.95, 0.95].forEach(function (b) {
        cyl(x + (alongX ? a : b), 0.38, z + (alongX ? b : a), 0.38, 0.38, 0.3, M('dark'), 14, alongX ? { rx: Math.PI / 2, collide: false } : { rz: Math.PI / 2, collide: false });
      });
    });
    solid(x - w / 2, x + w / 2, 0, 1.75, z - d / 2, z + d / 2);
  }
  /* contêiner aberto nas duas pontas = passagem coberta */
  function container(x, z, alongX, color) {
    var m = M('metal', color), L = 9, wd = 3.4, h = 2.9;
    [-1, 1].forEach(function (s) {
      if (alongX) box(x, h / 2, z + s * (wd / 2 - 0.1), L, h, 0.2, m);
      else box(x + s * (wd / 2 - 0.1), h / 2, z, 0.2, h, L, m);
    });
    box(x, h + 0.1, z, alongX ? L : wd, 0.2, alongX ? wd : L, m);
    occupy(x, z, alongX ? L + 3 : wd, alongX ? wd : L + 3);
    W.rects.push({ x: x, z: z, w: alongX ? L : wd, d: alongX ? wd : L });
    [-1, 0, 1].forEach(function (s) {
      W.pois.push({ x: x + (alongX ? s * (L / 2 + 1) * Math.abs(s) : 0), z: z + (alongX ? 0 : s * (L / 2 + 1)), kind: s ? 'tunnelOut' : 'tunnel' });
    });
  }
  function stall(x, z, color) {
    occupy(x, z, 3.6, 3);
    [-1.6, 1.6].forEach(function (a) {
      [-1.1, 1.1].forEach(function (b) { cyl(x + a, 1.3, z + b, 0.07, 0.08, 2.6, M('wood'), 8); });
    });
    deco(x, 2.66, z, 3.7, 0.08, 2.7, M('plaster', color), { rx: 0.08 });
    box(x, 0.5, z, 3.0, 1.0, 0.9, M('planks'));
    for (var i = 0; i < 9; i++) {
      mesh(new T.SphereGeometry(0.14, 8, 6), M('paint', [0xc4632a, 0xd9a520, 0x6f8b2e, 0x9b2f2f][i % 4]), x - 1.2 + i * 0.3, 1.13, z + range(-0.25, 0.25));
    }
  }

  /* ---------- vegetação instanciada (milhares de itens, poucos desenhos) ---------- */
  function instance(key, geo, m, x, y, z, sx, sy, ry, cast, rx) {
    var cell = Math.floor((x + 208) / 52) + ':' + Math.floor((z + 208) / 52);
    var id = key + '|' + cell, b = W.inst[id];
    if (!b) b = W.inst[id] = { geo: geo, mat: m, list: [], cast: cast };
    var o = new T.Object3D();
    o.position.set(x, y, z); o.rotation.order = 'YXZ'; o.rotation.set(rx || 0, ry, 0); o.scale.set(sx, sy, sx);
    o.updateMatrix();
    b.list.push(o.matrix.clone());
  }
  var geos = {};
  function crossGeo(planes, w, h, lift) {
    var key = 'x' + planes + w + h;
    if (geos[key]) return geos[key];
    var pos = [], nor = [], uv = [];
    for (var i = 0; i < planes; i++) {
      var a = i / planes * Math.PI, cx = Math.cos(a) * w / 2, cz = Math.sin(a) * w / 2;
      var p = [[-cx, lift, -cz], [cx, lift, cz], [cx, lift + h, cz], [-cx, lift + h, -cz]];
      var t = [[0, 0], [1, 0], [1, 1], [0, 1]];
      [0, 1, 2, 0, 2, 3].forEach(function (k) {
        pos.push(p[k][0], p[k][1], p[k][2]); uv.push(t[k][0], t[k][1]);
        nor.push(0, 1, 0); // luz de cima: folhas sem faces pretas
      });
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    return (geos[key] = g);
  }
  function trunkGeo() {
    return geos.trunk || (geos.trunk = new T.CylinderGeometry(0.22, 0.38, 1, 8).translate(0, 0.5, 0));
  }
  function tree(x, z, kind, collide) {
    var s = range(0.85, 1.3), ry = range(0, 6.28);
    if (kind === 'pine') {
      instance('trunk', trunkGeo(), M('bark'), x, 0, z, s * 0.8, 3.2 * s, ry, true);
      instance('pine', crossGeo(3, 4.6, 7.2, 0), M('pine'), x, 1.7 * s, z, s, s, ry, true);
    } else {
      instance('trunk', trunkGeo(), M('bark'), x, 0, z, s, 3.8 * s, ry, true);
      [[0, 4.6, 0, 1], [1.3, 3.9, 0.5, 0.7], [-1.1, 4.1, -0.8, 0.72], [0.2, 5.6, 0.2, 0.66]].forEach(function (c, i) {
        instance('crown', crossGeo(3, 4.6, 4.2, -2.1), M('foliage'), x + c[0] * s, c[1] * s, z + c[2] * s, s * c[3], s * c[3], ry + i, true);
      });
    }
    if (collide !== false) solid(x - 0.32 * s, x + 0.32 * s, 0, 3.6 * s, z - 0.32 * s, z + 0.32 * s);
  }
  function palm(x, z) {
    var h = range(5.2, 6.8);
    instance('trunk', trunkGeo(), M('bark', 0xc9a87c), x, 0, z, 0.75, h, 0, true);
    for (var i = 0; i < 8; i++) {
      var g = geos.frond || (geos.frond = new T.PlaneGeometry(3.6, 1.5).translate(1.8, 0, 0).rotateX(-Math.PI / 2));
      var ry = i / 8 * 6.28 + range(-0.2, 0.2);
      var o = new T.Object3D();
      o.position.set(x, h, z); o.rotation.order = 'YZX'; o.rotation.set(0, ry, range(-0.35, 0.18)); o.updateMatrix();
      var id = 'frond|' + Math.floor((x + 208) / 52) + ':' + Math.floor((z + 208) / 52);
      (W.inst[id] || (W.inst[id] = { geo: g, mat: M('frond'), list: [], cast: true })).list.push(o.matrix.clone());
    }
    solid(x - 0.28, x + 0.28, 0, h, z - 0.28, z + 0.28);
    occupy(x, z, 1.2, 1.2);
  }
  function tuft(x, z, s, color) {
    instance('tuft' + (color || ''), crossGeo(3, 1.1, 0.7, 0), color ? mat('tuft#' + color, { tex: 'tuft', cut: true, color: color }) : M('tuft'), x, 0, z, s, s * range(0.7, 1.3), range(0, 6.28), false);
  }
  function rock(x, z, r, collide) {
    var g = new T.IcosahedronGeometry(1, 2), p = g.attributes.position;
    var a = range(0, 9), b = range(0, 9);
    for (var i = 0; i < p.count; i++) {
      var vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      var k = 1 + 0.22 * Math.sin(vx * 3 + a) * Math.cos(vz * 2.6 + b) + 0.12 * Math.sin(vy * 5 + a);
      p.setXYZ(i, vx * k, vy * k, vz * k);
    }
    g.computeVertexNormals();
    var o = mesh(g, M('rock'), x, r * 0.35, z, { ry: range(0, 6.28) });
    o.scale.set(r, r * 0.75, r);
    if (collide !== false) solid(x - r * 0.82, x + r * 0.82, 0, r * 1.0, z - r * 0.82, z + r * 0.82);
  }
  function scatter(count, w, d, margin, fn) {
    var placed = 0;
    for (var i = 0; i < count * 14 && placed < count; i++) {
      var x = range(-ARENA + 4, ARENA - 4), z = range(2, 80);
      /* rotas principais sempre desimpedidas */
      if (Math.abs(x) < 4.5 || z < 4.5 || !isFree(x, z, w, d, margin)) continue;
      occupy(x, z, w, d);
      fn(x, z, placed); fn(-x, -z, placed);
      placed++;
    }
  }
  function water(x, z, w, d) {
    floor(x, z, w, d, M('water'), 0.045);
    W.water.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
  }
  function bridge(x, z, w, d) {
    box(x, 0.17, z, w, 0.34, d, M('planks'), { walk: true });
    [-1, 1].forEach(function (s) {
      for (var u = -d / 2 + 0.2; u <= d / 2; u += 2) deco(x + s * (w / 2 - 0.1), 0.75, z + u, 0.14, 0.85, 0.14, M('wood'));
      deco(x + s * (w / 2 - 0.1), 1.2, z, 0.12, 0.12, d, M('wood'));
    });
  }

  /* ---------- muralha e horizonte ---------- */
  function perimeter(m, h) {
    var L = ARENA * 2 + 2;
    box(0, h / 2, -ARENA - 0.6, L, h, 1.2, m); box(0, h / 2, ARENA + 0.6, L, h, 1.2, m);
    box(-ARENA - 0.6, h / 2, 0, 1.2, h, L, m); box(ARENA + 0.6, h / 2, 0, 1.2, h, L, m);
    for (var u = -ARENA; u <= ARENA; u += 13) {
      [[u, -ARENA], [u, ARENA], [-ARENA, u], [ARENA, u]].forEach(function (p) {
        deco(p[0], h / 2 + 0.4, p[1], 2.2, h + 0.8, 2.2, m);
      });
    }
  }
  function mountains(color, n, base, high) {
    var m = M('rock', color);
    for (var i = 0; i < n; i++) {
      var a = i / n * 6.28 + range(-0.05, 0.05), r = base + range(0, 40), hh = range(high * 0.5, high);
      var g = new T.ConeGeometry(range(30, 55), hh, 11, 4), p = g.attributes.position;
      for (var k = 0; k < p.count; k++) {
        var f = 1 + 0.25 * Math.sin(p.getX(k) * 0.21 + i) * Math.cos(p.getZ(k) * 0.17 + i * 2);
        if (p.getY(k) < hh / 2 - 0.1) { p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * f); p.setY(k, p.getY(k) + (f - 1) * 5); }
      }
      g.computeVertexNormals();
      mesh(g, m, Math.cos(a) * r, hh / 2 - 3, Math.sin(a) * r, { cast: false });
    }
  }
  function towerOutside(x, z, w, h, color) {
    deco(x, h / 2, z, w, h, w, M('glass'), { cast: false });
    for (var y = 3; y < h; y += 3.4) deco(x, y, z, w + 0.2, 0.22, w + 0.2, M('concrete', color), { cast: false });
  }

  /* duas metades espelhadas: fn recebe (s, p) onde p(x,z) já vem transformado */
  function halves(fn) {
    [1, -1].forEach(function (s) {
      fn({
        s: s,
        x: function (v) { return v * s; }, z: function (v) { return v * s; },
        side: function (k) { return k ? (s > 0 ? k : OPP[k]) : k; }
      });
    });
  }
  function houses(list, style) {
    halves(function (H) {
      list.forEach(function (r, i) {
        var o = style(i);
        o.doors = r[4].split('').map(H.side);
        o.stairs = H.side(r[5] || null);
        if (r[6]) o.h = r[6];
        o.dir = H.s;
        house(H.x(r[0]), H.z(r[1]), r[2], r[3], o);
      });
    });
  }
  function siteCover(style) {
    ['A', 'B'].forEach(function (n) {
      var s = SITES[n], k = n === 'A' ? 1 : -1;
      style(s.x, s.z, k);
      W.pois.push({ x: s.x, z: s.z, kind: 'site' });
      [[6, 6], [-6, -6], [6, -6], [-6, 6]].forEach(function (p) { W.pois.push({ x: s.x + p[0], z: s.z + p[1], kind: 'site' }); });
    });
  }

  /* [x, z, largura, fundo, portas, escada] — metade norte */
  var TOWN = [
    [-21, 19, 12, 10, 'NS', 'E'], [21, 20, 11, 11, 'EW', 'N'], [-40, 25, 12, 10, 'NS', 'W'],
    [41, 23, 12, 10, 'SN', 'E'], [-64, 21, 14, 9, 'SN', ''], [65, 21, 12, 10, 'WE', 'N'],
    [-81, 9, 10, 10, 'EN', ''], [82, 14, 10, 12, 'WS', ''], [-22, 45, 14, 10, 'EW', 'S'],
    [17, 47, 12, 10, 'NS', 'E'], [-48, 46, 12, 12, 'ES', 'N'], [45, 50, 14, 10, 'SW', 'W'],
    [-74, 49, 12, 10, 'NS', 'E'], [72, 56, 12, 10, 'WN', 'S'], [-33, 68, 12, 9, 'EW', ''],
    [33, 67, 12, 9, 'WE', 'N'], [-61, 70, 10, 10, 'SE', ''], [62, 75, 10, 10, 'SW', ''],
    [0, 61, 13, 9, 'EW', 'N']
  ];

  /* ================= AL-HAJAR: aldeia de barro, telhados ligados, bazar ================= */
  function alhajar() {
    floor(0, 0, 640, 640, M('sand'), -0.02);
    floor(0, 0, 12, 180, M('dirt', 0xe6cfa6), 0.012); floor(0, 0, 196, 11, M('dirt', 0xe6cfa6), 0.014);
    floor(SITES.A.x, 0, 24, 24, M('cobble'), 0.022); floor(SITES.B.x, 0, 24, 24, M('cobble'), 0.022);
    floor(0, 0, 30, 30, M('cobble'), 0.02);
    var walls = [M('mud'), M('lime'), M('plaster'), M('mud', 0xe8cfa8)];
    perimeter(M('mud', 0xd9b98c), 7);
    /* praça central: dois mirantes de pedra e o poço */
    halves(function (H) {
      deck(H.x(11), H.z(0), 4, 8, 2.9, M('lime'), { ends: [H.s], post: M('stone') });
      tunnel('x', 0, H.z(33), 26, { wall: M('mud'), trim: M('wood'), side: true });
      tunnel('z', H.x(-91), H.z(36), 26, { wall: M('stone'), width: 4 });
      tunnel('x', H.x(62), H.z(38), 22, { wall: M('mud', 0xd8bc92) });
    });
    cyl(0, 0.5, 0, 1.7, 1.9, 1.0, M('stone'), 14);
    cyl(0, 1.02, 0, 1.4, 1.4, 0.06, M('water'), 14, { collide: false });
    occupy(0, 0, 5, 5);
    houses(TOWN, function (i) { return { wall: walls[i % 4], roof: M('plaster', 0xd2b78e) }; });
    /* passarelas de madeira entre telhados (dá para atravessar por cima) */
    halves(function (H) {
      box(H.x(-30.5), 3.84, H.z(21), 7.4, 0.22, 1.8, M('planks'), {});
      box(H.x(30.7), 3.84, H.z(21.5), 9, 0.22, 1.8, M('planks'), {});
    });
    siteCover(function (x, z, k) {
      crate(x - 4 * k, z + 3 * k, 1.3); crate(x - 4 * k, z + 1.6 * k, 1.3); crate(x - 4 * k, z + 2.3 * k, 1.1, 1.3);
      lowWall(x + 5 * k, z - 3 * k, 5, false, M('mud'));
      sandbags(x, z - 7 * k, true);
      barrel(x + 6 * k, z + 6 * k, 0x8a5a34); barrel(x + 6.9 * k, z + 5.4 * k, 0x5c6242);
    });
    halves(function (H) {
      [[-9, 12, 0xa8542f], [10, 26, 0x3e6b6b], [-12, 55, 0x8a3b3b], [54, 9, 0xb8862f]].forEach(function (s) {
        if (isFree(H.x(s[0]), H.z(s[1]), 3.6, 3, 0.5)) stall(H.x(s[0]), H.z(s[1]), s[2]);
      });
    });
    scatter(18, 3, 3, 2.4, function (x, z, i) {
      var p = i % 4;
      if (p === 0) { crate(x, z, 1.25); crate(x + 1.3 * Math.sign(x), z, 0.95); }
      else if (p === 1) lowWall(x, z, 3, i % 8 < 4, M('mud'));
      else if (p === 2) { barrel(x, z, 0x8a5a34); barrel(x + 0.9, z + 0.3, 0x3e5a6b); }
      else sandbags(x, z, true);
    });
    scatter(22, 1.4, 1.4, 2.2, function (x, z) { palm(x, z); });
    for (var i = 0; i < 900; i++) tuft(range(-ARENA, ARENA), range(-ARENA, ARENA), range(0.35, 0.8), 0xd8c88a);
    mountains(0xc9a878, 26, 185, 55);
  }

  /* ================= DUBAI: canal, passarela, torres, contêineres e metrô ================= */
  function dubai() {
    floor(0, 0, 640, 640, M('sand', 0xe9dcc0), -0.03);
    floor(0, 0, 208, 208, M('concrete', 0xc4c8c8), 0.0);
    floor(0, 0, 14, 208, M('asphalt'), 0.016); floor(0, 55, 208, 9, M('asphalt'), 0.018); floor(0, -55, 208, 9, M('asphalt'), 0.018);
    for (var u = -96; u <= 96; u += 8) { deco(0, 0.022, u, 0.25, 0.008, 3.4, M('paint', 0xe8e4d0)); }
    /* canal com três pontes (dá para vadear, mas devagar) */
    water(0, 0, 92, 9);
    [-30, 0, 30].forEach(function (x) { bridge(x, 0, 6.4, 11); });
    halves(function (H) {
      lowWall(H.x(-16), H.z(5.2), 14, true, M('concrete'));
      lowWall(H.x(19), H.z(5.2), 12, true, M('concrete'));
    });
    perimeter(M('concrete', 0xd8dde0), 5);
    /* passarela elevada sobre o canal */
    deck(-13, 0, 3.6, 17, 3.4, M('metal', 0xbfc6cc), { post: M('iron') });
    var walls = [M('stucco', 0xf1e7d4), M('stucco'), M('concrete', 0xdfe6ea), M('stucco', 0xc9dbe4)];
    houses(TOWN, function (i) {
      return { wall: walls[i % 4], floor: M('stucco', 0xc9ced0), trim: M('iron'), base: M('concrete', 0x8a9096), stairMat: M('concrete'), roof: M('concrete', 0xb4bcc2), h: i % 3 === 0 ? 4.2 : 3.7 };
    });
    halves(function (H) {
      tunnel('x', 0, H.z(34), 24, { wall: M('metal', 0x9aa6b0), roof: M('concrete'), trim: M('iron'), side: true });
      tunnel('z', H.x(-91), H.z(36), 30, { wall: M('concrete'), trim: M('iron'), width: 4 });
      container(H.x(56), H.z(36), true, 0x9a3b2c); container(H.x(72), H.z(38), true, 0x2f5f8a);
      container(H.x(-12), H.z(73), false, 0x4a7a4a); container(H.x(52), H.z(68), false, 0xc08a2a);
      container(H.x(-52), H.z(16), false, 0x2f6b6b);
    });
    siteCover(function (x, z, k) {
      car(x - 4 * k, z + 4 * k, true, 0xd8d5ca);
      lowWall(x + 5 * k, z - 2 * k, 5, false, M('concrete'));
      crate(x + 1 * k, z - 6 * k, 1.3); crate(x + 2.4 * k, z - 6 * k, 1.3);
      barrel(x - 6 * k, z - 4 * k, 0x2f5f8a); barrel(x - 6.9 * k, z - 3.3 * k, 0x2f5f8a);
    });
    halves(function (H) {
      car(H.x(-4.6), H.z(26), false, 0xb3232a); car(H.x(4.6), H.z(68), false, 0x1f3a5c);
      car(H.x(30), H.z(55), true, 0xd8b13a); car(H.x(-58), H.z(55), true, 0xf2f0ea);
    });
    scatter(12, 3, 3, 2.4, function (x, z, i) {
      if (i % 3 === 0) { box(x, 0.45, z, 3, 0.9, 1.2, M('concrete')); for (var k = -1; k <= 1; k++) tuft(x + k * 0.9, z, 0.9, 0x6f9a4a); }
      else if (i % 3 === 1) { crate(x, z, 1.3); crate(x, z + 1.35 * Math.sign(z), 1.0); }
      else lowWall(x, z, 3.2, i % 2 === 0, M('concrete'));
    });
    halves(function (H) {
      [15, 30, 46, 66].forEach(function (z) { if (isFree(H.x(8.6), H.z(z), 1, 1, 0.3)) palm(H.x(8.6), H.z(z)); });
    });
    for (var i = 0; i < 40; i++) {
      var a = i / 40 * 6.28, r = 135 + range(0, 45);
      towerOutside(Math.cos(a) * r, Math.sin(a) * r, range(11, 20), range(28, 85), 0xbfc6cc);
    }
    towerOutside(150, -150, 16, 170, 0xdfe6ea);
  }

  /* ================= QATAR: souq branco, forte com muralha e arcadas ================= */
  function qatar() {
    floor(0, 0, 640, 640, M('sand', 0xf2e2bd), -0.03);
    floor(0, 0, 208, 208, M('cobble', 0xf0e2c4), 0.0);
    floor(0, 0, 12, 208, M('white', 0xe8dcc0), 0.016); floor(0, 0, 208, 11, M('white', 0xe8dcc0), 0.018);
    var white = [M('white'), M('stucco'), M('white', 0xf3e2c2), M('stucco', 0xf6e8cc)];
    var teal = M('paint', 0x1f8a80);
    perimeter(M('white', 0xe9d9b8), 7);
    /* forte central: muralha com quatro portões e passeio em cima */
    halves(function (H) {
      wall('x', -15, -3.6, H.z(15), 3.4, 1.2, M('lime'));
      wall('x', 3.6, 15, H.z(15), 3.4, 1.2, M('lime'));
      wall('z', -14.4, -3.6, H.x(15), 3.4, 1.2, M('lime'));
      wall('z', 3.6, 14.4, H.x(15), 3.4, 1.2, M('lime'));
      stairs('x', H.x(-4.2), -H.s, H.z(13.5), 3.4, 1.6, M('stone'));
      W.pois.push({ x: H.x(-3), z: H.z(13.5), kind: 'stairs' });
      for (var u = -14; u <= 14; u += 2.8) { if (Math.abs(u) > 4) deco(u, 3.65, H.z(15.45), 1.3, 0.55, 0.3, M('lime')); }
    });
    occupy(0, 0, 34, 34);
    cyl(0, 0.45, 0, 2.6, 2.9, 0.9, M('white'), 16); cyl(0, 0.92, 0, 2.3, 2.3, 0.06, M('water'), 16, { collide: false });
    cyl(0, 1.7, 0, 0.25, 0.4, 1.8, M('white'), 10);
    var town = TOWN.map(function (r) { return r.slice(); });
    town[0][0] = -25; town[1][0] = 23; // abre espaço em volta do forte
    houses(town, function (i) {
      return { wall: white[i % 4], trim: teal, base: M('lime'), floor: M('cobble', 0xe8ddc6), stairMat: M('white'), roof: M('stucco', 0xe6d8ba) };
    });
    /* cúpulas turquesa em alguns telhados */
    halves(function (H) {
      [[-64, 21], [-81, 9], [-33, 68], [62, 75]].forEach(function (p) {
        var geo = new T.SphereGeometry(3, 20, 12, 0, 6.28, 0, Math.PI / 2);
        mesh(geo, teal, H.x(p[0]), 3.96, H.z(p[1]));
        solid(H.x(p[0]) - 2.4, H.x(p[0]) + 2.4, 3.96, 6.4, H.z(p[1]) - 2.4, H.z(p[1]) + 2.4);
        cyl(H.x(p[0]), 7.3, H.z(p[1]), 0.05, 0.1, 0.9, M('paint', 0xc99a50), 8, { collide: false });
      });
      /* arcadas do souq */
      [[0, 34], [-54, 33], [55, 35]].forEach(function (a) {
        var x = H.x(a[0]), z = H.z(a[1]);
        /* pilares fora do meio do vão: a rua continua livre */
        for (var i = -2; i <= 1; i++) {
          [-2.6, 2.6].forEach(function (s) { box(x + i * 5 + 2.5, 1.7, z + s, 0.7, 3.4, 0.7, M('white')); });
          if (i < 1) {
            var arc = new T.TorusGeometry(2.15, 0.22, 8, 16, Math.PI);
            mesh(arc, teal, x + i * 5 + 5, 2.2, z - 2.6); mesh(arc.clone(), teal, x + i * 5 + 5, 2.2, z + 2.6);
          }
        }
        box(x, 4.55, z, 21, 0.3, 6.2, M('white'));
        occupy(x, z, 22, 7);
        W.rects.push({ x: x, z: z, w: 21, d: 6 });
        W.pois.push({ x: x, z: z, kind: 'tunnel' });
        lamp(x - 5, 3.9, z, 9); lamp(x + 5, 3.9, z, 9);
      });
      tunnel('z', H.x(-91), H.z(36), 28, { wall: M('white'), trim: teal, width: 4 });
      cyl(H.x(92), 11, H.z(48), 1.4, 1.9, 22, M('white'), 12);
      cyl(H.x(92), 22.6, H.z(48), 2.4, 2.0, 1.2, teal, 12, { collide: false });
      cyl(H.x(92), 25, H.z(48), 0.1, 1.3, 4, teal, 12, { collide: false });
      occupy(H.x(92), H.z(48), 5, 5);
    });
    siteCover(function (x, z, k) {
      lowWall(x - 5 * k, z + 3 * k, 5, false, M('white'));
      lowWall(x + 3 * k, z - 6 * k, 5, true, M('white'));
      crate(x + 5 * k, z + 4 * k, 1.3); crate(x + 5 * k, z + 2.6 * k, 1.3); crate(x + 5 * k, z + 3.3 * k, 1.0, 1.3);
      cyl(x, 0.6, z + 7 * k, 1.0, 0.8, 1.2, M('lime'), 12);
    });
    halves(function (H) {
      [[-9, 24, 0x8a3b3b], [10, 58, 0x2f6b6b], [-12, 79, 0xb8862f], [52, 10, 0xa8542f], [-52, 62, 0x5c6242]].forEach(function (s) {
        if (isFree(H.x(s[0]), H.z(s[1]), 3.6, 3, 0.5)) stall(H.x(s[0]), H.z(s[1]), s[2]);
      });
    });
    scatter(14, 3, 3, 2.4, function (x, z, i) {
      if (i % 3 === 0) { cyl(x, 0.5, z, 0.9, 0.65, 1.0, M('lime'), 12); tuft(x, z, 1, 0x6f9a4a); }
      else if (i % 3 === 1) { barrel(x, z, 0x7a5a34); barrel(x + 0.9, z + 0.2, 0x7a5a34); }
      else lowWall(x, z, 3, i % 2 === 0, M('white'));
    });
    scatter(20, 1.4, 1.4, 2.2, function (x, z) { palm(x, z); });
    floor(175, 0, 90, 420, M('water'), 0.02);
    for (var i = 0; i < 24; i++) {
      var a = i / 24 * 4.2 + 1.1, r = 140 + range(0, 40);
      towerOutside(Math.cos(a) * r, Math.sin(a) * r, range(10, 18), range(24, 70), 0xe8dcc0);
    }
  }

  /* ================= FLORESTA: mata fechada, dois rios, cabanas, torres e cavernas ================= */
  function riverZ(x) { return 31 + 5 * Math.sin(x / 23) + 2 * Math.sin(x / 9); }
  function floresta() {
    floor(0, 0, 640, 640, M('grass'), -0.02);
    var path = M('dirt', 0xd8c6a0);
    floor(0, 0, 8, 196, path, 0.012); floor(0, 0, 196, 7, path, 0.014);
    floor(SITES.A.x, 0, 22, 22, M('dirt', 0xc9b48e), 0.018); floor(SITES.B.x, 0, 22, 22, M('dirt', 0xc9b48e), 0.018);
    floor(0, 0, 26, 26, M('cobble', 0xb7b39c), 0.02);
    halves(function (H) {
      floor(H.x(-60), H.z(45), 4.5, 90, path, 0.016); floor(H.x(56), H.z(45), 4.5, 90, path, 0.016);
      for (var x = -ARENA; x < ARENA; x += 4) {
        var zz = riverZ(x + 2);
        water(H.x(x + 2), H.z(zz), 4.05, 8);
        occupy(H.x(x + 2), H.z(zz), 4, 11);
        if (Math.abs(x % 16) === 0 && rnd() < 0.8) rock(H.x(x + 2), H.z(zz + 5.2), range(0.5, 0.9));
      }
      [-60, 0, 56].forEach(function (bx) { bridge(H.x(bx), H.z(riverZ(bx)), 4.4, 12); });
    });
    /* clareira central: ruínas com passarela */
    halves(function (H) {
      wall('x', -12, -3.5, H.z(11), 2.6, 0.9, M('stone'), [{ at: -7.5, w: 1.8, y0: 1.1, y1: 2.0 }]);
      wall('x', 3.5, 12, H.z(11), 1.4, 0.9, M('stone'));
      wall('z', 3.5, 11, H.x(12), 2.0, 0.9, M('stone'));
      cyl(H.x(6), 1.7, H.z(6), 0.55, 0.65, 3.4, M('stone'), 10);
    });
    occupy(0, 0, 28, 28);
    /* cabanas de madeira: duas portas, algumas com escada para o telhado */
    var cabins = [
      [-22, 19, 10, 9, 'EW', 'N'], [22, 17, 10, 9, 'NS', 'E'], [-42, 15, 9, 9, 'SE', ''],
      [42, 17, 10, 8, 'WN', ''], [-64, 18, 12, 8, 'SW', ''], [72, 16, 10, 9, 'WS', 'N'],
      [-24, 52, 11, 9, 'NS', 'E'], [24, 55, 10, 9, 'EW', 'S'], [-78, 58, 10, 9, 'EN', ''],
      [76, 62, 10, 10, 'WS', ''], [-44, 72, 10, 9, 'SE', ''], [40, 74, 11, 8, 'WE', 'S']
    ];
    houses(cabins, function (i) {
      return { wall: i % 2 ? M('planks', 0xc9a37a) : M('planks'), trim: M('wood'), roof: M('wood'), floor: M('planks', 0xb8a080), stairMat: M('planks'), h: 3.5 };
    });
    halves(function (H) {
      /* torres de vigia */
      [[-12, 44], [52, 46], [-82, 18]].forEach(function (t) {
        deck(H.x(t[0]), H.z(t[1]), 4.6, 4.6, 4.2, M('planks'), { post: M('wood'), ends: [1 * H.s] });
      });
      /* cavernas de pedra */
      tunnel('x', H.x(-58), H.z(52), 22, { wall: M('rock'), width: 4.4 });
      tunnel('z', H.x(88), H.z(40), 26, { wall: M('rock'), width: 4 });
      tunnel('x', H.x(14), H.z(70), 18, { wall: M('rock'), width: 4.4, side: true });
      [[-58, 52], [88, 40], [14, 70]].forEach(function (c) {
        for (var i = 0; i < 10; i++) rock(H.x(c[0] + range(-9, 9)), H.z(c[1] + range(-2.5, 2.5)), range(0.8, 1.7), false);
      });
    });
    siteCover(function (x, z, k) {
      lowWall(x - 5 * k, z - 3 * k, 5, false, M('stone'));
      rock(x + 4 * k, z + 5 * k, 1.5); rock(x + 5.6 * k, z + 3.6 * k, 0.9);
      crate(x + 2 * k, z - 6 * k, 1.3); crate(x + 3.4 * k, z - 6 * k, 1.3);
      box(x - 1 * k, 0.45, z + 7 * k, 5, 0.9, 0.9, M('bark'));
    });
    /* troncos caídos e pedras */
    scatter(16, 4.6, 1.2, 2.2, function (x, z) {
      var g = new T.CylinderGeometry(0.46, 0.55, 4.6, 10);
      mesh(g, M('bark'), x, 0.48, z, { rz: Math.PI / 2 });
      solid(x - 2.3, x + 2.3, 0, 0.95, z - 0.48, z + 0.48);
    });
    scatter(34, 3, 3, 1.8, function (x, z) { rock(x, z, range(0.8, 1.7)); });
    /* árvores: copa alta, tronco sólido, sempre com folga para passar */
    scatter(330, 1.2, 1.2, 1.7, function (x, z, i) { tree(x, z, i % 3 === 0 ? 'oak' : 'pine'); });
    var i;
    for (i = 0; i < 2600; i++) {
      var tx = range(-ARENA, ARENA), tz = range(-ARENA, ARENA);
      if (Math.abs(tx) < 4.5 || Math.abs(tz) < 4) continue;
      var inHouse = W.rects.some(function (r) { return Math.abs(tx - r.x) < r.w / 2 + 0.3 && Math.abs(tz - r.z) < r.d / 2 + 0.3; });
      if (!inHouse) tuft(tx, tz, range(0.6, 1.25), i % 4 === 0 ? 0xbfd08a : 0x8fae62);
    }
    /* mata ao redor */
    for (i = 0; i < 700; i++) {
      var a = range(0, 6.28), r = range(ARENA + 5, ARENA + 75);
      var ox = Math.cos(a) * r * 1.2, oz = Math.sin(a) * r * 1.2;
      if (Math.max(Math.abs(ox), Math.abs(oz)) < ARENA + 3) continue;
      tree(ox, oz, i % 4 === 0 ? 'oak' : 'pine', false);
    }
    perimeter(M('rock'), 4);
    mountains(0x6f8a5a, 24, 215, 70);
  }

  var BUILDERS = { alhajar: alhajar, dubai: dubai, qatar: qatar, floresta: floresta };
  var SEEDS = { alhajar: 7771, dubai: 5552, qatar: 9991, floresta: 4343 };

  function flushInstances() {
    Object.keys(W.inst).forEach(function (k) {
      var b = W.inst[k];
      var im = new T.InstancedMesh(b.geo, b.mat, b.list.length);
      b.list.forEach(function (m, i) { im.setMatrixAt(i, m); });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.castShadow = !!b.cast; im.receiveShadow = false;
      im.userData.sharedGeo = true;
      W.g.add(im);
    });
  }

  window.TahaddiWorld = {
    ARENA: ARENA,
    SITES: SITES,
    SPAWN_ZONES: SPAWN_ZONES,
    build: function (mapId, ctx) {
      seed = SEEDS[mapId] || 1;
      geos = {};
      W = {
        g: ctx.group, push: ctx.push, rects: ctx.rects, pois: ctx.pois, used: [], water: [], inst: {},
        glow: mats.glow || (mats.glow = new T.MeshBasicMaterial({ color: 0xffd99a }))
      };
      /* avenida central, rota transversal e sites ficam reservados */
      (BUILDERS[mapId] || alhajar)();
      flushInstances();
      var result = { water: W.water };
      W = null;
      return result;
    },
    whenReady: function (fn) { if (!pending) fn(); else onLoaded = fn; }
  };
})();
