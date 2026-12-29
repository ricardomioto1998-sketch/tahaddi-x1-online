/* TAHADDI — quadriciclos: [F] monta/desce, dirige com os controles de movimento e atropela. */
(function () {
  'use strict';
  var T = window.THREE, B = null, quads = [], mapKey = '', mine = -1, hitCd = {}, ghost = [];
  var SPOTS = [[-9, 80], [9, -80], [-34, 10], [34, -10]];
  var MAX = 17, REVERSE = 6, ACCEL = 13, BRAKE = 24, TURN = 2.3;
  var engine = null, el = {};

  function mat(color, rough, metal) { return new T.MeshStandardMaterial({ color: color, roughness: rough, metalness: metal }); }
  var mats = null;
  function materials() {
    return mats || (mats = {
      paint: mat(0x9c2a1c, 0.42, 0.35), dark: mat(0x17181a, 0.8, 0.2), tire: mat(0x101010, 0.95, 0),
      metal: mat(0x8c9298, 0.35, 0.85), lamp: new T.MeshBasicMaterial({ color: 0xfff2c0 }), tail: new T.MeshBasicMaterial({ color: 0xff2a20 })
    });
  }
  function merged(list, material, parent) {
    list = list.map(function (g) { return g.index ? g.toNonIndexed() : g; });
    var geo = T.BufferGeometryUtils.mergeGeometries(list, false);
    var m = new T.Mesh(geo, material); m.castShadow = true; parent.add(m); return m;
  }
  function box(w, h, d, x, y, z, rx, r) {
    var g = new T.RoundedBoxGeometry(w, h, d, 2, r || Math.min(w, h, d) * 0.3);
    if (rx) g.rotateX(rx);
    g.translate(x, y, z); return g;
  }
  function bar(a, b, r) {
    var A = new T.Vector3().fromArray(a), Bv = new T.Vector3().fromArray(b), d = Bv.clone().sub(A);
    var g = new T.CylinderGeometry(r, r, d.length(), 8);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()));
    var mid = A.add(Bv).multiplyScalar(0.5); g.translate(mid.x, mid.y, mid.z); return g;
  }
  /* frente do veículo = +z (mesma convenção dos personagens) */
  function makeMesh() {
    var M = materials(), g = new T.Group(), wheels = [], fronts = [];
    merged([box(0.62, 0.3, 0.75, 0, 0.72, 0.3, -0.08), box(0.95, 0.09, 0.5, 0, 0.83, 0.72), box(0.95, 0.09, 0.52, 0, 0.8, -0.7),
      box(0.4, 0.22, 0.6, 0, 0.78, 0.0), box(0.5, 0.18, 0.2, 0, 0.66, 0.98)], M.paint, g);
    merged([box(0.38, 0.14, 0.72, 0, 0.93, -0.32), box(0.5, 0.34, 0.9, 0, 0.46, 0), box(0.55, 0.05, 0.34, -0.42, 0.34, 0),
      box(0.55, 0.05, 0.34, 0.42, 0.34, 0), box(0.2, 0.16, 0.2, 0, 0.98, 0.42), bar([-0.44, 1.17, 0.36], [0.44, 1.17, 0.36], 0.022),
      bar([0, 0.9, 0.46], [0, 1.17, 0.36], 0.03), bar([-0.44, 1.17, 0.36], [-0.3, 1.17, 0.36], 0.038), bar([0.3, 1.17, 0.36], [0.44, 1.17, 0.36], 0.038)], M.dark, g);
    merged([bar([-0.36, 0.95, -0.55], [0.36, 0.95, -0.55], 0.02), bar([-0.36, 0.95, -0.92], [0.36, 0.95, -0.92], 0.02),
      bar([-0.36, 0.95, -0.55], [-0.36, 0.95, -0.92], 0.02), bar([0.36, 0.95, -0.55], [0.36, 0.95, -0.92], 0.02),
      bar([-0.3, 0.5, 1.08], [0.3, 0.5, 1.08], 0.03), bar([-0.3, 0.5, 1.08], [-0.2, 0.72, 0.96], 0.025), bar([0.3, 0.5, 1.08], [0.2, 0.72, 0.96], 0.025),
      bar([0.2, 0.42, -0.5], [0.24, 0.55, -1.02], 0.06), bar([-0.55, 0.4, 0.7], [0.55, 0.4, 0.7], 0.035), bar([-0.55, 0.4, -0.68], [0.55, 0.4, -0.68], 0.035)], M.metal, g);
    merged([box(0.26, 0.12, 0.05, 0, 0.73, 1.08)], M.lamp, g);
    merged([box(0.3, 0.07, 0.04, 0, 0.76, -0.97)], M.tail, g);
    var tireGeos = [new T.TorusGeometry(0.27, 0.13, 10, 20).rotateY(Math.PI / 2)];
    for (var i = 0; i < 12; i++) {
      var a = i / 12 * Math.PI * 2, t = new T.BoxGeometry(0.27, 0.05, 0.085);
      t.rotateX(a); t.translate(0, -Math.sin(a) * 0.4, Math.cos(a) * 0.4); tireGeos.push(t);
    }
    var tire = T.BufferGeometryUtils.mergeGeometries(tireGeos.map(function (x) { return x.index ? x.toNonIndexed() : x; }), false);
    var hub = new T.CylinderGeometry(0.15, 0.15, 0.24, 10).rotateZ(Math.PI / 2);
    [[-0.6, 0.7, true], [0.6, 0.7, true], [-0.6, -0.68, false], [0.6, -0.68, false]].forEach(function (p) {
      var pivot = new T.Group(); pivot.position.set(p[0], 0.4, p[1]); g.add(pivot);
      var w = new T.Group(); pivot.add(w);
      var tm = new T.Mesh(tire, M.tire); tm.castShadow = true; w.add(tm); w.add(new T.Mesh(hub, M.metal));
      wheels.push(w); if (p[2]) fronts.push(pivot);
    });
    g.userData = { wheels: wheels, fronts: fronts };
    g.rotation.order = 'YXZ';
    return g;
  }

  function place(q) { q.mesh.position.copy(q.pos); q.mesh.rotation.y = q.yaw; }
  function setup() {
    quads.forEach(function (q) { B.scene.remove(q.mesh); });
    quads = []; mine = -1;
    SPOTS.forEach(function (s, i) {
      var x = s[0], z = s[1];
      /* procura um lugar livre perto do ponto */
      for (var r = 0; r < 14 && B.pointBlocked(x, z, 1.2, 0); r += 1) { x = s[0] + Math.cos(r * 2.4) * r; z = s[1] + Math.sin(r * 2.4) * r; }
      var q = { pos: new T.Vector3(x, B.groundHeightAt(x, z, 1), z), vel: new T.Vector3(), yaw: s[1] > 0 ? Math.PI : 0, speed: 0, grounded: true, mesh: makeMesh(), home: null };
      place(q); B.scene.add(q.mesh); quads.push(q);
    });
  }

  function sound(speed, on) {
    var AC = B.AC; if (!AC) return;
    if (on && !engine) {
      var o = AC.createOscillator(), o2 = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain();
      o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(B.master); o.start(); o2.start();
      engine = { o: o, o2: o2, f: f, g: g };
    }
    if (!engine) return;
    var k = Math.min(1, Math.abs(speed) / MAX), t = AC.currentTime;
    engine.o.frequency.setTargetAtTime(48 + k * 120, t, 0.08);
    engine.o2.frequency.setTargetAtTime(24 + k * 61, t, 0.08);
    engine.f.frequency.setTargetAtTime(380 + k * 1300, t, 0.1);
    engine.g.gain.setTargetAtTime(on ? 0.07 + k * 0.08 : 0, t, on ? 0.1 : 0.05);
    if (!on) { var e = engine; engine = null; setTimeout(function () { e.o.stop(); e.o2.stop(); e.g.disconnect(); }, 250); }
  }

  function near() {
    var p = B.player.pos, best = -1, bd = 2.6;
    for (var i = 0; i < quads.length; i++) {
      if (ghost[i]) continue;
      var d = Math.hypot(p.x - quads[i].pos.x, p.z - quads[i].pos.z);
      if (d < bd && Math.abs(p.y - quads[i].pos.y) < 1.6) { bd = d; best = i; }
    }
    return best;
  }
  function meFighter() { return B.fighterByChar(B.selChar); }
  function mount(i) {
    mine = i; var q = quads[i];
    q.speed = 0; q.vel.set(0, 0, 0);
    B.player.reloading = 0; B.player.crouch = false; B.player.sliding = 0;
    if (window.TahaddiVoice) window.TahaddiVoice.say('quad', null);
    B.showToast(('ontouchstart' in window) ? 'QUADRICICLO: use o direcional' : 'QUADRICICLO: W/S acelera e freia, A/D vira, F desce');
  }
  function dismount() {
    if (mine < 0) return;
    var q = quads[mine]; mine = -1;
    sound(0, false);
    var me = meFighter(); if (me) { me.model.group.visible = false; pose(me.model, false); }
    var p = B.player, side = [1.3, -1.3];
    for (var i = 0; i < 2; i++) {
      var x = q.pos.x + Math.cos(q.yaw) * side[i], z = q.pos.z - Math.sin(q.yaw) * side[i];
      if (!B.pointBlocked(x, z, 0.45, q.pos.y)) { p.pos.set(x, q.pos.y + 0.05, z); break; }
    }
    p.vel.set(0, 0, 0); p.yaw = q.yaw + Math.PI; p.pitch = 0; q.speed = 0;
    B.camera.fov = 78; B.camera.updateProjectionMatrix();
    B.showWeapon();
  }
  function toggle() {
    if (!B || B.phase !== 'live' || !B.player.alive || B.state !== 'playing') return;
    if (mine >= 0) dismount();
    else { var i = near(); if (i >= 0) mount(i); }
  }
  /* pose sentada do piloto (visto por trás) */
  function pose(m, on) {
    if (!m.legL) return;
    [m.legL, m.legR].forEach(function (l, i) { l.hip.rotation.set(on ? -1.25 : 0, 0, on ? (i ? 0.28 : -0.28) : 0); l.knee.rotation.x = on ? 1.3 : 0; });
    [m.armL, m.armR].forEach(function (a) { a.sh.rotation.set(on ? -0.95 : 0, 0, 0); a.el.rotation.set(on ? -0.35 : 0, 0, 0); });
    if (on) m.torso.rotation.set(0.3, 0, 0);
  }

  function runOver(q, dt) {
    var v = Math.abs(q.speed), p = B.player;
    B.fighters.forEach(function (f) {
      if (f.isPlayer || !f.active || !f.alive) return;
      var id = f.cfg.id;
      if (hitCd[id] > 0) return;
      var dx = f.pos.x - q.pos.x, dz = f.pos.z - q.pos.z, d = Math.hypot(dx, dz);
      if (d > 1.35 || Math.abs(f.pos.y - q.pos.y) > 1.4) return;
      hitCd[id] = 1;
      var nx = dx / (d || 1), nz = dz / (d || 1);
      f.vel.x += nx * v * 0.5; f.vel.z += nz * v * 0.5; f.vel.y = Math.max(f.vel.y, v * 0.22); f.grounded = false;
      if (f.team === B.selTeam || v < 4.5) return;
      B.SFX.land(); B.SFX.knifeHit();
      B.damageFighter(f, v * 9.5, { zone: 'chest', attacker: 'player', attackerPos: p.pos, weaponName: 'QUADRICICLO', feedback: true, point: f.pos.clone().setY(f.pos.y + 1) });
      q.speed *= 0.8;
    });
  }

  /* chamado no lugar do movimento a pé; devolve true enquanto pilota */
  function drive(dt) {
    if (mine < 0) return false;
    var p = B.player;
    if (!p.alive || B.phase !== 'live') { dismount(); return false; }
    var q = quads[mine], k = B.keys, tm = B.touchMove;
    var iz = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + tm.y;
    var ix = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + tm.x;
    iz = Math.max(-1, Math.min(1, iz)); ix = Math.max(-1, Math.min(1, ix));
    if (iz > 0.1) q.speed += (q.speed < 0 ? BRAKE : ACCEL * (1 - Math.max(0, q.speed) / (MAX * 1.15))) * iz * dt;
    else if (iz < -0.1) q.speed += (q.speed > 0.5 ? BRAKE : ACCEL * 0.5) * iz * dt;
    else q.speed -= q.speed * Math.min(1, 1.1 * dt);
    if (k.Space) q.speed -= q.speed * Math.min(1, 4 * dt);
    q.speed = Math.max(-REVERSE, Math.min(MAX, q.speed));
    var grip = Math.min(1, Math.abs(q.speed) / 4);
    if (q.grounded) q.yaw -= ix * TURN * grip * (q.speed < 0 ? -1 : 1) * (1 - Math.abs(q.speed) / MAX * 0.35) * dt;
    var fx = Math.sin(q.yaw), fz = Math.cos(q.yaw);
    var slide = Math.min(1, (q.grounded ? 8 : 0.5) * dt); /* derrapa um pouco nas curvas */
    q.vel.x += (fx * q.speed - q.vel.x) * slide; q.vel.z += (fz * q.speed - q.vel.z) * slide;
    q.vel.y -= 20 * dt;
    var bx = q.pos.x, bz = q.pos.z, wasAir = !q.grounded, fall = q.vel.y, py = q.pos.y;
    B.moveWithCollision(q, dt, 0.75, 1.3);
    var moved = Math.hypot(q.pos.x - bx, q.pos.z - bz), want = Math.hypot(q.vel.x, q.vel.z) * dt;
    if (want > 0.04 && moved < want * 0.45 && Math.abs(q.speed) > 3) { /* bateu */
      if (Math.abs(q.speed) > 8) { B.SFX.land(); B.shake(0.03); }
      q.speed *= -0.22; q.vel.x *= -0.2; q.vel.z *= -0.2;
    }
    if (wasAir && q.grounded && fall < -6) B.SFX.land();
    runOver(q, dt);
    var m = q.mesh;
    place(q);
    var pitch = q.grounded && moved > 0.01 ? -Math.atan2(q.pos.y - py, moved) : Math.max(-0.35, Math.min(0.35, -q.vel.y * 0.03));
    m.rotation.x += (pitch - m.rotation.x) * Math.min(1, dt * 10);
    m.rotation.z += (ix * grip * 0.09 - m.rotation.z) * Math.min(1, dt * 8);
    m.userData.wheels.forEach(function (w) { w.rotation.x += q.speed / 0.4 * dt; });
    m.userData.fronts.forEach(function (w) { w.rotation.y = -ix * 0.45; });
    p.pos.copy(q.pos); p.vel.set(q.vel.x, 0, q.vel.z); p.grounded = true; p.speedNow = Math.abs(q.speed);
    p.yaw = q.yaw + Math.PI; p.pitch = 0;
    var me = meFighter();
    if (me) {
      me.model.group.visible = true; me.model.group.position.set(q.pos.x - fx * 0.22, q.pos.y + 0.13, q.pos.z - fz * 0.22);
      me.model.group.rotation.set(0, q.yaw, 0); pose(me.model, true);
      if (me.model.flash) me.model.flash.material.opacity = 0;
    }
    var cam = B.camera, back = 4.6, up = 2.5;
    var want3 = new T.Vector3(q.pos.x - fx * back, q.pos.y + up, q.pos.z - fz * back);
    /* não deixa a câmera atravessar parede */
    for (var s = 0; s < 5 && B.pointBlocked(want3.x, want3.z, 0.2, want3.y - 0.4); s++) want3.lerp(new T.Vector3(q.pos.x, q.pos.y + 3.4, q.pos.z), 0.35);
    cam.position.lerp(want3, Math.min(1, dt * 9));
    cam.lookAt(q.pos.x + fx * 3, q.pos.y + 1, q.pos.z + fz * 3);
    var fov = 76 + Math.abs(q.speed) / MAX * 14;
    if (Math.abs(cam.fov - fov) > 0.1) { cam.fov = fov; cam.updateProjectionMatrix(); }
    sound(q.speed, true);
    return true;
  }

  function ui() {
    el.btn = document.createElement('button');
    el.btn.id = 'btnQuad'; el.btn.type = 'button';
    el.btn.style.cssText = 'position:fixed;left:50%;bottom:176px;transform:translateX(-50%);z-index:22;display:none;padding:9px 18px;border:1px solid #f0cd8a;border-radius:10px;background:rgba(16,17,19,.82);color:#f4ead2;font:600 15px Oswald,sans-serif;letter-spacing:.08em;cursor:pointer;touch-action:none';
    el.btn.addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); toggle(); });
    document.body.appendChild(el.btn);
  }
  document.addEventListener('keydown', function (e) {
    if (e.code !== 'KeyF' || e.repeat || !B) return;
    if (window.__bombAction && window.__bombAction()) return; /* a bomba tem prioridade */
    toggle();
  });

  var label = '';
  function update(dt) {
    if (!B) { B = window.__tahaddiBridge; if (!B) return; ui(); }
    var key = B.state === 'menu' ? '' : B.selMap + ':' + B.roundNum;
    if (key !== mapKey) { dismount(); mapKey = key; if (key) setup(); else { quads.forEach(function (q) { B.scene.remove(q.mesh); }); quads = []; } }
    for (var id in hitCd) hitCd[id] -= dt;
    /* online: quadriciclos pilotados pelos outros jogadores */
    ghost = [];
    B.fighters.forEach(function (f) {
      if (f.isPlayer || !(f.quad >= 0) || !quads[f.quad] || !f.alive || f.quad === mine) return;
      var q = quads[f.quad]; ghost[f.quad] = true;
      q.pos.copy(f.pos); q.yaw = f.yaw; place(q);
    });
    var text = '';
    if (B.state === 'playing' && B.phase === 'live' && B.player.alive) {
      var touch = ('ontouchstart' in window);
      if (mine >= 0) text = touch ? 'DESCER' : '[F] DESCER';
      else if (near() >= 0 && !(window.__bombAction && window.__bombAction())) text = touch ? 'PILOTAR' : '[F] PILOTAR O QUADRICICLO';
    }
    if (text !== label) { label = text; el.btn.textContent = text; el.btn.style.display = text ? 'block' : 'none'; }
  }

  window.TahaddiQuad = {
    update: update, drive: drive, toggle: toggle,
    mounted: function () { return mine >= 0; }, index: function () { return mine; },
    list: function () { return quads; }
  };
})();
