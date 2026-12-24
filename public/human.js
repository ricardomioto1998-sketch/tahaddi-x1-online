/* TAHADDI — personagens com corpo humano (base MakeHuman, CC0), roupas,
   equipamentos e retratos 3D para a tela de escolha. */
(function () {
  'use strict';
  var T = window.THREE, D = window.TAHADDI_BODY;
  function bytes(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; }
  var POS = new Float32Array(bytes(D.p)), IDX = new Uint16Array(bytes(D.f)),
      BI = new Uint8Array(bytes(D.bi)), BW = new Uint8Array(bytes(D.bw)), N = POS.length / 3, J = D.j;
  var NRM = (function () { var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(POS, 3)); g.setIndex(new T.BufferAttribute(IDX, 1)); g.computeVertexNormals(); return g.attributes.normal.array; })();

  /* cada personagem usa a própria imagem de referência como textura */
  var SKIN = { dune: ['nomad', 0xcdb4ac], atlas: ['ghost', 0xaabbdd] };
  var mats = {}, geos = {}, loading = 0, onReady = [];
  function arr(s) { return bytes(s); }
  function material(key, tint) {
    var id = key + tint; if (mats[id]) return mats[id];
    loading++;
    var tex = new T.TextureLoader().load('tex/' + key + '.jpg?v=2', done, undefined, done);
    function done() { if (--loading === 0) { cache = {}; onReady.forEach(function (f) { f(); }); } }
    tex.colorSpace = T.SRGBColorSpace; tex.flipY = false; tex.anisotropy = 8;
    var m = new T.MeshStandardMaterial({ map: tex, color: tint, roughness: 0.82, metalness: 0.04, emissive: 0x333333, emissiveMap: tex });
    m.onBeforeCompile = function (s) {
      s.vertexShader = 'attribute vec4 backc; attribute vec2 uvside; attribute float sidew; varying vec4 vBack; varying vec3 vRest; varying vec2 vUvS; varying float vS;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBack = backc; vRest = position; vUvS = uvside; vS = sidew;');
      s.fragmentShader = 'varying vec4 vBack; varying vec3 vRest; varying vec2 vUvS; varying float vS;\n' +
        'float th(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}\n' +
        'float tn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(th(i),th(i+vec3(1,0,0)),f.x),mix(th(i+vec3(0,1,0)),th(i+vec3(1,1,0)),f.x),f.y),mix(mix(th(i+vec3(0,0,1)),th(i+vec3(1,0,1)),f.x),mix(th(i+vec3(0,1,1)),th(i+vec3(1,1,1)),f.x),f.y),f.z);}\n' +
        s.fragmentShader
          .replace('#include <map_fragment>', '#include <map_fragment>\n vec3 bcol = pow(vBack.rgb, vec3(2.2)) * (1.0 + (tn(vRest*45.0)-0.5)*0.5 + (tn(vRest*210.0)-0.5)*0.3);\n diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, vUvS).rgb * diffuse, vS);\n diffuseColor.rgb = mix(diffuseColor.rgb, bcol, vBack.a);')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance = mix(totalEmissiveRadiance, emissive*bcol, vBack.a);');
    };
    m.customProgramCacheKey = function () { return 'thd-photo'; };
    return (mats[id] = m);
  }
  function geometry(key) {
    if (geos[key]) return geos[key];
    var d = window.TAHADDI_CHARS[key], g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(arr(d.p)), 3));
    g.setAttribute('uv', new T.BufferAttribute(new Uint16Array(arr(d.uv)), 2, true));
    g.setAttribute('uvside', new T.BufferAttribute(new Uint16Array(arr(d.u2)), 2, true));
    g.setAttribute('sidew', new T.BufferAttribute(new Uint8Array(arr(d.s)), 1, true));
    g.setAttribute('backc', new T.BufferAttribute(new Uint8Array(arr(d.k)), 4, true));
    g.setAttribute('skinIndex', new T.BufferAttribute(new Uint16Array(BI), 4));
    var w = new Float32Array(BW.length); for (var i = 0; i < BW.length; i++) w[i] = BW[i] / 255;
    g.setAttribute('skinWeight', new T.BufferAttribute(w, 4));
    g.setIndex(new T.BufferAttribute(IDX, 1));
    g.computeVertexNormals();
    return (geos[key] = g);
  }

  function v3(a) { return new T.Vector3(a[0], a[1], a[2]); }

  function build(cfg, std, rand, dotTex) {
    var sk = SKIN[cfg.id] || [window.TAHADDI_CHARS[cfg.id] ? cfg.id : 'desert', 0xffffff];
    var g = new T.Group();
    var wide = 1;
    function node(parent, world, parentWorld) { var o = new T.Group(); o.position.copy(world).sub(parentWorld); parent.add(o); return o; }
    var zero = new T.Vector3(), hipsW = new T.Vector3(0, 0.98, 0), torsoW = new T.Vector3(0, 1.12, 0);
    var hips = node(g, hipsW, zero), torso = node(hips, torsoW, hipsW), neckW = v3(J.neck), head = node(torso, neckW, torsoW);
    function leg(s) { var hw = v3(J['hip' + s]), kw = v3(J['kn' + s]), hip = node(hips, hw, hipsW); return { hip: hip, knee: node(hip, kw, hw), hw: hw, kw: kw }; }
    function arm(s) { var sw = v3(J['sh' + s]), ew = v3(J['el' + s]), sh = node(torso, sw, torsoW); return { sh: sh, el: node(sh, ew, sw), sw: sw, ew: ew, hand: v3(J['ha' + s]).sub(ew).add(new T.Vector3(0, -0.06, 0)) }; }
    var legL = leg('L'), legR = leg('R'), armL = arm('L'), armR = arm('R');

    var body = new T.SkinnedMesh(geometry(sk[0]).clone(), material(sk[0], sk[1]));
    body.castShadow = true; body.receiveShadow = false;
    g.add(body);
    g.updateMatrixWorld(true);
    body.bind(new T.Skeleton([hips, torso, head, legL.hip, legL.knee, legR.hip, legR.knee, armL.sh, armL.el, armR.sh, armR.el]));
    body.boundingSphere = new T.Sphere(new T.Vector3(0, 0.9, 0), 1.5);
    body.geometry.boundingSphere = body.boundingSphere.clone();
    var L = { camo: cfg.team === 'militares' };

    function box(w, h, d) { return new T.RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.28); }
    var M = {};
    function mat(hex, rough, metal) { var k = hex + '|' + rough + '|' + metal; return M[k] || (M[k] = std(null, hex, rough, metal)); }
    /* fuzil */
    var rifle = new T.Group(); rifle.position.set(0.09, 0.22, 0.27); torso.add(rifle);
    var gm1 = mat(0x1e2023, 0.42, 0.75), gm2 = mat(0x2c2f33, 0.55, 0.5), wood = mat(L.camo ? 0x9b8360 : 0x34291d, 0.7);
    function rp(geo, m, x, y, z, rx) { var o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx || 0; o.castShadow = true; rifle.add(o); return o; }
    rp(box(0.05, 0.085, 0.34), gm1, 0, 0, 0.08);
    rp(box(0.052, 0.062, 0.2), wood, 0, -0.002, 0.34);
    rp(new T.CylinderGeometry(0.012, 0.012, 0.3, 10), gm1, 0, 0.012, 0.56, Math.PI / 2);
    rp(new T.CylinderGeometry(0.019, 0.019, 0.06, 10), gm2, 0, 0.012, 0.71, Math.PI / 2);
    rp(box(0.032, 0.17, 0.062), gm2, 0, -0.11, 0.15, -0.32);
    rp(box(0.034, 0.11, 0.045), gm2, 0, -0.085, -0.02, 0.35);
    rp(box(0.045, 0.105, 0.19), wood, 0, -0.022, -0.17);
    rp(box(0.022, 0.016, 0.3), gm2, 0, 0.05, 0.1);
    rp(box(0.012, 0.045, 0.014), gm1, 0, 0.065, 0.42);
    rp(box(0.026, 0.038, 0.06), gm1, 0, 0.075, 0.06);
    var muzzle = new T.Object3D(); muzzle.position.set(0, 0.012, 0.75); rifle.add(muzzle);
    var flash = new T.Mesh(new T.PlaneGeometry(0.5, 0.5), new T.MeshBasicMaterial({ map: dotTex, color: 0xffc45e, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
    flash.position.copy(muzzle.position); rifle.add(flash);

    /* braços: ajusta os ângulos para as mãos segurarem o fuzil */
    g.scale.set(wide, cfg.height || 1, wide);
    function solve(a, target) {
      var best = [-0.9, 0, -0.8], err = 1e9, p = new T.Vector3(), e = new T.Euler();
      function cost(v) {
        p.copy(a.hand).applyEuler(e.set(v[2], 0, 0)).add(a.el.position).applyEuler(e.set(v[0], 0, v[1])).add(a.sh.position);
        return p.distanceTo(target) + 0.012 * Math.abs(v[1]) + 0.05 * Math.abs(v[2] + 1.3) + 0.02 * Math.abs(v[0] + 0.25);
      }
      for (var step = 0.5; step > 0.01; step *= 0.6) for (var it = 0; it < 12; it++) for (var k = 0; k < 3; k++) [-step, step].forEach(function (d) {
        var v = best.slice(); v[k] += d;
        if (v[2] > 0.05 || v[2] < -2.4 || Math.abs(v[1]) > 1.1) return;
        var c = cost(v); if (c < err) { err = c; best = v; }
      });
      a.sh.rotation.set(best[0], 0, best[1]); a.el.rotation.x = best[2];
      return best;
    }
    var R = solve(armR, rifle.position.clone().add(new T.Vector3(0.01, -0.09, -0.02))); /* punho */
    var Lf = solve(armL, rifle.position.clone().add(new T.Vector3(-0.015, -0.055, 0.3))); /* guarda-mão */

    return { group: g, hips: hips, torso: torso, head: head, legL: legL, legR: legR, armL: armL, armR: armR,
      rifle: rifle, muzzle: muzzle, flash: flash, pose: { rx: R[0], rex: R[2], lx: Lf[0], lex: Lf[2] } };
  }

  /* ---------- retratos para a tela de escolha ---------- */
  var cache = {}, pr = null, scene, cam;
  function portrait(cfg, std, rand, dotTex) {
    if (cache[cfg.id]) return cache[cfg.id];
    if (loading) return 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    try {
      if (!pr) {
        pr = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        pr.setSize(200, 260); pr.toneMapping = T.ACESFilmicToneMapping; pr.toneMappingExposure = 1.2;
        scene = new T.Scene();
        scene.add(new T.HemisphereLight(0xdfeaff, 0x6b5030, 1.5));
        var key = new T.DirectionalLight(0xffe6c0, 2.6); key.position.set(2, 3, 3); scene.add(key);
        var rim = new T.DirectionalLight(0x8fb4ff, 1.8); rim.position.set(-3, 2, -2); scene.add(rim);
        cam = new T.PerspectiveCamera(24, 200 / 260, 0.1, 20);
        cam.position.set(0.18, 1.6, 1.75); cam.lookAt(0, 1.54, 0);
      }
      var m = build(cfg, std, rand, dotTex);
      if (loading) return '';
      m.rifle.visible = false;
      [m.armL, m.armR].forEach(function (a) { a.sh.rotation.set(0, 0, 0); a.el.rotation.set(0, 0, 0); });
      m.group.rotation.y = -0.18;
      scene.add(m.group); pr.render(scene, cam); scene.remove(m.group);
      m.group.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
      return (cache[cfg.id] = pr.domElement.toDataURL('image/png'));
    } catch (e) { return ''; }
  }

  window.TahaddiHuman = { build: build, portrait: portrait, ready: function (f) { onReady.push(f); if (!loading) f(); } };
})();
