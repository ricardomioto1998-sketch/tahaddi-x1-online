/* TAHADDI — drop aéreo: de tempos em tempos um avião passa e solta uma caixa
   de suprimentos (armas pesadas, colete, capacete, vida e granadas). */
(function () {
  'use strict';
  var T = window.THREE, B = null, drops = [], plane = null, clock = 0, next = 30, count = 0;
  var SPOTS = [[0, 22], [0, -22], [0, 46], [0, -46], [0, 72], [0, -72], [36, 0], [-36, 0], [18, 34], [-18, -34], [-18, 34], [18, -34]];
  var WEAPONS = ['awp', 'm4', 'ak', 'p90', 'xm', 'scout', 'galil', 'mp5', 'nova', 'deagle', 'vest', 'vest'];
  var TIER = { awp: 'sniper', scout: 'sniper', m4: 'rifle', ak: 'rifle', galil: 'rifle', p90: 'smg', mp5: 'smg', xm: 'shotgun', nova: 'shotgun', deagle: 'pistol' };
  var FALL = 9; /* segundos da porta do avião até o chão */

  function std(color, rough) { return new T.MeshStandardMaterial({ color: color, roughness: rough == null ? 0.8 : rough }); }
  function part(parent, geo, mat, x, y, z) {
    var m = new T.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
  }
  function makePlane() {
    var g = new T.Group(), body = std(0x59624c, 0.6), dark = std(0x2b2f27);
    part(g, new T.CylinderGeometry(1.6, 1.3, 15, 14).rotateZ(Math.PI / 2), body, 0, 0, 0);
    part(g, new T.SphereGeometry(1.6, 14, 10), body, 7.5, 0, 0);
    part(g, new T.BoxGeometry(3.4, 0.3, 22), body, 1, 1.2, 0);
    part(g, new T.BoxGeometry(2, 0.22, 8), body, -6.8, 0.4, 0);
    part(g, new T.BoxGeometry(2.2, 3.4, 0.25), body, -7, 2.1, 0);
    [-7, -3.6, 3.6, 7].forEach(function (z) {
      part(g, new T.CylinderGeometry(0.6, 0.6, 2.4, 10).rotateZ(Math.PI / 2), dark, 2, 0.8, z);
      part(g, new T.BoxGeometry(0.08, 3, 0.25), dark, 3.3, 0.8, z).userData.prop = true;
    });
    return g;
  }
  function makeCrate() {
    var g = new T.Group(), box = new T.Group();
    var geo = T.RoundedBoxGeometry ? new T.RoundedBoxGeometry(1.3, 1, 1.3, 2, 0.08) : new T.BoxGeometry(1.3, 1, 1.3);
    part(box, geo, std(0x3f5236), 0, 0.5, 0);
    part(box, new T.BoxGeometry(1.34, 0.16, 1.34), std(0xd9a520, 0.5), 0, 0.5, 0);
    part(box, new T.BoxGeometry(0.16, 1.04, 1.34), std(0x23291f), 0.4, 0.5, 0);
    part(box, new T.BoxGeometry(0.16, 1.04, 1.34), std(0x23291f), -0.4, 0.5, 0);
    g.add(box);
    var chute = new T.Group();
    var canopy = new T.MeshStandardMaterial({ color: 0xe4572e, roughness: 0.9, side: T.DoubleSide });
    part(chute, new T.SphereGeometry(2.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), canopy, 0, 3.2, 0);
    var pts = [];
    for (var i = 0; i < 8; i++) {
      var a = i / 8 * Math.PI * 2;
      pts.push(Math.cos(a) * 2.3, 3.9, Math.sin(a) * 2.3, 0, 1, 0);
    }
    var lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    chute.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0xeeeeee })));
    g.add(chute);
    var beam = part(g, new T.CylinderGeometry(0.16, 0.5, 40, 8, 1, true),
      new T.MeshBasicMaterial({ color: 0xffb13d, transparent: true, opacity: 0.22, depthWrite: false, side: T.DoubleSide }), 0, 20, 0);
    g.userData = { chute: chute, beam: beam };
    return g;
  }
  function remove(d) { if (d.mesh.parent) d.mesh.parent.remove(d.mesh); }
  function reset() {
    drops.forEach(remove); drops = [];
    if (plane) { plane.parent && plane.parent.remove(plane); plane = null; }
    clock = 0; next = 30; count = 0;
  }
  function flyOver(x, z) {
    if (plane && plane.parent) plane.parent.remove(plane);
    plane = makePlane();
    plane.position.set(x - 190, 48, z);
    B.scene.add(plane);
    B.showToast('✈ DROP AÉREO A CAMINHO — siga o sinal laranja');
  }
  function add(info) {
    if (!B) return;
    var mesh = makeCrate();
    mesh.position.set(info.x, 44, info.z);
    B.scene.add(mesh);
    drops.push({ id: info.id, x: info.x, z: info.z, weapon: info.weapon, mesh: mesh, t: 0, landed: false, claimT: 0 });
    flyOver(info.x, info.z);
    var V = window.TahaddiVoice;
    if (V) { V.announce('drop'); setTimeout(function () { V.reply('drop', null, 0.7, 10); }, 2200); }
  }
  function take(id, byChar) {
    for (var i = 0; i < drops.length; i++) {
      var d = drops[i];
      if (d.id !== id) continue;
      remove(d); drops.splice(i, 1);
      if (byChar && window.TahaddiVoice) window.TahaddiVoice.say('drop', byChar);
      if (byChar && byChar === B.selChar) {
        B.supplyDrop(d.weapon);
        B.showToast(d.weapon === 'vest' ? 'COLETE + CAPACETE, vida e granadas' : 'DROP: ' + d.weapon.toUpperCase() + ', colete, capacete, vida e granadas');
      } else if (byChar) B.showToast('O DROP FOI COLETADO');
      return;
    }
  }
  function update(dt) {
    if (!B) { B = window.__tahaddiBridge; if (!B) return; }
    var online = !!(window.__tahaddiOnlineState && window.__tahaddiOnlineState.inMatch);
    if (B.phase !== 'live') { if (drops.length || plane || clock) reset(); return; }
    clock += dt;
    if (!online && clock >= next) {
      if (drops.length >= 4) { remove(drops[0]); drops.shift(); }
      var free = SPOTS.filter(function (s) { return !B.pointBlocked(s[0], s[1], 0.8, 0); });
      var s = free[Math.floor(Math.random() * free.length)];
      if (s) add({ id: 'solo' + Date.now(), x: s[0], z: s[1], weapon: WEAPONS[Math.floor(Math.random() * WEAPONS.length)] });
      count++; next += 30;
    }
    if (plane) {
      plane.position.x += 55 * dt;
      plane.children.forEach(function (c) { if (c.userData.prop) c.rotation.x += dt * 40; });
      if (plane.position.x > 220) { plane.parent && plane.parent.remove(plane); plane = null; }
    }
    var p = B.player;
    for (var i = drops.length - 1; i >= 0; i--) {
      var d = drops[i];
      d.t += dt; d.claimT -= dt;
      if (!d.landed) {
        var k = Math.min(1, Math.max(0, (d.t - 2) / (FALL - 2))); /* 2s até o avião passar em cima */
        d.mesh.visible = d.t > 2;
        d.mesh.position.y = 44 * (1 - k);
        d.mesh.position.x = d.x + Math.sin(d.t * 1.7) * (1 - k) * 1.2;
        if (k >= 1) {
          d.landed = true; d.mesh.position.x = d.x;
          d.mesh.userData.chute.visible = false;
          /* bots do mapa correm para o drop */
          var sent = { militares: 0, insurgentes: 0 };
          B.fighters.forEach(function (f) {
            if (f.isPlayer || !f.active || !f.alive || f.state !== 'patrol' || sent[f.team] >= 2) return;
            f.poiTarget = { x: d.x, z: d.z }; f.patrolCd = 25; sent[f.team]++;
          });
        }
        continue;
      }
      d.mesh.userData.beam.material.opacity = 0.16 + 0.1 * Math.sin(d.t * 4);
      if (p.alive && Math.hypot(p.pos.x - d.x, p.pos.z - d.z) < 1.8 && p.pos.y < 1.4) {
        if (online) { if (d.claimT <= 0) { d.claimT = 1; window.__tahaddiOnlineState.send({ type: 'airdropClaim', id: d.id }); } }
        else take(d.id, B.selChar);
        continue;
      }
      if (!online) {
        var bot = B.fighters.filter(function (f) {
          return !f.isPlayer && f.active && f.alive && Math.hypot(f.pos.x - d.x, f.pos.z - d.z) < 1.8;
        })[0];
        if (bot) {
          bot.hp = 100; bot.armor = 100; bot.helmet = true;
          var tier = TIER[d.weapon];
          if (tier && tier !== 'pistol') { bot.primaryTier = tier; bot.weaponTier = tier; bot.ammoByTier[tier] = 60; bot.ammo = 60; }
          take(d.id, bot.cfg.id);
        }
      }
    }
  }
  window.TahaddiAirdrop = { update: update, add: add, take: take, reset: reset, list: function () { return drops; } };
})();
