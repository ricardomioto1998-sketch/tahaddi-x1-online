/* TAHADDI Online+ — camada extra SOMENTE do modo online (2026-12-22):
   modo bomba (UI + bots plantando/defusando), espectador trocando de
   parceiro, progressão local (patente/estatísticas/skins), minimapa com
   sites A/B e polimento visual (pôr-do-sol em AL-HAJAR, poeira).
   Não altera o modo casual: tudo é gated por __tahaddiOnlineActive. */
(function () {
  'use strict';
  var B = window.__tahaddiBridge;
  var OS = window.__tahaddiOnlineState;
  if (!B || !OS) return;
  var THREE = B.THREE;

  function active() { return !!window.__tahaddiOnlineActive && OS.inMatch; }
  function $(id) { return document.getElementById(id); }

  /* ================= Progressão local (localStorage) ================= */
  var LS_KEY = 'tahaddiOnlineProgressV1';
  var prog = { kills: 0, deaths: 0, headshots: 0, matches: 0, wins: 0, skin: 'padrao' };
  try {
    var saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (saved) for (var k in prog) if (saved[k] !== undefined) prog[k] = saved[k];
  } catch (e) {}
  function saveProg() { try { localStorage.setItem(LS_KEY, JSON.stringify(prog)); } catch (e) {} }
  function points() {
    return prog.kills * 10 + prog.headshots * 5 + prog.wins * 100 + prog.matches * 20;
  }
  var RANKS = [
    { name: 'BRONZE', min: 0 }, { name: 'PRATA', min: 300 },
    { name: 'OURO', min: 800 }, { name: 'PLATINA', min: 1500 },
    { name: 'DIAMANTE', min: 2500 }, { name: 'LENDA', min: 4000 }
  ];
  function rank() {
    var p = points(), cur = RANKS[0], next = null;
    RANKS.forEach(function (r, i) {
      if (p >= r.min) { cur = r; next = RANKS[i + 1] || null; }
    });
    return { name: cur.name, points: p, next: next };
  }
  var SKINS = [
    { id: 'padrao', name: 'Padrão', color: null, unlock: 0 },
    { id: 'deserto', name: 'Deserto', color: 0xd9b380, unlock: 100 },
    { id: 'verde', name: 'Verde Militar', color: 0x6d8a4e, unlock: 300 },
    { id: 'azul', name: 'Azul Aço', color: 0x4e7fa8, unlock: 800 },
    { id: 'vermelho', name: 'Vermelho', color: 0xb03a30, unlock: 1500 },
    { id: 'dourado', name: 'Dourado', color: 0xe8b33d, unlock: 2500 },
    { id: 'lenda', name: 'Lenda Negra', color: 0x23232a, unlock: 4000 }
  ];
  function skinUnlocked(s) { return points() >= s.unlock; }
  var gunOriginals = null;
  function applySkin() {
    if (!B.gun) return;
    if (!gunOriginals) {
      gunOriginals = [];
      B.gun.traverse(function (o) {
        if (o.isMesh && o.material && o.material.color) {
          gunOriginals.push({ mat: o.material, color: o.material.color.getHex() });
        }
      });
    }
    var skin = SKINS.filter(function (s) { return s.id === prog.skin; })[0] || SKINS[0];
    var tint = (active() && skinUnlocked(skin)) ? skin.color : null;
    gunOriginals.forEach(function (e) {
      if (tint === null) e.mat.color.setHex(e.color);
      else {
        var c = new THREE.Color(e.color).lerp(new THREE.Color(tint), 0.55);
        e.mat.color.copy(c);
      }
    });
  }
  window.__onKillEvent = function (ev) {
    if (!active()) return;
    if (ev.byPlayer) {
      prog.kills++;
      if (ev.headshot) prog.headshots++;
      saveProg(); renderProgress();
    } else if (ev.selfDeath) {
      prog.deaths++;
      saveProg(); renderProgress();
    }
  };
  window.__onOnlineMatchEnd = function (msg) {
    prog.matches++;
    var me = OS.myPlayer();
    if (me && msg.score && msg.score[me.team] > msg.score[B.enemyTeam(me.team)]) prog.wins++;
    saveProg(); renderProgress();
    var r = rank();
    B.showToast('🏅 PATENTE ' + r.name + ' · ' + r.points + ' PTS' +
      (r.next ? ' · FALTAM ' + (r.next.min - r.points) + ' P/ ' + r.next.name : ' · TOPO!'));
  };

  /* painel de progressão dentro do card online */
  var progBox = document.createElement('div');
  progBox.id = 'oProgress';
  progBox.style.cssText = 'margin-top:14px;border:1px solid #4a4438;border-radius:10px;' +
    'padding:10px 12px;background:rgba(255,255,255,.04);font-size:15px;line-height:1.45';
  function renderProgress() {
    var r = rank();
    var kd = prog.deaths ? (prog.kills / prog.deaths).toFixed(2) : prog.kills.toFixed(2);
    var opts = SKINS.map(function (s) {
      var un = skinUnlocked(s);
      return '<option value="' + s.id + '"' + (prog.skin === s.id ? ' selected' : '') +
        (un ? '' : ' disabled') + '>' + s.name + (un ? '' : ' 🔒 ' + s.unlock + ' pts') + '</option>';
    }).join('');
    progBox.innerHTML =
      '<div style="font-family:Oswald,sans-serif;letter-spacing:.14em;color:#f0cd8a">🏅 SUA PATENTE: ' +
      r.name + ' · ' + r.points + ' PTS</div>' +
      '<div>K/D ' + kd + ' (' + prog.kills + ' abates / ' + prog.deaths + ' mortes) · ' +
      'Headshots ' + prog.headshots + ' · Partidas ' + prog.matches + ' · Vitórias ' + prog.wins +
      (r.next ? '<br>Faltam ' + (r.next.min - r.points) + ' pts para ' + r.next.name : '<br>Patente máxima!') +
      '</div><label style="display:block;font-size:13px;letter-spacing:.12em;color:#C99A50;' +
      'margin:8px 0 4px;font-weight:700">SKIN DA ARMA (DESBLOQUEIA JOGANDO)</label>' +
      '<select id="oSkin" style="width:100%;padding:9px;border-radius:8px;border:1px solid #4a4438;' +
      'background:#141519;color:#f2ead8;font-size:16px">' + opts + '</select>' +
      '<div style="color:#B7B5AC;font-size:13px;margin-top:6px">Progresso salvo neste aparelho/navegador.</div>';
    var sel = $('oSkin');
    if (sel) sel.addEventListener('change', function () {
      prog.skin = sel.value; saveProg(); applySkin();
    });
  }
  (function mountProgress() {
    var home = $('onlineHome');
    if (home) { home.appendChild(progBox); renderProgress(); }
    else setTimeout(mountProgress, 400);
  })();

  /* ================= Rádio de bot -> equipe online ================= */
  window.__onBotRadio = function (f, phrase) {
    if (!active()) return;
    OS.send({ type: 'radio', phrase: phrase, fromChar: f.cfg.id });
  };

  /* ================= Bomba: estado, sites, UI ================= */
  var bomb = null;
  var siteMarkers = null;
  function sitePoint(name) {
    var s = (bomb && bomb.sites && bomb.sites[name]) ||
      (name === 'A' ? { x: -42, z: 0 } : { x: 42, z: 0 });
    /* marcador no ponto livre mais próximo do centro do site */
    var best = { x: s.x, z: s.z }, bestD = 1e9;
    (B.navNodes || []).forEach(function (n) {
      var d = Math.hypot(n.x - s.x, n.z - s.z);
      if (d < bestD) { bestD = d; best = { x: n.x, z: n.z }; }
    });
    return best;
  }
  function makeTextSprite(text, color) {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d');
    g.font = '900 84px Oswald, sans-serif'; g.textAlign = 'center';
    g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,.8)';
    g.strokeText(text, 64, 92); g.fillStyle = color; g.fillText(text, 64, 92);
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false
    }));
    sp.scale.set(4.2, 4.2, 1);
    return sp;
  }
  function ensureSiteMarkers() {
    if (siteMarkers) { siteMarkers.visible = active(); return; }
    siteMarkers = new THREE.Group();
    ['A', 'B'].forEach(function (name) {
      var p = sitePoint(name);
      var ring = new THREE.Mesh(
        new THREE.RingGeometry(9.6, 11, 48),
        new THREE.MeshBasicMaterial({
          color: name === 'A' ? 0xe5484d : 0x2f8fff, transparent: true,
          opacity: 0.5, side: THREE.DoubleSide, depthWrite: false
        }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(p.x, 0.14, p.z);
      siteMarkers.add(ring);
      var label = makeTextSprite(name, name === 'A' ? '#ff8a8e' : '#8ac2ff');
      label.position.set(p.x, 6.5, p.z);
      siteMarkers.add(label);
    });
    B.scene.add(siteMarkers);
  }
  var bombMesh = null;
  function updateBombMesh() {
    if (!bombMesh) {
      bombMesh = new THREE.Group();
      var body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.34, 0.4),
        new THREE.MeshStandardMaterial({ color: 0x2c2c30, roughness: 0.55, metalness: 0.35 }));
      body.position.y = 0.2;
      var light = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xff2a2a }));
      light.position.set(0, 0.44, 0);
      light.name = 'bombLight';
      bombMesh.add(body); bombMesh.add(light);
      B.scene.add(bombMesh);
    }
    var planted = active() && bomb && bomb.state === 'planted';
    bombMesh.visible = !!planted;
    if (planted) {
      bombMesh.position.set(bomb.x, B.groundHeightAt ? B.groundHeightAt(bomb.x, bomb.z, 0) : 0, bomb.z);
      var l = bombMesh.getObjectByName('bombLight');
      if (l) l.visible = Math.floor(Date.now() / 420) % 2 === 0; // pisca
    }
  }
  window.__onBombState = function (b) {
    bomb = b;
    updateBombHud();
  };
  window.__onOnlineRoundLive = function () {
    ensureSiteMarkers();
    applyVisuals();
    applySkin();
    updateBombHud();
  };

  /* HUD da bomba + botão plantar/defusar (segurar F ou botão) */
  var bombHud = document.createElement('div');
  bombHud.id = 'bombHud';
  bombHud.style.cssText = 'position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:41;' +
    'background:rgba(16,17,19,.82);border:1px solid rgba(229,72,77,.75);color:#ffd9da;' +
    'border-radius:10px;padding:6px 16px;font-family:Oswald,sans-serif;letter-spacing:.1em;' +
    'font-size:16px;text-align:center;display:none;pointer-events:none;max-width:92vw';
  document.body.appendChild(bombHud);
  var bombBtn = document.createElement('button');
  bombBtn.id = 'btnBomb';
  bombBtn.type = 'button';
  bombBtn.style.cssText = 'position:fixed;bottom:118px;left:50%;transform:translateX(-50%);z-index:42;' +
    'padding:14px 26px;border:0;border-radius:12px;background:#e5484d;color:#fff;' +
    'font-family:Oswald,sans-serif;font-size:19px;letter-spacing:.08em;display:none;cursor:pointer;' +
    'box-shadow:0 8px 26px rgba(0,0,0,.5);touch-action:none;user-select:none;-webkit-user-select:none';
  document.body.appendChild(bombBtn);
  var bombProgress = document.createElement('div');
  bombProgress.style.cssText = 'position:fixed;bottom:92px;left:50%;transform:translateX(-50%);z-index:42;' +
    'width:min(320px,80vw);height:12px;border-radius:99px;background:rgba(0,0,0,.65);' +
    'border:1px solid rgba(240,205,138,.8);display:none;overflow:hidden';
  bombProgress.innerHTML = '<div id="bombProgressFill" style="height:100%;width:0;background:#f0cd8a"></div>';
  document.body.appendChild(bombProgress);

  function myBombAction() {
    /* o que EU posso fazer agora: 'plant' | 'defuse' | null */
    if (!active() || B.phase !== 'live' || !B.player.alive || !bomb) return null;
    var me = OS.myPlayer();
    if (!me) return null;
    if (bomb.state === 'carried' && bomb.carrierChar === me.char) {
      var sites = bomb.sites || { A: { x: -42, z: 0 }, B: { x: 42, z: 0 } };
      for (var name in sites) {
        if (Math.hypot(B.player.pos.x - sites[name].x, B.player.pos.z - sites[name].z) <=
            (bomb.siteRadius || 11)) return 'plant';
      }
      return null;
    }
    if (bomb.state === 'planted' && me.team === 'militares' &&
        Math.hypot(B.player.pos.x - bomb.x, B.player.pos.z - bomb.z) <= 4.5) return 'defuse';
    return null;
  }
  var holding = null; // 'plant' | 'defuse' enquanto segura
  function startHold() {
    var act = myBombAction();
    if (!act || holding) return;
    holding = act;
    OS.send({ type: 'bombAction', action: act });
  }
  function stopHold() {
    if (!holding) return;
    holding = null;
    OS.send({ type: 'bombAction', action: 'cancel' });
  }
  bombBtn.addEventListener('pointerdown', function (e) { e.preventDefault(); startHold(); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
    bombBtn.addEventListener(ev, stopHold);
  });
  document.addEventListener('keydown', function (e) {
    if (e.code === 'KeyF' && !e.repeat && active()) startHold();
  });
  document.addEventListener('keyup', function (e) {
    if (e.code === 'KeyF') stopHold();
  });

  function updateBombHud() {
    if (!active() || !bomb || B.phase === 'menu') {
      bombHud.style.display = 'none';
      bombBtn.style.display = 'none';
      bombProgress.style.display = 'none';
      return;
    }
    var me = OS.myPlayer();
    var txt = '';
    if (bomb.state === 'planted') {
      var rem = Math.max(0, (bomb.endsAt - Date.now()) / 1000);
      txt = '💣 BOMBA NO SITE ' + bomb.site + ' · ' + Math.ceil(rem) + 's' +
        (me && me.team === 'militares' ? ' · DESARME COM [F]' : ' · DEFENDA!');
    } else if (bomb.state === 'carried' && bomb.carrierChar) {
      var carrier = B.fighterByChar(bomb.carrierChar);
      var iCarry = me && bomb.carrierChar === me.char;
      txt = iCarry
        ? '💣 VOCÊ ESTÁ COM A BOMBA · PLANTE NO SITE A OU B COM [F]'
        : (me && me.team === 'insurgentes'
          ? '💣 BOMBA COM ' + (carrier ? carrier.cfg.name : 'EQUIPE') + ' · ESCOLTE ATÉ A/B'
          : '💣 DEFENDA OS SITES A E B');
    }
    bombHud.textContent = txt;
    bombHud.style.display = txt && B.phase === 'live' ? 'block' : 'none';
    var act = myBombAction();
    bombBtn.textContent = act === 'plant' ? '💣 SEGURE [F] PARA PLANTAR'
      : act === 'defuse' ? '🛡 SEGURE [F] PARA DESARMAR' : '';
    bombBtn.style.display = act ? 'block' : 'none';
    if (!act && holding) stopHold();
    /* barra de progresso da ação em andamento */
    if (bomb.action) {
      var total = (bomb.action.type === 'plant' ? bomb.plantSeconds : bomb.defuseSeconds) * 1000;
      var left = Math.max(0, bomb.action.endsAt - Date.now());
      bombProgress.style.display = 'block';
      var fill = $('bombProgressFill');
      if (fill) fill.style.width = Math.min(100, (1 - left / total) * 100) + '%';
    } else {
      bombProgress.style.display = 'none';
      if (holding && bomb.state !== 'carried' && bomb.state !== 'planted') holding = null;
    }
  }

  /* objetivo dos bots (só o dono simula; patrolObjective consulta) */
  window.__bombObjectiveFor = function (f) {
    if (!active() || !OS.isHost || !bomb || B.phase !== 'live') return null;
    if (bomb.state === 'planted') {
      if (f.team === 'militares') return { x: bomb.x, z: bomb.z };
      /* terrorista defende perto da bomba, sem empilhar no mesmo ponto */
      var ang = (f.lane || 0) * 1.15;
      return { x: bomb.x + Math.sin(ang) * 9, z: bomb.z + Math.cos(ang) * 9 };
    }
    if (bomb.state !== 'carried') return null;
    var carrier = B.fighterByChar(bomb.carrierChar);
    var targetSite = 'A';
    if (carrier) {
      var pa = sitePoint('A'), pb = sitePoint('B');
      targetSite = Math.hypot(carrier.pos.x - pa.x, carrier.pos.z - pa.z) <=
        Math.hypot(carrier.pos.x - pb.x, carrier.pos.z - pb.z) ? 'A' : 'B';
    }
    var sp = sitePoint(targetSite);
    if (f.cfg.id === bomb.carrierChar) return sp; // portador vai plantar
    if (f.team === 'insurgentes') {
      var a2 = (f.lane || 0) * 1.3;
      return { x: sp.x + Math.sin(a2) * 8, z: sp.z + Math.cos(a2) * 8 }; // escolta
    }
    /* militares defendem os dois sites, divididos pelo lane */
    var def = (f.lane || 0) % 2 === 0 ? sitePoint('A') : sitePoint('B');
    var a3 = (f.lane || 0) * 1.05;
    return { x: def.x + Math.sin(a3) * 7, z: def.z + Math.cos(a3) * 7 };
  };
  /* bots plantando/defusando (dono anuncia; servidor valida) */
  var botActionSentFor = '';
  function botBombLogic() {
    if (!active() || !OS.isHost || !bomb || B.phase !== 'live' || bomb.action) return;
    if (bomb.state === 'carried' && bomb.carrierChar) {
      var carrier = B.fighterByChar(bomb.carrierChar);
      var me = OS.myPlayer();
      if (!carrier || !carrier.alive || carrier.onlineRemote || (me && carrier.cfg.id === me.char)) return;
      var sites = bomb.sites || { A: { x: -42, z: 0 }, B: { x: 42, z: 0 } };
      for (var name in sites) {
        if (Math.hypot(carrier.pos.x - sites[name].x, carrier.pos.z - sites[name].z) <=
            (bomb.siteRadius || 11) - 2) {
          var key = 'plant:' + carrier.cfg.id + ':' + B.roundNum;
          if (botActionSentFor === key) return;
          botActionSentFor = key;
          OS.send({ type: 'bombAction', action: 'plant', char: carrier.cfg.id });
          return;
        }
      }
    }
    if (bomb.state === 'planted') {
      var defuser = B.fighters.filter(function (f) {
        return f.active && f.alive && !f.isPlayer && !f.onlineRemote &&
          f.team === 'militares' &&
          Math.hypot(f.pos.x - bomb.x, f.pos.z - bomb.z) <= 3.6;
      })[0];
      if (defuser) {
        var key2 = 'defuse:' + defuser.cfg.id + ':' + B.roundNum;
        if (botActionSentFor === key2) return;
        botActionSentFor = key2;
        OS.send({ type: 'bombAction', action: 'defuse', char: defuser.cfg.id });
      }
    }
  }

  /* ================= Espectador: trocar de parceiro ================= */
  var specHud = document.createElement('div');
  specHud.id = 'specHud';
  specHud.style.cssText = 'position:fixed;bottom:170px;left:50%;transform:translateX(-50%);z-index:42;' +
    'display:none;align-items:center;gap:10px;background:rgba(16,17,19,.85);' +
    'border:1px solid rgba(201,154,80,.7);border-radius:12px;padding:8px 12px;' +
    'font-family:Oswald,sans-serif;color:#f0cd8a;letter-spacing:.08em;font-size:16px';
  specHud.innerHTML =
    '<button type="button" id="specPrev" style="padding:8px 14px;border:0;border-radius:8px;' +
    'background:#C99A50;color:#101113;font-family:Oswald,sans-serif;font-size:17px;cursor:pointer">◀</button>' +
    '<span id="specName">ASSISTINDO</span>' +
    '<button type="button" id="specNext" style="padding:8px 14px;border:0;border-radius:8px;' +
    'background:#C99A50;color:#101113;font-family:Oswald,sans-serif;font-size:17px;cursor:pointer">▶</button>';
  document.body.appendChild(specHud);
  function specAllies() {
    return B.fighters.filter(function (f) {
      return f.active && f.alive && !f.isPlayer && f.team === B.selTeam;
    });
  }
  function cycleSpectate(dir) {
    var allies = specAllies();
    if (!allies.length) return;
    var idx = allies.findIndex(function (f) { return f.cfg.id === window.__spectateChar; });
    idx = idx < 0 ? 0 : (idx + dir + allies.length) % allies.length;
    window.__spectateChar = allies[idx].cfg.id;
    updateSpecHud();
  }
  function updateSpecHud() {
    var show = active() && !B.player.alive && B.phase === 'live' && specAllies().length > 0;
    specHud.style.display = show ? 'flex' : 'none';
    if (show) {
      var cur = specAllies().filter(function (f) {
        return f.cfg.id === window.__spectateChar;
      })[0] || specAllies()[0];
      window.__spectateChar = cur.cfg.id;
      $('specName').textContent = '👁 ' + cur.cfg.name + ' · ' + Math.max(0, Math.ceil(cur.hp)) +
        ' HP · [Q/E] OU CLIQUE TROCA';
    }
  }
  $('specPrev').addEventListener('click', function (e) { e.stopPropagation(); cycleSpectate(-1); });
  $('specNext').addEventListener('click', function (e) { e.stopPropagation(); cycleSpectate(1); });
  document.addEventListener('keydown', function (e) {
    if (!active() || B.player.alive || B.phase !== 'live') return;
    if (e.code === 'KeyQ' || e.code === 'ArrowLeft') cycleSpectate(-1);
    else if (e.code === 'KeyE' || e.code === 'ArrowRight') cycleSpectate(1);
  });
  document.addEventListener('mousedown', function (e) {
    if (!active() || B.player.alive || B.phase !== 'live') return;
    if (e.target && e.target.closest && e.target.closest('button')) return;
    cycleSpectate(e.button === 2 ? -1 : 1);
  });

  /* ================= Minimapa: sites A/B + bomba sobre o radar ================= */
  function drawBombOnRadar() {
    var radar = $('radar');
    if (!radar || !active()) return;
    var g = radar.getContext('2d');
    var S = 256, ARENA = B.ARENA || 64, scale = S / (ARENA * 2 + 8);
    function mx(x) { return (x + ARENA + 4) * scale; }
    function mz(z) { return (z + ARENA + 4) * scale; }
    [['A', -42, 0, '#ff8a8e'], ['B', 42, 0, '#8ac2ff']].forEach(function (s) {
      g.strokeStyle = s[3]; g.lineWidth = 2;
      g.beginPath(); g.arc(mx(s[1]), mz(s[2]), 11 * scale, 0, 7); g.stroke();
      g.fillStyle = s[3]; g.font = '900 17px Oswald, sans-serif';
      g.fillText(s[0], mx(s[1]) - 6, mz(s[2]) + 6);
    });
    if (bomb && bomb.state === 'planted') {
      var pulse = 5 + Math.sin(Date.now() / 160) * 2;
      g.fillStyle = '#ff2a2a';
      g.beginPath(); g.arc(mx(bomb.x), mz(bomb.z), pulse, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = '900 13px Oswald, sans-serif';
      g.fillText('💣', mx(bomb.x) - 8, mz(bomb.z) - 9);
    } else if (bomb && bomb.state === 'carried' && bomb.carrierChar) {
      var carrier = B.fighterByChar(bomb.carrierChar);
      if (carrier && carrier.team === B.selTeam) {
        g.fillStyle = '#ffd23d';
        g.beginPath(); g.arc(mx(carrier.pos.x), mz(carrier.pos.z), 4, 0, 7); g.fill();
      }
    }
  }

  /* ================= Visual online: pôr-do-sol + poeira + sombras ================= */
  var visualsApplied = false;
  var extraDust = null;
  function applyVisuals() {
    if (!active()) return;
    try {
      if (B.selMap === 'alhajar') {
        /* céu de pôr-do-sol no deserto, só no online */
        B.scene.background.setHex(0xf2c184);
        if (B.scene.fog) B.scene.fog.color.setHex(0xe8b98a);
        if (B.sun) {
          B.sun.color.setHex(0xffb36b);
          B.sun.position.set(-52, 26, 30); // sol baixo, sombras longas
          if (B.sun.shadow && B.sun.shadow.mapSize) {
            B.sun.shadow.mapSize.set(2048, 2048);
            if (B.sun.shadow.map) { B.sun.shadow.map.dispose(); B.sun.shadow.map = null; }
          }
        }
        if (B.hemi) B.hemi.intensity = 0.72;
        if (B.renderer) B.renderer.toneMappingExposure = 1.16;
      }
      if (!extraDust) {
        var N = 420, pos = new Float32Array(N * 3);
        for (var i = 0; i < N; i++) {
          pos[i * 3] = (Math.random() * 2 - 1) * 64;
          pos[i * 3 + 1] = Math.random() * 9 + 0.2;
          pos[i * 3 + 2] = (Math.random() * 2 - 1) * 64;
        }
        var geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        extraDust = new THREE.Points(geo, new THREE.PointsMaterial({
          color: 0xe8cf9e, size: 0.14, transparent: true, opacity: 0.55, depthWrite: false
        }));
        B.scene.add(extraDust);
      }
      extraDust.visible = true;
      visualsApplied = true;
    } catch (e) { /* visual nunca pode quebrar o jogo */ }
  }
  function restoreVisuals() {
    if (!visualsApplied) return;
    visualsApplied = false;
    if (extraDust) extraDust.visible = false;
    if (siteMarkers) siteMarkers.visible = false;
    if (bombMesh) bombMesh.visible = false;
    bombHud.style.display = 'none';
    bombBtn.style.display = 'none';
    bombProgress.style.display = 'none';
    specHud.style.display = 'none';
    applySkin(); // volta à cor padrão fora do online
    try { B.buildMap(B.selMap); } catch (e) {} // restaura céu/sol do mapa
  }

  /* ================= Loop leve do plus ================= */
  setInterval(function () {
    if (!active()) { restoreVisuals(); return; }
    ensureSiteMarkers();
    updateBombMesh();
    updateBombHud();
    updateSpecHud();
    botBombLogic();
    drawBombOnRadar();
    if (extraDust && extraDust.visible) {
      extraDust.rotation.y += 0.00045; // poeira do deserto derivando
    }
  }, 140);
})();
