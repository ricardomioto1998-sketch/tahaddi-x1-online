/* TAHADDI — arsenal: armas 3D no formato das reais, braços/mãos em 1ª pessoa e desenhos (skins).
   Coordenadas: f = distância à frente (vira -z), y = altura, x = lado (+ direita). */
(function () {
  'use strict';
  var T = window.THREE;

  /* ---------- desenhos (skins) ---------- */
  var SKINS = [
    { id: 'padrao', name: 'Original de fábrica', price: 0 },
    { id: 'deserto', name: 'Camuflagem Deserto', price: 400, kind: 'camo', colors: ['#c2a878', '#9b7f52', '#6e5a3c', '#d9c79c'] },
    { id: 'selva', name: 'Camuflagem Selva', price: 400, kind: 'camo', colors: ['#4d5b32', '#2e3b22', '#6f6a3e', '#1d2417'] },
    { id: 'urbano', name: 'Urbano Digital', price: 600, kind: 'pixel', colors: ['#8b9096', '#585d63', '#2c2f33', '#b9bec4'] },
    { id: 'tigre', name: 'Tigre Laranja', price: 900, kind: 'stripe', colors: ['#e07a16', '#17120c'] },
    { id: 'carbono', name: 'Fibra de Carbono', price: 900, kind: 'carbon', colors: ['#15171a', '#353a40'] },
    { id: 'hexneon', name: 'Hexágono Neon', price: 1400, kind: 'hex', colors: ['#0c1016', '#19e6c4'] },
    { id: 'brasil', name: 'Brasil', price: 1400, kind: 'brasil', colors: ['#0f7a37', '#ffd21f', '#1c3f94'] },
    { id: 'dragao', name: 'Dragão Vermelho', price: 2200, kind: 'scale', colors: ['#7d0f14', '#e2362b', '#1a0406'] },
    { id: 'galaxia', name: 'Galáxia', price: 2600, kind: 'galaxy', colors: ['#120a2e', '#6a2fbf', '#2fa7e0'] },
    { id: 'ouro', name: 'Ouro Maciço', price: 4000, kind: 'gold', colors: ['#d8ab4a', '#fff0b8', '#8a6420'] }
  ];
  function skinById(id) { for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i]; return SKINS[0]; }

  function paintCanvas(sk) {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d'), col = sk.colors, s = 11 + sk.id.length * 97, i, j, k;
    function r() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    function wrap(fn, x, y) { for (var a = -256; a <= 256; a += 256) for (var b = -256; b <= 256; b += 256) fn(x + a, y + b); }
    g.fillStyle = col[0]; g.fillRect(0, 0, 256, 256);
    if (sk.kind === 'camo') {
      for (i = 0; i < 70; i++) (function () {
        var x = r() * 256, y = r() * 256, rad = 10 + r() * 26, color = col[1 + (i % (col.length - 1))], pts = [];
        for (j = 0; j < 9; j++) pts.push(rad * (0.5 + r() * 0.8));
        wrap(function (px, py) {
          g.fillStyle = color; g.beginPath();
          for (k = 0; k < 9; k++) { var an = k / 9 * 6.283; g.lineTo(px + Math.cos(an) * pts[k] * 1.5, py + Math.sin(an) * pts[k]); }
          g.fill();
        }, x, y);
      })();
    } else if (sk.kind === 'pixel') {
      for (i = 0; i < 520; i++) { g.fillStyle = col[1 + Math.floor(r() * 3)]; var q = 8; g.fillRect(Math.floor(r() * 32) * q, Math.floor(r() * 32) * q, q * (1 + Math.floor(r() * 3)), q); }
    } else if (sk.kind === 'stripe') {
      g.fillStyle = col[1];
      for (i = 0; i < 12; i++) {
        var x = i * 22 + r() * 8;
        g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 34, 90, x + 6, 160); g.quadraticCurveTo(x + 22, 90, x - 8, 0); g.fill();
        g.beginPath(); g.moveTo(x + 24, 256); g.quadraticCurveTo(x - 6, 190, x + 20, 120); g.quadraticCurveTo(x + 6, 190, x + 36, 256); g.fill();
      }
    } else if (sk.kind === 'carbon') {
      for (i = 0; i < 32; i++) for (j = 0; j < 32; j++) {
        var gr = (i + j) % 2 ? g.createLinearGradient(i * 8, j * 8, i * 8 + 8, j * 8) : g.createLinearGradient(i * 8, j * 8, i * 8, j * 8 + 8);
        gr.addColorStop(0, col[0]); gr.addColorStop(0.5, col[1]); gr.addColorStop(1, col[0]);
        g.fillStyle = gr; g.fillRect(i * 8, j * 8, 8, 8);
      }
    } else if (sk.kind === 'hex' || sk.kind === 'scale') {
      var R = 16;
      for (j = 0; j < 12; j++) for (i = 0; i < 10; i++) {
        var hx = i * R * 1.6 + (j % 2) * R * 0.8, hy = j * R * 1.4;
        g.beginPath();
        if (sk.kind === 'hex') { for (k = 0; k <= 6; k++) g.lineTo(hx + Math.cos(k * 1.047 + 0.52) * R * 0.85, hy + Math.sin(k * 1.047 + 0.52) * R * 0.85); g.strokeStyle = col[1]; g.globalAlpha = 0.25 + r() * 0.75; g.lineWidth = 2; g.stroke(); g.globalAlpha = 1; }
        else { g.arc(hx, hy, R, 0, Math.PI); g.fillStyle = col[r() < 0.5 ? 1 : 0]; g.fill(); g.strokeStyle = col[2]; g.lineWidth = 3; g.stroke(); }
      }
    } else if (sk.kind === 'brasil') {
      g.fillStyle = col[1]; g.beginPath(); g.moveTo(128, 30); g.lineTo(236, 128); g.lineTo(128, 226); g.lineTo(20, 128); g.fill();
      g.fillStyle = col[2]; g.beginPath(); g.arc(128, 128, 52, 0, 7); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 8; g.beginPath(); g.arc(100, 215, 100, -1.95, -0.9); g.stroke();
    } else if (sk.kind === 'galaxy') {
      for (i = 0; i < 40; i++) { var nx = r() * 256, ny = r() * 256, nr = 20 + r() * 60, cc = col[1 + (i % 2)]; wrap(function (px, py) { var rg = g.createRadialGradient(px, py, 0, px, py, nr); rg.addColorStop(0, cc + '66'); rg.addColorStop(1, cc + '00'); g.fillStyle = rg; g.fillRect(px - nr, py - nr, nr * 2, nr * 2); }, nx, ny); }
      g.fillStyle = '#fff'; for (i = 0; i < 260; i++) { var d = r() < 0.06 ? 2.5 : 1; g.fillRect(r() * 256, r() * 256, d, d); }
    } else if (sk.kind === 'gold') {
      for (i = 0; i < 256; i += 2) { g.fillStyle = col[r() < 0.5 ? 1 : 2]; g.globalAlpha = r() * 0.28; g.fillRect(0, i, 256, 2); }
      g.globalAlpha = 0.5; g.strokeStyle = col[2]; g.lineWidth = 2;
      for (i = 0; i < 9; i++) { var ex = r() * 256, ey = r() * 256; g.beginPath(); g.moveTo(ex, ey); g.bezierCurveTo(ex + 40, ey - 30, ex + 50, ey + 40, ex + 90, ey); g.stroke(); }
      g.globalAlpha = 1;
    }
    return c;
  }
  function woodCanvas(base, dark) {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d'), s = 31;
    function r() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 120; i++) {
      var y = r() * 256; g.strokeStyle = r() < 0.6 ? dark : '#c98d57'; g.globalAlpha = 0.12 + r() * 0.35; g.lineWidth = 1 + r() * 2.5;
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + (r() - 0.5) * 26, 170, y + (r() - 0.5) * 26, 256, y); g.stroke();
    }
    return c;
  }
  function tex(canvas, rep) {
    var t = new T.CanvasTexture(canvas);
    t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    t.repeat.set(rep, rep);
    return t;
  }

  var cache = {};
  function std(color, rough, metal, extra) {
    var o = { color: color, roughness: rough, metalness: metal };
    if (extra) for (var k in extra) o[k] = extra[k];
    return new T.MeshStandardMaterial(o);
  }
  function materials() {
    if (cache.base) return cache.base;
    var wood = tex(woodCanvas('#8a4a22', '#3c1c0a'), 1.6);
    cache.base = {
      metal: std(0x3a3f45, 0.36, 0.78, { emissive: 0x0e1013 }),
      steel: std(0x8d949c, 0.28, 0.88, { emissive: 0x15171a }),
      black: std(0x1b1d20, 0.55, 0.45, { emissive: 0x060607 }),
      poly: std(0x2a2d30, 0.82, 0.05, { emissive: 0x0a0b0c }),
      olive: std(0x55603a, 0.75, 0.08, { emissive: 0x0b0d07 }),
      tan: std(0xa48a5e, 0.78, 0.08),
      wood: std(0xffffff, 0.55, 0.05, { map: wood, emissive: 0x120804 }),
      gold: std(0xd2a94f, 0.3, 0.92, { emissive: 0x1c1405 }),
      brass: std(0xb8923f, 0.35, 0.85),
      glass: std(0x1b4a66, 0.08, 0.9, { emissive: 0x0d3550 }),
      mag: std(0x8a6a3a, 0.35, 0.2, { transparent: true, opacity: 0.82 }),
      blade: std(0xc9ced4, 0.22, 0.95, { emissive: 0x20242a }),
      glove: std(0x23211e, 0.88, 0.02, { emissive: 0x080706 }),
      pad: std(0x3a352c, 0.7, 0.05),
      red: new T.MeshBasicMaterial({ color: 0xff2a1f, fog: false, toneMapped: false })
    };
    return cache.base;
  }
  function skinMaterial(id) {
    var sk = skinById(id);
    if (sk.id === 'padrao') return null;
    var key = 'sk_' + sk.id;
    if (!cache[key]) {
      var gold = sk.kind === 'gold';
      cache[key] = std(0xffffff, gold ? 0.25 : 0.5, gold ? 0.9 : 0.25,
        { map: tex(paintCanvas(sk), 2.6), emissive: gold ? 0x2a1d05 : 0x111111 });
    }
    return cache[key];
  }

  /* ---------- construtor de peças ---------- */
  function Builder(lod) { this.parts = new Map(); this.lod = lod; }
  Builder.prototype.add = function (geo, mat) {
    if (geo.index) geo = geo.toNonIndexed();
    var list = this.parts.get(mat);
    if (!list) this.parts.set(mat, list = []);
    list.push(geo);
    return geo;
  };
  /* perfil lateral extrudado com quinas chanfradas: o formato real visto de lado */
  Builder.prototype.side = function (pts, width, mat, x, bevel, holes) {
    var b = bevel === undefined ? Math.min(0.009, width * 0.22) : bevel;
    var shape = new T.Shape();
    pts.forEach(function (p, i) {
      if (p.length === 4) shape.quadraticCurveTo(p[0], p[1], p[2], p[3]);
      else if (i) shape.lineTo(p[0], p[1]); else shape.moveTo(p[0], p[1]);
    });
    (holes || []).forEach(function (h) {
      var path = new T.Path();
      h.forEach(function (p, i) {
        if (p.length === 4) path.quadraticCurveTo(p[0], p[1], p[2], p[3]);
        else if (i) path.lineTo(p[0], p[1]); else path.moveTo(p[0], p[1]);
      });
      shape.holes.push(path);
    });
    var depth = Math.max(0.002, width - b * 2);
    var geo = new T.ExtrudeGeometry(shape, {
      depth: depth, curveSegments: this.lod ? 3 : 8, bevelEnabled: b > 0,
      bevelThickness: b, bevelSize: b * 0.8, bevelOffset: -b * 0.8, bevelSegments: this.lod ? 1 : 2
    });
    geo.translate(0, 0, -depth / 2);
    geo.rotateY(Math.PI / 2);
    if (x) geo.translate(x, 0, 0);
    return this.add(geo, mat);
  };
  /* cano/tubo ao longo da arma */
  Builder.prototype.tube = function (r, f0, f1, y, mat, x, r2, seg) {
    var g = new T.CylinderGeometry(r2 === undefined ? r : r2, r, f1 - f0, seg || (this.lod ? 8 : 16));
    g.rotateX(-Math.PI / 2);
    g.translate(x || 0, y, -(f0 + f1) / 2);
    return this.add(g, mat);
  };
  Builder.prototype.box = function (w, h, len, x, y, f, mat, rx, rz) {
    var g = this.lod ? new T.BoxGeometry(w, h, len)
      : new T.RoundedBoxGeometry(w, h, len, 2, Math.min(w, h, len) * 0.25);
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, -f);
    return this.add(g, mat);
  };
  /* pino/parafuso atravessado */
  Builder.prototype.pin = function (r, width, y, f, mat) {
    if (this.lod) return;
    var g = new T.CylinderGeometry(r, r, width, 10);
    g.rotateZ(Math.PI / 2); g.translate(0, y, -f);
    this.add(g, mat);
  };
  Builder.prototype.ring = function (r, t, y, f, mat) {
    var g = new T.TorusGeometry(r, t, this.lod ? 6 : 10, this.lod ? 14 : 30);
    g.translate(0, y, -f);
    return this.add(g, mat);
  };
  Builder.prototype.limb = function (a, b, r1, r2, mat) {
    var A = new T.Vector3(a[0], a[1], -a[2]), B = new T.Vector3(b[0], b[1], -b[2]);
    var d = B.clone().sub(A), len = d.length();
    var g = new T.CylinderGeometry(r2, r1, len, this.lod ? 8 : 16, 1);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()));
    var m = A.add(B).multiplyScalar(0.5);
    g.translate(m.x, m.y, m.z);
    return this.add(g, mat);
  };
  Builder.prototype.ball = function (r, p, mat, sx, sy, sz) {
    var g = new T.SphereGeometry(r, this.lod ? 8 : 14, this.lod ? 6 : 10);
    g.scale(sx || 1, sy || 1, sz || 1);
    g.translate(p[0], p[1], -p[2]);
    return this.add(g, mat);
  };
  /* dedo: tubo curvo com ponta arredondada */
  Builder.prototype.finger = function (pts, r, mat) {
    var v = pts.map(function (p) { return new T.Vector3(p[0], p[1], -p[2]); });
    this.add(new T.TubeGeometry(new T.CatmullRomCurve3(v), 12, r, 8, false), mat);
    this.ball(r, pts[pts.length - 1], mat);
    this.ball(r * 1.05, pts[0], mat);
  };
  Builder.prototype.build = function () {
    var group = new T.Group();
    this.parts.forEach(function (list, mat) {
      list.forEach(function (g) {
        Object.keys(g.attributes).forEach(function (n) { if (n !== 'position' && n !== 'normal' && n !== 'uv') g.deleteAttribute(n); });
        g.clearGroups();
        /* UV em metros: o desenho fica contínuo entre as peças */
        var p = g.attributes.position, nr = g.attributes.normal, uv = g.attributes.uv;
        for (var i = 0; i < p.count; i++) {
          var ax = Math.abs(nr.getX(i)), ay = Math.abs(nr.getY(i)), az = Math.abs(nr.getZ(i));
          if (ay > ax && ay > az) uv.setXY(i, p.getZ(i), p.getX(i));
          else if (az > ax) uv.setXY(i, p.getX(i), p.getY(i));
          else uv.setXY(i, p.getZ(i), p.getY(i));
        }
      });
      var geo = T.BufferGeometryUtils.mergeGeometries(list, false);
      list.forEach(function (g) { g.dispose(); });
      if (geo) { var mesh = new T.Mesh(geo, mat); group.add(mesh); }
    });
    return group;
  };

  /* ---------- peças comuns ---------- */
  function triggerGuard(b, f, y, m) {
    b.side([[f - 0.055, y], [f + 0.05, y], [f + 0.05, y - 0.012], [f + 0.035, y - 0.052], [f - 0.045, y - 0.055]], 0.012, m.metal, 0, 0.002,
      [[[f - 0.044, y - 0.006], [f + 0.038, y - 0.006], [f + 0.027, y - 0.044], [f - 0.038, y - 0.047]]]);
    b.side([[f - 0.006, y], [f + 0.006, y], [f - 0.002, y - 0.022, f - 0.012, y - 0.034], [f - 0.018, y - 0.03], [f - 0.006, y - 0.02, f - 0.006, y]], 0.008, m.black, 0, 0.001);
  }
  function grip(b, f, y, h, lean, w, mat) {
    b.side([[f + 0.028, y], [f + 0.012 - lean * 0.45, y - h * 0.45], [f - lean + 0.018, y - h],
      [f - lean - 0.052, y - h + 0.006], [f - lean * 0.45 - 0.05, y - h * 0.45, f - 0.036, y - 0.012], [f - 0.05, y + 0.004]], w, mat, 0, 0.012);
  }
  function rail(b, f0, f1, y, mat) {
    b.box(0.03, 0.01, f1 - f0, 0, y, (f0 + f1) / 2, mat);
    if (b.lod) return;
    for (var f = f0 + 0.008; f < f1 - 0.006; f += 0.022) b.box(0.038, 0.009, 0.011, 0, y + 0.008, f, mat);
  }
  function reddot(b, m, y, f) {
    b.box(0.044, 0.016, 0.08, 0, y - 0.052, f, m.black);
    b.box(0.022, 0.02, 0.05, 0, y - 0.04, f, m.black);
    b.ring(0.036, 0.0065, y, f, m.black);
    b.ring(0.036, 0.004, y, f - 0.028, m.black);
    b.box(0.012, 0.016, 0.022, 0.043, y - 0.01, f - 0.012, m.metal);
    var d = new T.SphereGeometry(0.0028, 8, 6); d.translate(0, y, -f); b.add(d, m.red);
  }
  function scope(b, m, y, f0, f1, big) {
    var r = big ? 0.033 : 0.025;
    b.tube(r * 0.72, f0 + 0.04, f1 - 0.07, y, m.black);
    b.tube(r * 0.72, f1 - 0.07, f1 - 0.03, y, m.black, 0, r * 1.35);
    b.tube(r * 1.35, f1 - 0.03, f1 + 0.05, y, m.black);
    b.tube(r * 1.1, f0 - 0.04, f0 + 0.02, y, m.black, 0, r * 1.1);
    b.tube(r * 0.72, f0 + 0.02, f0 + 0.05, y, m.black, 0, r * 0.72);
    b.tube(r * 1.18, f1 + 0.049, f1 + 0.053, y, m.glass);
    b.tube(r * 0.9, f0 - 0.045, f0 - 0.041, y, m.glass);
    var fm = (f0 + f1) / 2;
    b.tube(0.012, fm - 0.016, fm + 0.016, y + r, m.metal);
    b.box(0.026, 0.02, 0.034, r, y, fm, m.metal);
    [f0 + 0.08, f1 - 0.1].forEach(function (f) {
      b.box(0.018, y - 0.045, 0.024, 0, (y + 0.045) / 2 - 0.004, f, m.metal);
      b.tube(r * 0.86, f - 0.012, f + 0.012, y, m.metal);
    });
  }

  /* ---------- as armas ---------- */
  /* cada função desenha a arma e devolve: boca do cano, altura da mira e onde vão as mãos */
  var W = {};
  W.ak = function (b, m, P) {
    var F = P.furn || m.wood, body = P.body || m.metal;
    b.side([[-0.13, 0.038], [0.27, 0.038], [0.27, -0.028], [0.17, -0.03], [0.16, -0.046], [-0.1, -0.046], [-0.13, -0.02]], 0.062, body);
    b.side([[-0.12, 0.036], [-0.11, 0.072, -0.04, 0.074], [0.17, 0.072], [0.19, 0.036]], 0.054, body, 0, 0.016); /* tampa */
    b.box(0.04, 0.03, 0.07, 0, 0.056, 0.225, m.metal);
    b.side([[0.27, 0.014], [0.47, 0.018], [0.485, -0.012], [0.45, -0.04], [0.33, -0.042, 0.27, -0.028]], 0.064, F, 0, 0.016); /* guarda-mão */
    b.side([[0.275, 0.032], [0.46, 0.032], [0.45, 0.068], [0.29, 0.07]], 0.046, F, 0, 0.014);
    b.tube(0.0135, 0.27, 0.8, 0.008, m.black);
    b.tube(0.012, 0.46, 0.62, 0.05, m.metal);
    b.side([[0.6, -0.004], [0.64, -0.004], [0.635, 0.066], [0.605, 0.062]], 0.026, m.metal);
    b.side([[0.74, -0.002], [0.79, -0.002], [0.772, 0.1], [0.758, 0.1]], 0.012, m.metal, 0, 0.002);
    b.box(0.032, 0.02, 0.012, 0, 0.09, 0.764, m.metal);
    b.tube(0.004, 0.48, 0.78, -0.018, m.steel);
    b.side([[0.8, 0.026], [0.87, 0.026], [0.86, -0.012], [0.8, -0.012]], 0.036, m.black, 0, 0.008);
    b.side([[-0.125, 0.03], [-0.2, 0.012], [-0.46, -0.012], [-0.47, -0.14], [-0.43, -0.135], [-0.24, -0.066, -0.13, -0.042]], 0.052, F, 0, 0.018); /* coronha */
    b.box(0.056, 0.135, 0.012, 0, -0.075, -0.47, m.black, -0.06);
    grip(b, -0.055, -0.044, 0.135, 0.06, 0.036, P.furn || m.wood);
    triggerGuard(b, 0.015, -0.044, m);
    b.side([[0.065, -0.038], [0.155, -0.038], [0.17, -0.15, 0.25, -0.27], [0.175, -0.31], [0.09, -0.19, 0.065, -0.038]], 0.036, P.mag || m.black, 0, 0.008); /* carregador curvo */
    b.side([[0.09, -0.06], [0.1, -0.06], [0.115, -0.165, 0.19, -0.275], [0.18, -0.28], [0.1, -0.17, 0.09, -0.06]], 0.044, P.mag || m.metal, 0, 0.002);
    b.box(0.006, 0.014, 0.15, 0.037, 0.0, -0.01, m.steel, -0.09); /* seletor */
    b.box(0.02, 0.016, 0.02, 0.045, 0.03, 0.12, m.steel); /* ferrolho */
    b.pin(0.007, 0.07, -0.02, 0.0, m.steel); b.pin(0.006, 0.07, -0.014, 0.1, m.steel);
    return { muzzle: [0, 0.008, -0.9], sightY: 0.15, optic: 0.05, right: [-0.078, -0.098], left: [0.38, -0.042] };
  };
  W.m4 = function (b, m, P) {
    var body = P.body || m.metal, furn = P.furn || m.poly;
    b.side([[-0.13, 0.052], [0.21, 0.052], [0.21, -0.004], [-0.1, -0.004], [-0.13, 0.02]], 0.056, body); /* receptor superior */
    b.side([[-0.11, -0.004], [0.17, -0.004], [0.175, -0.075], [0.075, -0.07], [0.06, -0.042], [-0.09, -0.046]], 0.052, body);
    rail(b, -0.12, 0.2, 0.056, m.black);
    b.tube(0.04, 0.21, 0.235, 0.016, m.black);
    b.side([[0.235, 0.05], [0.5, 0.05], [0.5, -0.022], [0.235, -0.022]], 0.066, furn, 0, 0.016); /* guarda-mão */
    rail(b, 0.24, 0.49, 0.056, m.black);
    if (!b.lod) for (var i = 0; i < 6; i++) { b.box(0.07, 0.012, 0.02, 0, 0.014, 0.27 + i * 0.04, m.black); b.box(0.02, 0.008, 0.016, 0, -0.026, 0.27 + i * 0.04, m.black); }
    b.tube(0.0135, 0.5, 0.74, 0.016, m.black);
    b.side([[0.54, 0.0], [0.62, 0.02], [0.575, 0.115], [0.562, 0.115]], 0.018, m.black, 0, 0.003, [[[0.562, 0.03], [0.595, 0.036], [0.571, 0.085]]]);
    b.tube(0.019, 0.74, 0.81, 0.016, m.metal);
    if (!b.lod) for (i = 0; i < 4; i++) b.box(0.044, 0.006, 0.008, 0, 0.016, 0.75 + i * 0.016, m.black);
    b.tube(0.022, -0.32, -0.13, 0.022, m.black); /* tubo da coronha */
    b.side([[-0.24, 0.05], [-0.45, 0.05], [-0.46, -0.11], [-0.41, -0.11], [-0.33, -0.02], [-0.24, -0.008]], 0.048, furn, 0, 0.012,
      [[[-0.31, 0.004], [-0.4, 0.004], [-0.4, -0.04]]]);
    b.box(0.054, 0.165, 0.014, 0, -0.03, -0.46, m.black);
    grip(b, -0.05, -0.044, 0.13, 0.055, 0.034, furn);
    triggerGuard(b, 0.015, -0.044, m);
    b.side([[0.085, -0.066], [0.163, -0.07], [0.172, -0.17, 0.2, -0.245], [0.125, -0.265], [0.095, -0.17, 0.085, -0.066]], 0.032, P.mag || m.black, 0, 0.006);
    b.box(0.05, 0.012, 0.03, 0, 0.042, -0.138, m.steel);
    b.box(0.006, 0.024, 0.05, 0.031, 0.022, 0.06, m.black);
    b.pin(0.006, 0.062, -0.022, -0.07, m.steel); b.pin(0.006, 0.062, -0.02, 0.15, m.steel);
    return { muzzle: [0, 0.016, -0.82], sightY: 0.15, optic: 0.02, right: [-0.074, -0.096], left: [0.37, -0.022] };
  };
  W.galil = function (b, m, P) {
    var body = P.body || m.black, furn = P.furn || m.wood;
    b.side([[-0.12, 0.042], [0.24, 0.042], [0.24, -0.03], [0.16, -0.03], [0.15, -0.048], [-0.1, -0.048], [-0.12, -0.02]], 0.062, body);
    b.side([[-0.11, 0.04], [-0.1, 0.068, -0.05, 0.07], [0.19, 0.068], [0.21, 0.04]], 0.052, body, 0, 0.014);
    b.side([[0.24, 0.02], [0.47, 0.02], [0.47, -0.044], [0.26, -0.048]], 0.07, furn, 0, 0.022);
    b.side([[0.25, 0.038], [0.45, 0.038], [0.44, 0.066], [0.26, 0.068]], 0.044, body, 0, 0.012);
    b.tube(0.014, 0.47, 0.76, 0.008, m.black);
    b.side([[0.56, -0.006], [0.6, -0.006], [0.598, 0.1], [0.575, 0.1]], 0.014, m.metal, 0, 0.003);
    b.ring(0.018, 0.004, 0.1, 0.585, m.metal);
    b.tube(0.022, 0.76, 0.83, 0.008, m.metal);
    b.side([[-0.12, 0.03], [-0.45, 0.0], [-0.47, -0.13], [-0.43, -0.13], [-0.12, -0.035]], 0.03, m.metal, 0, 0.008,
      [[[-0.16, 0.006], [-0.42, -0.016], [-0.43, -0.095], [-0.2, -0.026]]]);
    b.box(0.044, 0.145, 0.016, 0, -0.064, -0.462, m.black);
    grip(b, -0.055, -0.046, 0.135, 0.06, 0.036, P.furn || m.black);
    triggerGuard(b, 0.015, -0.046, m);
    b.side([[0.065, -0.04], [0.155, -0.04], [0.165, -0.14, 0.23, -0.25], [0.155, -0.285], [0.09, -0.17, 0.065, -0.04]], 0.038, P.mag || m.metal, 0, 0.008);
    b.side([[0.02, 0.07], [0.045, 0.07], [0.08, 0.1], [0.06, 0.1]], 0.012, m.metal, 0.02, 0.002);
    return { muzzle: [0, 0.008, -0.85], sightY: 0.15, optic: 0.05, right: [-0.078, -0.1], left: [0.37, -0.048] };
  };
  W.mp5 = function (b, m, P) {
    var body = P.body || m.black, furn = P.furn || m.poly;
    b.tube(0.033, -0.14, 0.22, 0.022, body);
    b.side([[-0.14, 0.02], [0.2, 0.02], [0.2, -0.026], [0.13, -0.028], [0.125, -0.052], [-0.09, -0.052], [-0.14, -0.02]], 0.052, body);
    b.tube(0.042, 0.22, 0.52, 0.012, m.metal); /* supressor integrado */
    b.tube(0.045, 0.22, 0.25, 0.012, m.black); b.tube(0.045, 0.49, 0.52, 0.012, m.black);
    b.side([[0.2, -0.006], [0.38, -0.006], [0.37, -0.058], [0.22, -0.05]], 0.07, furn, 0, 0.022);
    b.ring(0.024, 0.006, 0.086, 0.245, m.black);
    b.box(0.012, 0.04, 0.012, 0, 0.066, 0.245, m.black);
    b.tube(0.015, -0.11, -0.07, 0.066, m.black);
    b.box(0.01, 0.018, 0.012, -0.036, 0.052, 0.14, m.steel);
    b.box(0.012, 0.016, 0.24, 0.026, 0.0, -0.25, m.metal); b.box(0.012, 0.016, 0.24, -0.026, 0.0, -0.25, m.metal); /* coronha retrátil */
    b.side([[-0.34, 0.035], [-0.385, 0.035], [-0.39, -0.1], [-0.355, -0.1]], 0.06, furn, 0, 0.012);
    grip(b, -0.052, -0.05, 0.125, 0.05, 0.036, furn);
    triggerGuard(b, 0.012, -0.05, m);
    b.side([[0.07, -0.046], [0.13, -0.046], [0.14, -0.16, 0.185, -0.28], [0.13, -0.3], [0.085, -0.17, 0.07, -0.046]], 0.028, P.mag || m.metal, 0, 0.005);
    b.pin(0.006, 0.058, -0.03, -0.08, m.steel); b.pin(0.006, 0.058, -0.02, 0.16, m.steel);
    return { muzzle: [0, 0.012, -0.55], sightY: 0.15, optic: 0.03, right: [-0.075, -0.1], left: [0.3, -0.055] };
  };
  W.p90 = function (b, m, P) {
    var body = P.body || m.olive;
    b.side([[-0.29, 0.038], [0.2, 0.038], [0.27, 0.02, 0.27, -0.03], [0.2, -0.052], [0.15, -0.16], [0.11, -0.163], [0.075, -0.075],
      [0.04, -0.06], [-0.02, -0.1, -0.025, -0.165], [-0.085, -0.168], [-0.1, -0.09, -0.16, -0.11], [-0.29, -0.115]], 0.074, body, 0, 0.022,
      [[[0.075, -0.035], [0.175, -0.04], [0.13, -0.125, 0.105, -0.11], [0.085, -0.06]]]);
    b.side([[-0.2, 0.04], [0.16, 0.04], [0.15, 0.074], [-0.19, 0.074]], 0.05, m.mag, 0, 0.012); /* carregador translúcido */
    if (!b.lod) for (var i = 0; i < 16; i++) b.tube(0.0055, -0.17 + i * 0.019, -0.162 + i * 0.019, 0.057, m.brass, 0.012);
    b.box(0.058, 0.056, 0.05, 0, 0.056, 0.185, body);
    rail(b, 0.11, 0.22, 0.09, m.black);
    b.tube(0.013, 0.25, 0.34, -0.004, m.black); b.tube(0.019, 0.33, 0.37, -0.004, m.metal);
    b.box(0.08, 0.1, 0.02, 0, -0.04, -0.3, m.black);
    b.pin(0.008, 0.08, -0.075, -0.19, m.black); b.pin(0.008, 0.08, 0.0, 0.2, m.black);
    return { muzzle: [0, -0.004, -0.38], sightY: 0.15, optic: 0.04, right: [-0.05, -0.11], left: [0.15, -0.115] };
  };
  function shotgunBase(b, m, P, auto) {
    var body = P.body || m.metal, furn = P.furn || (auto ? m.poly : m.wood);
    b.side([[-0.12, 0.05], [0.14, 0.05], [0.17, 0.03], [0.17, -0.042], [-0.09, -0.048], [-0.12, -0.02]], 0.058, body);
    b.tube(0.019, 0.17, 0.78, 0.03, m.black);
    b.tube(0.017, 0.17, auto ? 0.6 : 0.68, -0.012, m.metal);
    b.tube(0.022, auto ? 0.58 : 0.66, auto ? 0.62 : 0.7, -0.012, m.steel);
    b.box(0.022, 0.05, 0.022, 0, 0.01, auto ? 0.6 : 0.68, m.metal);
    b.ball(0.006, [0, 0.056, 0.765], m.gold);
    b.box(0.006, 0.025, 0.09, 0.03, 0.014, 0.02, m.steel);
    if (auto) {
      b.side([[0.19, 0.006], [0.45, 0.006], [0.44, -0.046], [0.2, -0.05]], 0.062, furn, 0, 0.02);
      if (!b.lod) for (var i = 0; i < 5; i++) b.box(0.066, 0.006, 0.014, 0, -0.022, 0.24 + i * 0.04, m.black);
      rail(b, -0.1, 0.14, 0.055, m.black);
      b.ring(0.017, 0.005, 0.088, -0.07, m.black);
      b.box(0.008, 0.038, 0.008, 0, 0.055, 0.75, m.black);
      grip(b, -0.052, -0.044, 0.13, 0.055, 0.036, furn);
      b.side([[-0.115, 0.032], [-0.45, 0.0], [-0.46, -0.13], [-0.42, -0.13], [-0.22, -0.055], [-0.11, -0.04]], 0.046, furn, 0, 0.016);
    } else {
      b.side([[0.24, 0.006], [0.45, 0.006], [0.46, -0.02], [0.44, -0.05], [0.25, -0.052], [0.23, -0.02]], 0.064, furn, 0, 0.022); /* bomba */
      if (!b.lod) for (var j = 0; j < 7; j++) b.box(0.068, 0.034, 0.008, 0, -0.022, 0.27 + j * 0.027, m.black);
      b.side([[-0.11, 0.028], [-0.2, -0.004], [-0.45, -0.014], [-0.46, -0.14], [-0.42, -0.14], [-0.2, -0.092], [-0.13, -0.1, -0.1, -0.13],
        [-0.055, -0.125], [-0.03, -0.044], [-0.09, -0.044]], 0.05, furn, 0, 0.018);
    }
    b.box(0.052, 0.13, 0.014, 0, -0.07, -0.462, m.black);
    triggerGuard(b, 0.02, -0.044, m);
    b.pin(0.006, 0.064, -0.02, -0.06, m.steel); b.pin(0.006, 0.064, -0.02, 0.1, m.steel);
    return { muzzle: [0, 0.03, -0.8], sightY: auto ? 0.088 : 0.058, right: [-0.074, -0.095], left: [0.34, -0.052] };
  }
  W.nova = function (b, m, P) { return shotgunBase(b, m, P, false); };
  W.xm = function (b, m, P) { return shotgunBase(b, m, P, true); };
  W.scout = function (b, m, P) {
    var body = P.body || m.tan;
    b.side([[0.3, -0.004], [0.28, -0.046], [0.06, -0.05], [-0.02, -0.052], [-0.05, -0.13], [-0.1, -0.135], [-0.14, -0.07, -0.2, -0.075],
      [-0.46, -0.13], [-0.47, -0.004], [-0.22, 0.004], [-0.12, -0.012], [-0.06, 0.006], [0.0, -0.002]], 0.05, body, 0, 0.018);
    b.box(0.052, 0.14, 0.016, 0, -0.068, -0.468, m.black);
    b.tube(0.026, -0.08, 0.2, 0.016, P.furn || m.metal);
    b.tube(0.012, 0.2, 0.84, 0.016, m.black, 0, 0.0095);
    b.tube(0.016, 0.82, 0.86, 0.016, m.metal);
    b.tube(0.007, -0.12, -0.06, 0.012, m.steel, 0.05);
    b.box(0.05, 0.012, 0.012, 0.035, 0.012, -0.06, m.steel); b.ball(0.015, [0.064, 0.006, -0.06], m.black);
    scope(b, m, 0.115, -0.08, 0.17, false);
    triggerGuard(b, 0.015, -0.05, m);
    b.side([[0.075, -0.045], [0.14, -0.045], [0.14, -0.14], [0.085, -0.14]], 0.034, m.black, 0, 0.006);
    return { muzzle: [0, 0.016, -0.88], sightY: 0.115, right: [-0.085, -0.092], left: [0.23, -0.047] };
  };
  W.awp = function (b, m, P) {
    var body = P.body || m.olive;
    b.side([[0.36, 0.006], [0.34, -0.05], [0.08, -0.06], [-0.02, -0.058], [-0.04, -0.15], [-0.1, -0.16], [-0.13, -0.1], [-0.3, -0.12],
      [-0.33, -0.155], [-0.5, -0.155], [-0.51, 0.03], [-0.46, 0.042], [-0.26, 0.04], [-0.2, 0.012], [-0.1, 0.012], [-0.06, 0.022], [0.34, 0.022]], 0.066, body, 0, 0.02,
      [[[-0.14, -0.024], [-0.28, -0.022], [-0.3, -0.08, -0.26, -0.082], [-0.15, -0.066, -0.125, -0.042]],
       [[-0.34, -0.06], [-0.46, -0.06], [-0.46, -0.115], [-0.36, -0.115]]]);
    b.box(0.066, 0.2, 0.022, 0, -0.06, -0.515, m.black);
    b.box(0.044, 0.026, 0.14, 0, 0.052, -0.34, m.black);
    b.tube(0.03, -0.1, 0.24, 0.035, P.furn || m.metal);
    b.tube(0.02, 0.24, 0.96, 0.028, m.black, 0, 0.0145);
    b.side([[0.96, 0.052], [1.06, 0.05], [1.06, 0.008], [0.96, 0.004]], 0.048, m.metal, 0, 0.009);
    b.box(0.056, 0.012, 0.018, 0, 0.028, 0.99, m.black); b.box(0.056, 0.012, 0.018, 0, 0.028, 1.03, m.black);
    b.tube(0.008, -0.13, -0.07, 0.02, m.steel, 0.062);
    b.box(0.056, 0.014, 0.014, 0.04, 0.026, -0.07, m.steel); b.ball(0.019, [0.076, 0.012, -0.085], m.black);
    scope(b, m, 0.13, -0.1, 0.2, true);
    triggerGuard(b, 0.015, -0.058, m);
    b.side([[0.075, -0.05], [0.175, -0.05], [0.17, -0.19], [0.085, -0.185]], 0.044, m.black, 0, 0.008);
    b.limb([-0.02, -0.052, 0.34], [-0.085, -0.19, 0.54], 0.01, 0.008, m.metal);
    b.limb([0.02, -0.052, 0.34], [0.085, -0.19, 0.54], 0.01, 0.008, m.metal);
    b.box(0.05, 0.022, 0.035, 0, -0.056, 0.34, m.black);
    return { muzzle: [0, 0.028, -1.08], sightY: 0.13, right: [-0.085, -0.11], left: [0.25, -0.058] };
  };
  function pistol(b, m, P, kind) {
    var slide = P.body || (kind === 'p250' ? m.steel : kind === 'deagle' ? m.steel : m.metal);
    var frame = P.furn || (kind === 'deagle' ? m.steel : kind === 'p250' ? m.tan : m.poly);
    var big = kind === 'deagle' ? 1 : 0, len = big ? 0.27 : kind === 'glock' ? 0.215 : 0.225, top = big ? 0.066 : 0.052, w = big ? 0.052 : 0.043;
    var f0 = -0.085, f1 = f0 + len;
    if (big) {
      b.side([[f0, 0.006], [f0, top - 0.012], [f0 + 0.02, top], [f0 + 0.11, top], [f0 + 0.11, top - 0.008], [f1 - 0.005, top - 0.008], [f1, top - 0.022], [f1, 0.006]], w, slide, 0, 0.012);
      b.box(0.018, 0.008, len - 0.13, 0, top - 0.002, f1 - (len - 0.13) / 2 - 0.006, m.metal);
    } else {
      b.side([[f0, 0.008], [f0, top - 0.004], [f0 + 0.008, top], [f1 - 0.014, top], [f1, top - 0.012], [f1, 0.008]], w, slide, 0, 0.009);
    }
    b.tube(0.01, f1 - 0.005, f1 + 0.008, big ? 0.036 : 0.03, m.black);
    if (!b.lod) for (var i = 0; i < 6; i++) b.box(w + 0.002, top - 0.018, 0.0045, 0, (top + 0.008) / 2, f0 + 0.014 + i * 0.009, m.black);
    b.box(0.002, 0.018, 0.045, w / 2, top - 0.014, 0.04, m.black);
    b.side([[f0 - 0.008, 0.01], [f1 - 0.012, 0.01], [f1 - 0.018, -0.018], [0.055, -0.022], [0.045, -0.04], [-0.04, -0.044], [f0 + 0.008, -0.016], [f0 - 0.012, -0.002]], w - 0.006, frame, 0, 0.008);
    grip(b, -0.036, -0.03, big ? 0.14 : 0.12, 0.036, big ? 0.04 : 0.034, frame);
    b.box(w - 0.004, 0.012, 0.062, 0, big ? -0.173 : -0.153, -0.088, m.black, -0.12);
    if (!b.lod) b.box((big ? 0.045 : 0.038), 0.07, 0.03, 0, -0.09, -0.078, m.black, 0.3);
    triggerGuard(b, 0.028, -0.026, m);
    b.box(0.006, 0.012, 0.014, -0.012, top + 0.006, f0 + 0.014, m.black); b.box(0.006, 0.012, 0.014, 0.012, top + 0.006, f0 + 0.014, m.black);
    b.box(0.006, 0.013, 0.012, 0, top + 0.006, f1 - 0.016, m.black);
    if (kind !== 'glock') b.side([[f0, 0.012], [f0 - 0.022, 0.034], [f0 - 0.012, 0.044], [f0 + 0.004, 0.03]], 0.014, m.black, 0, 0.003); /* cão */
    b.pin(0.0045, w, -0.008, 0.005, m.steel);
    var mz = f1 + 0.012;
    if (kind === 'usp') {
      b.tube(0.022, f1 + 0.006, f1 + 0.16, 0.03, m.black);
      b.tube(0.024, f1 + 0.006, f1 + 0.026, 0.03, m.metal);
      mz = f1 + 0.165;
    }
    if (big) b.box(w + 0.003, 0.006, 0.12, 0, 0.012, f1 - 0.08, m.gold);
    return { muzzle: [0, 0.033, -mz], sightY: top + 0.012, right: [-0.066, -0.082], left: null, pistol: true };
  }
  ['glock', 'usp', 'p250', 'deagle'].forEach(function (k) { W[k] = function (b, m, P) { return pistol(b, m, P, k); }; });
  W.knife = function (b, m, P) {
    var steel = P.body || m.blade;
    b.side([[0.07, -0.014], [0.07, 0.038], [0.27, 0.044], [0.31, 0.03], [0.385, 0.052], [0.33, -0.004, 0.25, -0.02]], 0.012, steel, 0, 0.0055);
    b.side([[0.09, 0.012], [0.26, 0.016], [0.26, 0.026], [0.09, 0.022]], 0.014, m.black, 0, 0.001);
    b.side([[0.052, -0.04], [0.074, -0.038], [0.072, 0.056], [0.056, 0.056]], 0.028, m.metal, 0, 0.005);
    b.side([[0.054, -0.018], [0.054, 0.026], [-0.09, 0.022], [-0.11, 0.008], [-0.1, -0.022], [-0.06, -0.018], [-0.02, -0.03, 0.02, -0.018]], 0.03, P.furn || m.poly, 0, 0.011);
    if (!b.lod) for (var i = 0; i < 5; i++) b.box(0.033, 0.046, 0.007, 0, 0.001, 0.03 - i * 0.022, m.black);
    b.tube(0.017, -0.126, -0.1, -0.004, m.metal);
    return { muzzle: [0, 0.04, -0.4], sightY: 0.04, right: [-0.015, 0.0], left: null, knife: true };
  };

  W.hand = function () { return { muzzle: [0, 0, 0], sightY: 0, right: [0, -0.02], left: null, knife: true }; };

  /* ---------- braços e mãos em 1ª pessoa ---------- */
  function arm(b, wrist, elbow, m, sleeve, skin, watch) {
    var mid = [wrist[0] + (elbow[0] - wrist[0]) * 0.22, wrist[1] + (elbow[1] - wrist[1]) * 0.22, wrist[2] + (elbow[2] - wrist[2]) * 0.22];
    b.limb(wrist, mid, 0.03, 0.037, skin);
    b.limb(mid, elbow, 0.048, 0.068, sleeve);
    b.ball(0.05, mid, sleeve);
    var cuff = [mid[0] + (elbow[0] - mid[0]) * 0.08, mid[1] + (elbow[1] - mid[1]) * 0.08, mid[2] + (elbow[2] - mid[2]) * 0.08];
    b.limb(mid, cuff, 0.053, 0.054, sleeve);
    b.limb(wrist, [wrist[0] + (elbow[0] - wrist[0]) * 0.07, wrist[1] + (elbow[1] - wrist[1]) * 0.07, wrist[2] + (elbow[2] - wrist[2]) * 0.07], 0.034, 0.036, m.glove);
    if (watch) {
      var a = [wrist[0] + (elbow[0] - wrist[0]) * 0.11, wrist[1] + (elbow[1] - wrist[1]) * 0.11, wrist[2] + (elbow[2] - wrist[2]) * 0.11];
      var c = [wrist[0] + (elbow[0] - wrist[0]) * 0.15, wrist[1] + (elbow[1] - wrist[1]) * 0.15, wrist[2] + (elbow[2] - wrist[2]) * 0.15];
      b.limb(a, c, 0.038, 0.038, m.black);
      b.ball(0.019, [a[0] - 0.006, a[1] + 0.034, a[2]], m.steel, 1, 0.45, 1);
    }
  }
  /* mão direita no cabo: palma atrás/ao lado, três dedos abraçando a frente, indicador no gatilho */
  function rightHand(b, m, f, y, sleeve, skin, knife) {
    var G = m.glove;
    b.ball(0.034, [0.022, y + 0.004, f - 0.012], G, 0.8, 1.35, 1.15);
    b.ball(0.028, [0.006, y + 0.012, f - 0.036], G, 1.1, 1.2, 0.9);
    for (var i = 0; i < 3; i++) {
      var yy = y + (knife ? 0 : -0.002) - i * 0.024, ff = f - i * 0.011;
      if (knife) { yy = y - 0.006; ff = f + 0.022 - i * 0.026; b.finger([[0.028, yy + 0.014, ff], [0.012, yy - 0.026, ff], [-0.022, yy - 0.012, ff], [-0.022, yy + 0.016, ff]], 0.0115, G); }
      else b.finger([[0.028, yy, ff - 0.004], [0.022, yy - 0.004, ff + 0.034], [-0.006, yy - 0.006, ff + 0.044], [-0.026, yy - 0.006, ff + 0.026]], 0.0118, G);
    }
    if (!knife) b.finger([[0.03, y + 0.03, f - 0.01], [0.031, y + 0.038, f + 0.035], [0.016, y + 0.038, f + 0.07], [0.0, y + 0.034, f + 0.085]], 0.0112, G);
    b.finger([[0.004, y + 0.042, f - 0.036], [-0.028, y + 0.034, f - 0.012], [-0.032, y + 0.028, f + 0.026]], 0.0135, G);
    b.box(0.006, 0.05, 0.035, 0.048, y - 0.002, f - 0.006, m.pad);
    arm(b, [0.03, y - 0.022, f - 0.052], [0.15, y - 0.2, f - 0.32], m, sleeve, skin, false);
  }
  /* mão esquerda por baixo do guarda-mão */
  function leftHand(b, m, f, y, sleeve, skin) {
    var G = m.glove;
    b.ball(0.036, [-0.014, y - 0.02, f - 0.004], G, 1.05, 0.7, 1.45);
    for (var i = 0; i < 4; i++) {
      var ff = f + 0.034 - i * 0.025;
      b.finger([[-0.006, y - 0.026, ff], [0.028, y - 0.02, ff + 0.002], [0.042, y + 0.008, ff + 0.003], [0.035, y + 0.032, ff + 0.003]], 0.0114, G);
    }
    b.finger([[-0.028, y - 0.016, f - 0.036], [-0.044, y + 0.012, f - 0.006], [-0.04, y + 0.03, f + 0.034]], 0.0136, G);
    b.box(0.035, 0.006, 0.055, -0.024, y - 0.043, f - 0.002, m.pad);
    arm(b, [-0.036, y - 0.04, f - 0.05], [-0.24, y - 0.24, f - 0.36], m, sleeve, skin, true);
  }
  /* mão de apoio da pistola: envolve a direita pela esquerda */
  function supportHand(b, m, f, y, sleeve, skin) {
    var G = m.glove;
    b.ball(0.033, [-0.028, y - 0.012, f - 0.006], G, 0.8, 1.35, 1.2);
    for (var i = 0; i < 4; i++) {
      var yy = y + 0.012 - i * 0.022, ff = f - i * 0.008;
      b.finger([[-0.032, yy - 0.012, ff - 0.006], [-0.022, yy - 0.014, ff + 0.038], [0.004, yy - 0.016, ff + 0.058], [0.028, yy - 0.014, ff + 0.04]], 0.0112, G);
    }
    b.finger([[-0.032, y + 0.026, f - 0.026], [-0.036, y + 0.032, f + 0.012], [-0.031, y + 0.032, f + 0.055]], 0.0128, G);
    arm(b, [-0.05, y - 0.042, f - 0.046], [-0.22, y - 0.23, f - 0.32], m, sleeve, skin, true);
  }

  /* opts: skin, arms, sleeve, skinMat, lod (modelo leve p/ mundo) */
  function build(id, opts) {
    opts = opts || {};
    var m = materials(), b = new Builder(!!opts.lod), paint = skinMaterial(opts.skin);
    var P = {};
    if (paint) {
      P.body = paint;
      if (opts.skin === 'ouro' || opts.skin === 'galaxia' || opts.skin === 'dragao' || opts.skin === 'brasil') P.furn = paint;
      if (opts.skin === 'ouro') P.mag = paint;
    }
    var info = (W[id] || W.ak)(b, m, P);
    var optic = info.optic !== undefined;
    if (optic) {
      reddot(b, m, 0.15, info.optic);
      /* suporte até a mira quando a arma é mais baixa */
      b.box(0.024, 0.036, 0.055, 0, 0.078, info.optic, m.black);
    }
    var gunGroup = b.build(), group = new T.Group();
    group.add(gunGroup);
    if (opts.arms) {
      var a = new Builder(false), sl = opts.sleeve || m.poly, sk = opts.skinMat || m.tan;
      var rf = info.right[0], ry = info.right[1];
      rightHand(a, m, rf, ry, sl, sk, info.knife);
      if (info.pistol) supportHand(a, m, rf, ry, sl, sk);
      else if (info.left) leftHand(a, m, info.left[0], info.left[1], sl, sk);
      group.add(a.build());
    }
    return { group: group, muzzle: info.muzzle, sightY: info.sightY, optic: optic };
  }

  window.TahaddiArsenal = { build: build, SKINS: SKINS, skinById: skinById, swatch: paintCanvas, ids: Object.keys(W) };
})();
