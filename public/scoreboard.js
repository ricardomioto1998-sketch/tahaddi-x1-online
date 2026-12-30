/* TAHADDI — placar da partida: segure TAB para ver nome, abates e mortes. */
(function () {
  'use strict';
  var stats = {};
  function st(id) { return stats[id] || (stats[id] = { k: 0, d: 0 }); }
  function B() { return window.__tahaddiBridge; }

  var box = document.createElement('div');
  box.id = 'scoreboard';
  box.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:60;display:none;pointer-events:none;' +
    'width:min(560px,94vw);max-height:92vh;overflow:hidden;background:rgba(12,13,16,.93);border:1px solid rgba(240,205,138,.45);' +
    'border-radius:12px;padding:14px 16px;color:#f2ead8;font:15px/1.5 Oswald,Arial,sans-serif;letter-spacing:.05em';
  document.body.appendChild(box);

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  function render() {
    var b = B(); if (!b) return;
    var online = window.__tahaddiOnlineState, humans = {};
    if (online && online.inMatch && online.room) online.room.players.forEach(function (p) { humans[p.char] = p.name; });
    var rows = [];
    b.fighters.forEach(function (f) {
      var me = f.cfg.id === b.selChar;
      if (!f.active && !me) return;
      var who = humans[f.cfg.id];
      rows.push({ team: me ? b.selTeam : f.team, me: me, alive: me ? b.player.alive : f.alive,
        name: who ? who + ' (' + f.cfg.name + ')' : f.cfg.name + (me ? ' (você)' : ''),
        k: st(f.cfg.id).k, d: st(f.cfg.id).d });
    });
    var other = b.enemyTeam(b.selTeam);
    var html = '<div style="text-align:center;font-size:19px;color:#f0cd8a;margin-bottom:6px">PLACAR · ' +
      b.score.me + ' — ' + b.score.enemy + '</div>';
    [b.selTeam, other].forEach(function (team) {
      var t = b.TEAMS[team];
      html += '<table style="width:100%;border-collapse:collapse;margin-top:8px"><tr style="color:' +
        (team === b.selTeam ? '#8fd18f' : '#ff8f8f') + ';border-bottom:1px solid #4a4438"><th style="text-align:left">' +
        esc(t ? t.name : team) + '</th><th style="width:70px">ABATES</th><th style="width:70px">MORTES</th></tr>';
      rows.filter(function (r) { return r.team === team; })
        .sort(function (x, y) { return y.k - x.k || x.d - y.d; })
        .forEach(function (r) {
          html += '<tr style="' + (r.me ? 'background:rgba(240,205,138,.16);' : '') + (r.alive ? '' : 'opacity:.5;') +
            '"><td>' + (r.alive ? '' : '✖ ') + esc(r.name) + '</td><td style="text-align:center">' + r.k +
            '</td><td style="text-align:center">' + r.d + '</td></tr>';
        });
      html += '</table>';
    });
    box.innerHTML = html;
  }

  var timer = null;
  function show() {
    var b = B(); if (!b || b.state !== 'playing' || timer) return;
    render(); box.style.display = 'block'; timer = setInterval(function () {
      if (B().state !== 'playing') hide(); else render();
    }, 300);
  }
  function hide() { clearInterval(timer); timer = null; box.style.display = 'none'; }

  document.addEventListener('keydown', function (e) {
    var b = B();
    if (e.code !== 'Tab' || !b || b.state !== 'playing') return;
    e.preventDefault(); show();
  });
  document.addEventListener('keyup', function (e) { if (e.code === 'Tab') { if (timer) e.preventDefault(); hide(); } });
  window.addEventListener('blur', hide);

  window.TahaddiScore = {
    reset: function () { stats = {}; },
    /* vitima: lutador ou null (você); autor: 'player', lutador ou nada */
    kill: function (victim, attacker) {
      var b = B(); if (!b) return;
      var v = victim ? victim.cfg.id : b.selChar;
      var a = attacker === 'player' ? b.selChar : attacker && attacker.cfg.id;
      st(v).d++;
      if (a && a !== v) st(a).k++;
    }
  };
})();
