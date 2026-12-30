/* TAHADDI — vozes gravadas (pt-BR), diálogos do time, locutor e sensação de abate. */
(function () {
  'use strict';
  var VOICE_OF = { desert: 'm1', shadow: 'm3', nomad: 'm4', viper: 'm5', scorpion: 'm2', dune: 'm4',
    falcon: 'm5', valkyrie: 'f1', ghost: 'm3', rhino: 'm2', sniper: 'm1', atlas: 'm4' };
  var man = null, fish = [], cache = {}, busyUntil = 0, annUntil = 0, lastCat = {}, lastIdx = {}, pending = [];
  var streak = 0, streakAt = 0, roundKills = {}, lastSaid = null;
  fetch('voices/manifest.json').then(function (r) { return r.json(); }).then(function (m) { man = m; }).catch(function () {});

  /* vozes do Fish Audio, se o build as gerou */
  fetch('voices/fish/manifest.json').then(function (r) { return r.ok ? r.json() : null; })
    .then(function (m) { if (m && m.voices) fish = m.voices; }).catch(function () {});
  function file(profile, name) { return (fish.indexOf(profile) >= 0 ? 'fish/' : '') + name; }

  function B() { return window.__tahaddiBridge; }
  function now() { return performance.now() / 1000; }

  function load(name, ac) {
    if (!cache[name]) {
      cache[name] = fetch('voices/' + name + '.mp3').then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); })
        .then(function (a) { return new Promise(function (ok, no) { ac.decodeAudioData(a, ok, no); }); });
      cache[name].catch(function () { delete cache[name]; });
    }
    return cache[name];
  }
  function play(name, vol, radio) {
    var b = B(), ac = b && b.AC;
    if (!ac || vol <= 0.03) return;
    var asked = now();
    load(name, ac).then(function (buf) {
      if (now() - asked > 1.5) return; /* fala atrasada não toca */
      var src = ac.createBufferSource(); src.buffer = buf;
      var g = ac.createGain(); g.gain.value = vol;
      var node = src;
      if (radio) { /* filtro de rádio */
        var hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 320;
        var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3600;
        src.connect(hp); hp.connect(lp); node = lp;
      }
      node.connect(g); g.connect(b.master || ac.destination);
      src.start();
    }).catch(function () {});
  }

  /* quem = lutador, id do personagem ou null (o próprio jogador) */
  function actor(who) {
    var b = B(); if (!b) return null;
    if (who == null || who === b.selChar) return { id: b.selChar, team: b.selTeam, me: true, pos: b.player.pos, alive: b.player.alive };
    var f = typeof who === 'string' ? b.fighterByChar(who) : who;
    if (!f || !f.cfg) return null;
    return { id: f.cfg.id, team: f.team, me: false, pos: f.pos, alive: f.alive, name: f.cfg.name };
  }

  var COOL = { spotted: 6, reload: 9, hurt: 7, kill: 3, headshot: 3, praise: 9, down: 5, nade: 3, flash: 3,
    smoke: 3, ack: 4, plan_flank: 12, plan_hold: 12, plan_push: 12, drop: 8, quad: 20, bomb_defuse: 8, bomb_plant: 8 };
  var URGENT = { down: 1, bomb_plant: 1, bomb_defuse: 1, bomb_go: 1, bomb_defend: 1, last: 1, nade: 1, win: 1, lose: 1, start: 1 };

  /* devolve o texto falado (ou null se ficou calado) */
  function say(cat, who, opts) {
    opts = opts || {};
    var b = B(), a = actor(who);
    if (!b || !man || !a || b.state !== 'playing') return null;
    var lines = man.lines[cat]; if (!lines) return null;
    var t = now(), key = cat;
    if (t - (lastCat[key] || -99) < (COOL[cat] || 2)) return null;
    if (t < busyUntil && !URGENT[cat]) return null;
    var vol = 1, radio = false;
    var mine = a.team === b.selTeam;
    var d = a.me ? 0 : a.pos.distanceTo(b.player.pos);
    if (mine) { radio = !a.me && d > 10; vol = a.me ? 0.75 : 0.95; }
    else { if (d > 24) return null; vol = 0.8 * (1 - d / 28); } /* inimigo só de perto */
    var i = Math.floor(Math.random() * lines.length);
    if (i === lastIdx[key]) i = (i + 1) % lines.length;
    lastIdx[key] = i; lastCat[key] = t; busyUntil = t + 1.6;
    var v = VOICE_OF[a.id] || 'm1';
    play(file(v, v + '_' + cat + '_' + i), vol, radio);
    var text = lines[i].replace('{eu}', 'eu').replace('{so}', v === 'f1' ? 'sozinha' : 'sozinho');
    if (v === 'f1') text = text.replace('Homem caído', 'Aliado caído');
    if (mine) lastSaid = a.id;
    if (mine && !a.me && !opts.quiet && cat !== 'spotted') b.addKillfeed('📻 <b>' + a.name + '</b>: ' + text);
    return text;
  }

  /* resposta de um companheiro, um instante depois */
  function reply(cat, toId, chance, delay) {
    if (Math.random() > chance) return;
    setTimeout(function () {
      var b = B(); if (!b || b.phase !== 'live') return;
      var mates = b.fighters.filter(function (f) { return !f.isPlayer && f.active && f.alive && f.team === b.selTeam && f.cfg.id !== toId; });
      if (mates.length) say(cat, mates[Math.floor(Math.random() * mates.length)]);
    }, delay || 1900);
  }

  function announce(id) {
    var b = B(); if (!b || !man) return;
    var t = now(), wait = Math.max(0, annUntil - t);
    annUntil = t + wait + 1.8;
    setTimeout(function () { play(file('ann', 'ann_' + id), 1, false); }, wait * 1000);
  }

  /* ---- medalha de abate na tela ---- */
  var medal = document.createElement('div');
  medal.id = 'killMedal';
  medal.style.cssText = 'position:fixed;left:50%;top:66%;transform:translate(-50%,0) scale(.7);z-index:30;pointer-events:none;' +
    'opacity:0;transition:opacity .18s,transform .18s;font-family:Oswald,sans-serif;text-align:center;letter-spacing:.14em;' +
    'color:#ffd98a;text-shadow:0 2px 10px #000';
  document.body.appendChild(medal);
  var medalT = null;
  function showMedal(title, sub) {
    medal.innerHTML = '<div style="font-size:26px;font-weight:700">' + title + '</div><div style="font-size:14px;color:#fff">' + sub + '</div>';
    medal.style.opacity = 1; medal.style.transform = 'translate(-50%,0) scale(1)';
    clearTimeout(medalT);
    medalT = setTimeout(function () { medal.style.opacity = 0; medal.style.transform = 'translate(-50%,0) scale(.7)'; }, 1400);
  }
  var low = document.createElement('div');
  low.id = 'lowHp';
  low.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;opacity:0;box-shadow:inset 0 0 140px 30px rgba(170,0,0,.75)';
  document.body.appendChild(low);

  function kill(victim, attacker, headshot) {
    var b = B(); if (!b) return;
    var v = actor(victim), a = attacker === 'player' ? actor(null) : actor(attacker);
    if (!v) return;
    if (a) roundKills[a.id] = (roundKills[a.id] || 0) + 1;
    if (a && a.me) {
      var t = now();
      streak = t - streakAt < 7 ? streak + 1 : 1; streakAt = t;
      var title = streak >= 4 ? 'IMPARÁVEL' : streak === 3 ? 'ABATE TRIPLO' : streak === 2 ? 'ABATE DUPLO' : headshot ? 'NA CABEÇA' : 'ABATE';
      showMedal((headshot ? '🎯 ' : '✦ ') + title, '+' + (headshot ? 90 : 60) + ' créditos do Arsenal');
      if (streak === 2) announce('double'); else if (streak === 3) announce('triple'); else if (streak >= 4) announce('multi');
      else say(headshot ? 'headshot' : 'kill', null);
      reply('praise', b.selChar, 0.4);
    } else if (a && a.team === b.selTeam) {
      say(headshot ? 'headshot' : 'kill', attacker);
    }
    if (v.team === b.selTeam && !v.me) setTimeout(function () {
      var mates = b.fighters.filter(function (f) { return !f.isPlayer && f.active && f.alive && f.team === b.selTeam; });
      if (mates.length) say('down', mates[Math.floor(Math.random() * mates.length)]);
    }, 500);
  }

  var prevPhase = '', planned = 0, lastT = 999, saidLast = false, beat = 0;
  setInterval(function () {
    var b = B(); if (!b) return;
    var playing = b.state === 'playing', ph = playing ? b.phase : '';
    if (ph !== prevPhase) {
      if (ph === 'live') { roundKills = {}; streak = 0; saidLast = false; planned = now() + 3; lastT = 999; }
      if (ph === 'over') {
        var best = null; Object.keys(roundKills).forEach(function (id) { if (!best || roundKills[id] > roundKills[best]) best = id; });
        if (best) { var c = b.charById(best); setTimeout(function () { showMedal('★ DESTAQUE DA RODADA', (c ? c.name : best) + ' · ' + roundKills[best] + ' abate(s)'); }, 900); }
      }
      prevPhase = ph;
    }
    var hp = playing && b.player.alive ? b.player.hp : 100;
    if (ph === 'live' && hp < 35) {
      beat += 0.25; low.style.opacity = (0.35 + 0.35 * Math.abs(Math.sin(beat * 3))).toFixed(2);
    } else low.style.opacity = 0;
    if (ph !== 'live') return;
    /* cada bot conta o que vai fazer: cada rodada soa diferente */
    if (planned && now() > planned) {
      planned = 0;
      var mates = b.fighters.filter(function (f) { return !f.isPlayer && f.active && f.alive && f.team === b.selTeam; });
      var m = mates[Math.floor(Math.random() * mates.length)];
      if (m) {
        say(m.tactic === 'flanco' ? 'plan_flank' : m.tactic === 'tocaia' || m.tactic === 'guarda' ? 'plan_hold' : 'plan_push', m);
        reply('ack', m.cfg.id, 0.8, 2000);
      }
    }
    var left = b.roundTimer;
    if (!(window.__bombPlanted && window.__bombPlanted())) {
      if (lastT > 60 && left <= 60) announce('minute');
      if (lastT > 30 && left <= 30) announce('thirty');
    }
    lastT = left;
    if (!saidLast && b.player.alive && b.aliveCount(b.selTeam) === 1 && b.aliveCount(b.enemyTeam(b.selTeam)) > 0) {
      saidLast = true; say('last', null);
    }
  }, 250);

  window.TahaddiVoice = {
    say: say, reply: reply, announce: announce, kill: kill,
    get ready() { return !!man; },
    /* rádio vindo de outro jogador no online */
    radio: function (charId) { return say('spotted', charId); }
  };
})();
