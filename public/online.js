/* TAHADDI Online — camada multiplayer sobre o jogo base.
   Salas abertas públicas (lista em tempo real) + salas por código
   (abertas ou privadas), tamanhos X1/4x4/5x5/6x6, lobby, sincronização
   de jogadores/bots, dano e fases coordenadas pelo servidor (server.js). */
(function () {
  'use strict';
  var B = window.__tahaddiBridge;
  if (!B) return;

  var ws = null;
  var connectCbs = [];
  var myId = null;
  var room = null;          // estado do lobby vindo do servidor
  var openRooms = [];       // lista de salas abertas vinda do servidor
  var inMatch = false;
  var isHost = false;
  var serverPhase = 'lobby';
  var bypass = { begin: false, end: false, after: false };
  var remoteTargets = {};   // char -> estado recebido
  var lastStateSent = 0;
  var lastBotsSent = 0;
  var deathSentFor = {};    // char -> round já avisado
  var applyingRemoteGrenade = false;
  var pendingDrop = false;    // X aguardando ack do servidor
  var pendingPickup = null;   // id do drop aguardando grant
  var bomb = null;            // estado da bomba vindo do servidor
  var explodedRound = false;  // rodada explodiu (tempo/bomba): limpa loadout de morto
  /* estado compartilhado com online-plus.js (bomba, espectador, progresso) */
  window.__tahaddiOnlineState = {
    get inMatch() { return inMatch; },
    get isHost() { return isHost; },
    get bomb() { return bomb; },
    get room() { return room; },
    get myId() { return myId; },
    myPlayer: function () { return myPlayer(); },
    send: function (obj) { send(obj); }
  };
  function setBomb(b) {
    if (b) bomb = b;
    if (window.__onBombState) window.__onBombState(bomb);
  }

  /* ---------------- UI ---------------- */
  var css = document.createElement('style');
  css.textContent = [
    '#onlineUI{position:fixed;inset:0;z-index:60;display:none;align-items:flex-start;justify-content:center;',
    'background:radial-gradient(120% 120% at 50% 20%,rgba(38,55,70,.78),rgba(8,8,10,.96));padding:14px;overflow:auto}',
    '#onlineCard{position:relative;margin:auto;height:max-content;flex:0 0 auto;width:min(680px,100%);background:linear-gradient(180deg,rgba(38,55,70,.96),rgba(13,14,16,.97));border:1px solid #C99A50;border-radius:14px;',
    'padding:20px 20px 16px;color:#f2ead8;font-family:Rajdhani,"Segoe UI",system-ui,sans-serif;box-shadow:0 18px 60px rgba(0,0,0,.6)}',
    '#onlineCard h1{margin:0;font-family:Oswald,sans-serif;letter-spacing:.06em;font-size:30px}',
    '#onlineCard h1 em{color:#C99A50;font-style:normal}',
    '.onlineBrand{display:flex;justify-content:center;margin:-4px 42px 2px}',
    '.onlineBrand img{width:min(300px,72vw);max-height:190px;object-fit:contain;filter:drop-shadow(0 12px 20px rgba(0,0,0,.65))}',
    '#onlineCard .onlineTitle{text-align:center;font-family:Oswald,sans-serif;letter-spacing:.24em;color:#f0cd8a;font-size:15px;margin:0 0 4px}',
    '#onlineCard .sub{color:#B7B5AC;margin:2px 0 14px;font-size:16px}',
    '#onlineCard label{display:block;font-size:13px;letter-spacing:.12em;color:#C99A50;margin:10px 0 4px;font-weight:700}',
    '#onlineCard input,#onlineCard select{width:100%;padding:10px 12px;border-radius:8px;border:1px solid #4a4438;',
    'background:#141519;color:#f2ead8;font-size:17px;font-family:inherit}',
    '.oRow{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
    '@media(max-width:560px){.oRow{grid-template-columns:1fr}}',
    '.oBtn{width:100%;margin-top:12px;padding:13px;border:0;border-radius:9px;background:#C99A50;color:#101113;',
    'font-family:Oswald,sans-serif;font-size:18px;letter-spacing:.08em;cursor:pointer}',
    '.oBtn.sec{background:#232428;color:#f2ead8;border:1px solid #4a4438}',
    '.oBtn:disabled{opacity:.45;cursor:not-allowed}',
    '#oClose{position:absolute;top:10px;right:12px;width:42px;height:42px;border-radius:50%;border:1px solid #C99A50;background:rgba(201,154,80,.16);color:#f0cd8a;font-size:24px;line-height:1;cursor:pointer;z-index:2}',
    '#oClose:hover{background:rgba(201,154,80,.4);color:#fff}',
    '#onlineErr{color:#ff9a9e;min-height:20px;margin-top:8px;font-weight:600}',
    '#roomCode{font-family:Oswald,sans-serif;font-size:40px;letter-spacing:.28em;color:#f0cd8a;text-align:center;margin:4px 0}',
    '.teamCols{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px}',
    '.teamBox{border:1px solid #3a362c;border-radius:10px;padding:10px;min-height:120px}',
    '.teamBox h3{margin:0 0 8px;font-family:Oswald,sans-serif;font-size:16px;letter-spacing:.08em}',
    '.pRow{display:flex;justify-content:space-between;padding:5px 7px;border-radius:6px;background:rgba(255,255,255,.04);margin-bottom:5px;font-size:16px}',
    '.pRow.me{outline:1px solid #C99A50}.pRow .tag{color:#B7B5AC;font-size:13px}',
    '.charPick{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}',
    '.charPick button{padding:7px 10px;border-radius:7px;border:1px solid #4a4438;background:#1b1c20;color:#f2ead8;cursor:pointer;font-family:inherit;font-weight:700}',
    '.charPick button.sel{background:#C99A50;color:#101113}',
    '.charPick button:disabled{opacity:.35;cursor:not-allowed}',
    '.oCharGrid{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-top:6px}',
    '@media(max-width:560px){.oCharGrid{grid-template-columns:repeat(3,1fr)}}',
    '.oCharCard{border:2px solid #4a4438;border-radius:10px;background:radial-gradient(75% 55% at 50% 30%,rgba(201,154,80,.18),rgba(16,17,19,.9) 78%);padding:6px 2px 5px;text-align:center;color:#f2ead8;cursor:pointer;min-width:0}',
    '.oCharCard .fig{height:86px}.oCharCard .fig svg{height:100%;display:block;margin:0 auto;overflow:visible}',
    '.oCharCard .nm{font-family:Oswald,sans-serif;font-size:13px;font-weight:700;letter-spacing:.06em;color:#fff;overflow:hidden;text-overflow:ellipsis}',
    '.oCharCard.sel{border-color:#f0cd8a;background:radial-gradient(75% 55% at 50% 30%,rgba(201,154,80,.45),rgba(16,17,19,.95) 78%)}',
    '.oCharCard.sel .nm{color:#f0cd8a}',
    '.oCharCard:disabled{opacity:.35;cursor:not-allowed}',
    '.oTeamLab{font-family:Oswald,sans-serif;font-size:12px;letter-spacing:.26em;color:#f0cd8a;font-weight:700;margin:10px 2px 2px}',
    '#oRoomList{display:flex;flex-direction:column;gap:7px;max-height:300px;overflow:auto;margin-top:4px}',
    '.roomRow{display:flex;align-items:center;gap:10px;padding:9px 11px;border:1px solid #4a4438;border-radius:10px;background:rgba(255,255,255,.045)}',
    '.roomRow .rMain{flex:1;min-width:0}.roomRow .rName{font-family:Oswald,sans-serif;font-size:18px;letter-spacing:.05em;color:#f0cd8a}',
    '.roomRow .rMeta{color:#B7B5AC;font-size:14px;line-height:1.25}',
    '.roomRow .rJoin{flex:0 0 auto;padding:10px 16px;border:0;border-radius:8px;background:#C99A50;color:#101113;',
    'font-family:Oswald,sans-serif;font-size:16px;letter-spacing:.06em;cursor:pointer}',
    '.roomRow .rJoin:disabled{opacity:.4;cursor:not-allowed;background:#232428;color:#B7B5AC;border:1px solid #4a4438}',
    '#onlineHud{position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:40;background:rgba(16,17,19,.75);',
    'border:1px solid rgba(201,154,80,.6);color:#f0cd8a;border-radius:999px;padding:3px 14px;font-family:Oswald,sans-serif;',
    'letter-spacing:.12em;font-size:13px;pointer-events:none;display:none}'
  ].join('');
  document.head.appendChild(css);

  var ui = document.createElement('div');
  ui.id = 'onlineUI';
  ui.innerHTML =
    '<div id="onlineCard">' +
    '<button type="button" id="oClose" aria-label="Fechar e voltar ao menu" title="Fechar">×</button>' +
    '<div class="onlineBrand"><img src="tahaddi-logo.png" alt="TAHADDI"></div>' +
    '<div class="onlineTitle">MODO ONLINE</div>' +
    '<div class="sub">Entre direto numa sala aberta, crie a sua (aberta ou privada) e mande o código, ou entre com um código.</div>' +
    '<div id="onlineHome">' +
      '<button type="button" class="oBtn" id="oQuick" style="font-size:20px;padding:14px">⚡ PARTIDA RÁPIDA</button>' +
      '<div class="sub" style="text-align:center">Um toque: entra numa sala com vaga (ou cria uma) e já começa.</div>' +
      '<label>SEU NOME</label><input id="oName" maxlength="18" placeholder="Ex.: Ricardo">' +
      '<div class="oRow"><div><label>TIME</label><select id="oTeam">' +
        '<option value="insurgentes">Terroristas</option><option value="militares">Militares</option></select></div>' +
      '<div><label>PERSONAGEM — CLIQUE PARA ESCOLHER</label>' +
        '<input type="hidden" id="oChar"></div></div>' +
      '<div id="oCharGrid"></div>' +
      '<label>SALAS ABERTAS — ENTRE DIRETO</label>' +
      '<div id="oConnStatus" class="sub">Conectando ao servidor…</div>' +
      '<div id="oRoomList">' + [1,2,3,4,5,6].map(function(n){return '<div class="roomRow"><div class="rMain"><div class="rName">Sala '+n+'</div><div class="rMeta">Carregando jogadores…</div></div><button type="button" class="rJoin" disabled>ENTRAR</button></div>';}).join('') + '</div>' +
      '<div class="oRow"><div><label>MODO DA SALA</label><select id="oMode">' +
        '<option value="bots">Multiplayer com bots (completa o tamanho)</option>' +
        '<option value="amigos">Só amigos (sem bots)</option></select></div>' +
      '<div><label>MAPA</label><select id="oMap">' +
        '<option value="alhajar">AL-HAJAR</option><option value="dubai">DUBAI</option><option value="qatar">QATAR</option><option value="floresta">FLORESTA</option></select></div></div>' +
      '<div class="oRow"><div><label>TAMANHO DA SALA</label><select id="oSize">' +
        '<option value="1">X1 (1x1)</option><option value="4">4x4</option>' +
        '<option value="5" selected>5x5</option><option value="6">6x6</option></select></div>' +
      '<div><label>VISIBILIDADE</label><select id="oVisibility">' +
        '<option value="public" selected>Aberta (aparece na lista)</option>' +
        '<option value="private">Privada (só com o código)</option></select></div></div>' +
      '<label>DIFICULDADE DOS BOTS</label><select id="oDiff">' +
        '<option value="facil">Fácil</option><option value="normal" selected>Normal</option>' +
        '<option value="dificil">Difícil</option><option value="insano">Insano</option></select>' +
      '<button class="oBtn" id="oCreate">CRIAR SALA</button>' +
      '<label style="margin-top:18px">JÁ TEM UM CÓDIGO?</label>' +
      '<div class="oRow"><input id="oCode" maxlength="6" placeholder="CÓDIGO" style="text-transform:uppercase;letter-spacing:.3em;text-align:center">' +
      '<button class="oBtn sec" id="oJoin" style="margin-top:0">ENTRAR NA SALA</button></div>' +
      '<button class="oBtn sec" id="oSolo">◀ VOLTAR AO MODO CASUAL</button>' +
    '</div>' +
    '<div id="onlineLobby" style="display:none">' +
      '<div class="sub" style="text-align:center;margin-bottom:0">CÓDIGO DA SALA — MANDE PARA OS AMIGOS</div>' +
      '<div id="roomCode">------</div>' +
      '<button class="oBtn sec" id="oCopy">COPIAR LINK COM O CÓDIGO</button>' +
      '<div id="lobbyInfo" class="sub" style="text-align:center;margin-top:10px"></div>' +
      '<div class="teamCols"><div class="teamBox"><h3>TERRORISTAS</h3><div id="teamIns"></div></div>' +
      '<div class="teamBox"><h3>MILITARES</h3><div id="teamMil"></div></div></div>' +
      '<label>TROCAR DE TIME / PERSONAGEM — CLIQUE PARA ESCOLHER</label>' +
      '<div id="charPick"></div>' +
      '<div id="hostControls">' +
        '<div class="oRow"><div><label>MODO</label><select id="lMode">' +
          '<option value="bots">Multiplayer com bots</option><option value="amigos">Só amigos (sem bots)</option></select></div>' +
        '<div><label>MAPA</label><select id="lMap"><option value="alhajar">AL-HAJAR</option>' +
          '<option value="dubai">DUBAI</option><option value="qatar">QATAR</option><option value="floresta">FLORESTA</option></select></div></div>' +
        '<div class="oRow"><div><label>TAMANHO DA SALA</label><select id="lSize">' +
          '<option value="1">X1 (1x1)</option><option value="4">4x4</option>' +
          '<option value="5">5x5</option><option value="6">6x6</option></select></div>' +
        '<div><label>DIFICULDADE DOS BOTS</label><select id="lDiff"><option value="facil">Fácil</option>' +
          '<option value="normal">Normal</option><option value="dificil">Difícil</option><option value="insano">Insano</option></select></div></div>' +
        '<button class="oBtn" id="oStart">COMEÇAR A PARTIDA</button>' +
      '</div>' +
      '<div id="waitHost" class="sub" style="text-align:center;margin-top:12px">Esperando o dono da sala começar…</div>' +
      '<button class="oBtn sec" id="oLeave">SAIR DA SALA</button>' +
    '</div>' +
    '<div id="onlineErr"></div>' +
    '</div>';
  document.body.appendChild(ui);
  var hud = document.createElement('div');
  hud.id = 'onlineHud';
  document.body.appendChild(hud);

  function $(id) { return document.getElementById(id); }
  function err(msg) { $('onlineErr').textContent = msg || ''; }

  function teamDisplayName(team) {
    return (B.TEAMS && B.TEAMS[team] && B.TEAMS[team].name) ||
      (team === 'insurgentes' ? 'TERRORISTAS' : 'MILITARES');
  }
  function charCardHtml(c, sel, dis) {
    return '<button type="button" class="oCharCard' + (sel ? ' sel' : '') + '" data-char="' + c.id +
      '" data-team="' + c.team + '"' + (dis ? ' disabled' : '') + ' aria-pressed="' + !!sel + '">' +
      '<div class="fig">' + (B.charFigureSVG ? B.charFigureSVG(c) : '') + '</div>' +
      '<div class="nm">' + c.name + '</div></button>';
  }
  function fillChars() {
    var team = $('oTeam').value;
    var current = $('oChar').value;
    var cur = B.CHARACTERS.filter(function (c) { return c.id === current; })[0];
    if (!cur || cur.team !== team) {
      cur = B.CHARACTERS.filter(function (c) { return c.team === team; })[0];
      $('oChar').value = cur.id;
    }
    $('oCharGrid').innerHTML = [team].map(function (t) {
      return '<div class="oTeamLab">' + teamDisplayName(t) + '</div><div class="oCharGrid">' +
        B.CHARACTERS.filter(function (c) { return c.team === t; })
          .map(function (c) { return charCardHtml(c, c.id === $('oChar').value, false); }).join('') +
        '</div>';
    }).join('');
    Array.prototype.forEach.call($('oCharGrid').querySelectorAll('.oCharCard'), function (card) {
      card.addEventListener('click', function () {
        $('oTeam').value = card.getAttribute('data-team');
        $('oChar').value = card.getAttribute('data-char');
        fillChars();
      });
    });
    /* sincroniza a escolha do menu solo */
    B.selTeam = $('oTeam').value; B.selChar = $('oChar').value;
    document.querySelectorAll('.teamBtn').forEach(function (b) {
      b.classList.toggle('sel', b.getAttribute('data-team') === B.selTeam);
    });
    B.renderCharGrid();
  }
  window.__tahaddiOnlineCharSync = function (team, charId) {
    if ($('oTeam').value !== team) $('oTeam').value = team;
    if (charId) $('oChar').value = charId;
    fillChars();
  };
  $('oTeam').addEventListener('change', fillChars);
  fillChars();
  try {
    var saved = localStorage.getItem('tahaddi-name');
    if (saved) $('oName').value = saved;
    var codeParam = new URLSearchParams(location.search).get('sala');
    if (codeParam) { $('oCode').value = codeParam.toUpperCase().slice(0, 6); setTimeout(function(){ if (B.showToast) B.showToast('CÓDIGO DA SALA RECEBIDO — CLIQUE EM MODO ONLINE PARA ENTRAR'); }, 600); }
  } catch (e) { /* sem localStorage */ }

  /* ---------------- Conexão ---------------- */
  var reconnectTimer = null;
  var reconnectInfo = null;
  function connect(cb) {
    if (ws && ws.readyState === 1) { if (cb) cb(); return; }
    if (ws && ws.readyState === 0) { if (cb) connectCbs.push(cb); return; }
    if (cb) connectCbs.push(cb);
    var proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
    ws = new WebSocket(proto + location.host);
    ws.onopen = function () {
      err('');
      var cbs = connectCbs; connectCbs = [];
      cbs.forEach(function (fn) { fn(); });
    };
    ws.onmessage = function (ev) {
      var msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      handle(msg);
    };
    ws.onclose = function () {
      ws = null;
      var meBefore = myPlayer();
      reconnectInfo = room && room.code ? {
        code: room.code,
        name: $('oName').value || (meBefore && meBefore.name) || 'Jogador',
        team: meBefore ? meBefore.team : $('oTeam').value,
        char: meBefore ? meBefore.char : $('oChar').value,
        wasInMatch: inMatch
      } : null;
      if (inMatch) {
        B.showToast('CONEXÃO COM O SERVIDOR CAIU — TENTANDO RECONECTAR…');
        inMatch = false;
        hud.style.display = 'none';
      } else if (room) err('Conexão caiu — reconectando e voltando para a sala…');
      clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(function () {
        connect(function () {
          err('');
          send({ type: 'listRooms' });
          if (reconnectInfo) {
            /* volta para a mesma sala: lobby ou partida em andamento */
            send({
              type: 'join', code: reconnectInfo.code, rejoin: true,
              name: reconnectInfo.name, team: reconnectInfo.team, char: reconnectInfo.char
            });
          }
        });
      }, 1800);
    };
    ws.onerror = function () { try { ws.close(); } catch (e) {} };
  }
  function send(obj) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
  }
  function myPlayer() {
    if (!room) return null;
    return room.players.filter(function (p) { return p.id === myId; })[0] || null;
  }

  function sizeLabel(size) { return size === 1 ? 'X1 (1x1)' : size + 'x' + size; }
  function mapLabel(map) { return map === 'alhajar' ? 'AL-HAJAR' : String(map || '').toUpperCase(); }
  function esc(t) { return String(t || '').replace(/</g, '&lt;'); }
  function charName(id) {
    var c = B.charById ? B.charById(id) : null;
    return c ? c.name : String(id || '').toUpperCase();
  }
  function renderRoomList() {
    var box = $('oRoomList');
    if (!box) return;
    if (!openRooms.length) {
      box.innerHTML = '<div class="sub">Nenhuma sala aberta agora — crie uma aberta abaixo.</div>';
      return;
    }
    var phaseLabel = { lobby: 'ESPERANDO JOGADORES', buy: 'COMPRANDO', live: 'EM PARTIDA', over: 'FIM DE RODADA', explode: 'MAPA EXPLODINDO' };
    box.innerHTML = openRooms.map(function (r) {
      var full = r.vacancies <= 0;
      var inMatchRoom = r.phase !== 'lobby';
      var btn = full ? 'CHEIA' : (inMatchRoom ? 'EM PARTIDA' : 'ENTRAR');
      return '<div class="roomRow"><div class="rMain">' +
        '<div class="rName">' + esc(r.name) + '</div>' +
        '<div class="rMeta">' + r.players + '/' + r.maxPlayers + ' jogadores · ' +
          (r.sizeLabel || sizeLabel(r.size)) + ' · ' +
          (r.mode === 'amigos' ? 'Só amigos (sem bots)' : 'Com bots') + ' · Mapa ' + mapLabel(r.map) +
          '<br>' + (phaseLabel[r.phase] || r.phase) + ' · ' +
          (full ? 'sem vagas' : r.vacancies + (r.vacancies === 1 ? ' vaga' : ' vagas')) +
          ' (Terroristas ' + r.teamCounts.insurgentes + '/' + r.size +
          ' · Militares ' + r.teamCounts.militares + '/' + r.size + ')</div></div>' +
        '<button type="button" class="rJoin" data-code="' + esc(r.code) + '"' +
          (full || inMatchRoom ? ' disabled' : '') + '>' + btn + '</button></div>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('.rJoin'), function (btnEl) {
      btnEl.addEventListener('click', function () { joinRoomByCode(btnEl.getAttribute('data-code')); });
    });
  }
  function joinRoomByCode(code) {
    try { localStorage.setItem('tahaddi-name', $('oName').value); } catch (e) {}
    connect(function () {
      send({
        type: 'join', code: String(code || '').toUpperCase(), name: $('oName').value,
        team: $('oTeam').value, char: $('oChar').value
      });
    });
  }
  $('oCreate').addEventListener('click', function () {
    try { localStorage.setItem('tahaddi-name', $('oName').value); } catch (e) {}
    connect(function () {
      send({
        type: 'create', name: $('oName').value, team: $('oTeam').value,
        char: $('oChar').value, mode: $('oMode').value, map: $('oMap').value,
        difficulty: $('oDiff').value, size: parseInt($('oSize').value, 10),
        visibility: $('oVisibility').value
      });
    });
  });
  $('oJoin').addEventListener('click', function () { joinRoomByCode($('oCode').value); });
  /* partida rápida: sala com bots, no lobby, com vaga (de preferência no mapa escolhido) */
  var quickStart = false;
  $('oQuick').addEventListener('click', function () {
    if (!$('oName').value) $('oName').value = 'Jogador';
    var map = (B.selMap || 'alhajar');
    connect(function () {
      var open = openRooms.filter(function (r) { return r.phase === 'lobby' && r.mode === 'bots' && r.vacancies > 0 && r.map === map; })
        .sort(function (a, b) { return b.players - a.players; });
      quickStart = true;
      if (open.length) joinRoomByCode(open[0].code);
      else send({
        type: 'create', name: $('oName').value, team: $('oTeam').value, char: $('oChar').value,
        mode: 'bots', map: map, difficulty: 'normal', size: 5, visibility: 'public'
      });
    });
  });
  function openOnlinePanel() {
    /* sincroniza com as escolhas da tela principal (mapa/time/personagem) */
    try {
      if (B.selMap) $('oMap').value = B.selMap;
      if (B.selTeam && B.selChar) window.__tahaddiOnlineCharSync(B.selTeam, B.selChar);
    } catch (e) {}
    ui.style.display = 'flex';
    err('');
    /* conecta já ao abrir para receber (e manter atualizada) a lista de salas abertas */
    connect(function () { send({ type: 'listRooms' }); });
  }
  function closeOnlinePanel() { ui.style.display = 'none'; }
  window.__tahaddiOpenOnline = openOnlinePanel;
  window.__tahaddiCloseOnline = closeOnlinePanel;
  var btnOnline = document.getElementById('btnOnline');
  if (btnOnline) {
    btnOnline.style.display = '';
    btnOnline.addEventListener('click', openOnlinePanel);
  }
  /* conecta já ao carregar a página: lista de salas pronta ao abrir o painel */
  connect(function () {
    var st = $('oConnStatus'); if (st) st.textContent = 'Conectado — salas abertas em tempo real:';
    send({ type: 'listRooms' });
  });
  $('oClose').addEventListener('click', closeOnlinePanel);
  document.addEventListener('keydown', function (e) {
    if (e.code === 'Escape' && ui.style.display !== 'none' && !inMatch) closeOnlinePanel();
  });
  $('oSolo').addEventListener('click', closeOnlinePanel);
  $('oLeave').addEventListener('click', function () {
    if (B.setMatchEndsAt) B.setMatchEndsAt(null);
    send({ type: 'leave' });
    room = null; inMatch = false; window.__tahaddiOnlineActive = false;
    $('onlineLobby').style.display = 'none';
    $('onlineHome').style.display = 'block';
    hud.style.display = 'none';
    connect(function () { send({ type: 'listRooms' }); });
  });
  $('oCopy').addEventListener('click', function () {
    if (!room) return;
    var link = location.origin + location.pathname + '?sala=' + room.code;
    if (navigator.clipboard) navigator.clipboard.writeText(link);
    $('oCopy').textContent = 'LINK COPIADO: ' + link;
    setTimeout(function () { $('oCopy').textContent = 'COPIAR LINK COM O CÓDIGO'; }, 3000);
  });
  $('oStart').addEventListener('click', function () { send({ type: 'start' }); });
  ['lMode', 'lMap', 'lDiff', 'lSize'].forEach(function (id) {
    $(id).addEventListener('change', function () {
      send({
        type: 'lobbyUpdate', mode: $('lMode').value, map: $('lMap').value,
        difficulty: $('lDiff').value, size: parseInt($('lSize').value, 10)
      });
    });
  });

  function renderLobby() {
    if (!room) return;
    $('onlineHome').style.display = 'none';
    $('onlineLobby').style.display = 'block';
    $('roomCode').textContent = room.code;
    isHost = room.hostId === myId;
    $('hostControls').style.display = isHost ? 'block' : 'none';
    $('waitHost').style.display = isHost ? 'none' : 'block';
    var size = room.size || 5;
    $('lMode').value = room.mode; $('lMap').value = room.map; $('lDiff').value = room.difficulty;
    if ($('lSize')) $('lSize').value = String(size);
    var vacancies = Math.max(0, size * 2 - room.players.length);
    $('lobbyInfo').textContent =
      (room.name ? room.name + ' · ' : '') + sizeLabel(size) + ' · ' +
      (room.mode === 'amigos' ? 'Só amigos — sem bots' : 'Com bots completando ' + sizeLabel(size)) +
      ' · Mapa ' + mapLabel(room.map) + ' · ' + room.players.length + '/' + (size * 2) +
      ' jogadores · ' + vacancies + (vacancies === 1 ? ' vaga' : ' vagas') +
      ' · ' + (room.visibility === 'public' ? 'sala aberta' : 'sala privada');
    function botCharIds(team) {
      if (room.mode !== 'bots') return [];
      if (Array.isArray(room.bots)) {
        return room.bots.filter(function (id) {
          var c = B.CHARACTERS.filter(function (x) { return x.id === id; })[0];
          return c && c.team === team;
        });
      }
      var humansTeam = room.players.filter(function (p) { return p.team === team; }).length;
      var taken = room.players.map(function (p) { return p.char; });
      return B.CHARACTERS.filter(function (c) { return c.team === team && taken.indexOf(c.id) < 0; })
        .slice(0, Math.max(0, size - humansTeam)).map(function (c) { return c.id; });
    }
    function rows(team) {
      var humans = room.players.filter(function (p) { return p.team === team; });
      var html = humans.map(function (p) {
        return '<div class="pRow' + (p.id === myId ? ' me' : '') + '"><span>' +
          p.name.replace(/</g, '&lt;') + (p.host ? ' 👑' : '') + '</span><span class="tag">' +
          charName(p.char) + '</span></div>';
      }).join('');
      var bots = botCharIds(team);
      html += bots.map(function (id) {
        return '<div class="pRow"><span>BOT</span><span class="tag">' + charName(id) + '</span></div>';
      }).join('');
      var openSlots = Math.max(0, size - humans.length - bots.length);
      for (var i = 0; i < openSlots; i++) {
        html += '<div class="pRow"><span style="color:#B7B5AC">VAGA ABERTA</span><span class="tag">' +
          humans.length + '/' + size + '</span></div>';
      }
      return html || '<div class="pRow"><span>—</span></div>';
    }
    $('teamIns').innerHTML = rows('insurgentes');
    $('teamMil').innerHTML = rows('militares');
    var taken = room.players.filter(function (p) { return p.id !== myId; }).map(function (p) { return p.char; });
    var me = myPlayer();
    $('charPick').innerHTML = ['insurgentes', 'militares'].map(function (t) {
      return '<div class="oTeamLab">' + teamDisplayName(t) + '</div><div class="oCharGrid">' +
        B.CHARACTERS.filter(function (c) { return c.team === t; }).map(function (c) {
          var teamFull = me && c.team !== me.team &&
            room.players.filter(function (p) { return p.team === c.team; }).length >= size;
          var dis = taken.indexOf(c.id) >= 0 || teamFull;
          var sel = me && me.char === c.id;
          return charCardHtml(c, sel, dis);
        }).join('') + '</div>';
    }).join('');
    Array.prototype.forEach.call($('charPick').querySelectorAll('.oCharCard'), function (btn) {
      btn.addEventListener('click', function () {
        send({ type: 'setChar', team: btn.getAttribute('data-team'), char: btn.getAttribute('data-char') });
      });
    });
  }

  /* ---------------- Voz da equipe (segurar K) ---------------- */
  var voice = { stream: null, ctx: null, proc: null, src: null, talking: false, playAt: 0, denied: false };
  function voiceHud(text, on) { if (window.__voiceHud) window.__voiceHud(text, on); }
  function b64encode(buf) {
    var bytes = new Uint8Array(buf), bin = '';
    for (var i = 0; i < bytes.length; i += 8192)
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(bin);
  }
  function b64decode(str) {
    var bin = atob(str), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  function playVoiceChunk(b64, sampleRate, fromName) {
    try {
      if (!voice.ctx) voice.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (voice.ctx.state === 'suspended') voice.ctx.resume();
      var pcm = new Int16Array(b64decode(b64));
      var buf = voice.ctx.createBuffer(1, pcm.length, sampleRate || 16000);
      var ch = buf.getChannelData(0);
      for (var i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
      var src = voice.ctx.createBufferSource(); src.buffer = buf;
      var gain = voice.ctx.createGain(); gain.gain.value = 0.95;
      src.connect(gain); gain.connect(voice.ctx.destination);
      var now = voice.ctx.currentTime;
      voice.playAt = Math.max(now + 0.03, voice.playAt || 0);
      src.start(voice.playAt);
      voice.playAt += buf.duration;
      voiceHud('🔊 ' + (fromName || 'EQUIPE') + ' FALANDO', true);
      clearTimeout(voice.hideTimer);
      voice.hideTimer = setTimeout(function () { if (!voice.talking) voiceHud('', false); }, 900);
    } catch (e) { /* áudio não suportado */ }
  }
  function startTalking() {
    if (voice.talking || voice.denied) return;
    if (!inMatch || !ws || ws.readyState !== 1) {
      B.showToast('MICROFONE: ENTRE NUMA SALA ONLINE E SEGURE K PARA FALAR COM A EQUIPE');
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      B.showToast('MICROFONE NÃO SUPORTADO NESTE NAVEGADOR');
      return;
    }
    voice.talking = true;
    var begin = function (stream) {
      if (!voice.talking) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      voice.stream = stream;
      if (!voice.ctx) voice.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (voice.ctx.state === 'suspended') voice.ctx.resume();
      voice.src = voice.ctx.createMediaStreamSource(stream);
      voice.proc = voice.ctx.createScriptProcessor(4096, 1, 1);
      var targetRate = 16000;
      voice.proc.onaudioprocess = function (e) {
        if (!voice.talking) return;
        var input = e.inputBuffer.getChannelData(0);
        var ratio = voice.ctx.sampleRate / targetRate;
        var outLen = Math.floor(input.length / ratio);
        var pcm = new Int16Array(outLen);
        for (var i = 0; i < outLen; i++) {
          var v = input[Math.floor(i * ratio)];
          pcm[i] = Math.max(-32768, Math.min(32767, v * 32767));
        }
        send({ type: 'voice', sampleRate: targetRate, data: b64encode(pcm.buffer) });
      };
      voice.src.connect(voice.proc);
      voice.proc.connect(voice.ctx.destination);
      voiceHud('🎙 FALANDO COM A EQUIPE (SOLTE O K PARA PARAR)', true);
      if (B.SFX.voiceOn) B.SFX.voiceOn();
    };
    if (voice.stream) begin(voice.stream);
    else navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .then(begin)
      .catch(function () {
        voice.talking = false; voice.denied = true;
        B.showToast('PERMISSÃO DO MICROFONE NEGADA — LIBERE NAS CONFIGURAÇÕES DO NAVEGADOR');
        voiceHud('', false);
      });
  }
  function stopTalking() {
    if (!voice.talking) return;
    voice.talking = false;
    if (voice.proc) { try { voice.proc.disconnect(); } catch (e) {} voice.proc = null; }
    if (voice.src) { try { voice.src.disconnect(); } catch (e) {} voice.src = null; }
    if (voice.stream) { voice.stream.getTracks().forEach(function (t) { t.stop(); }); voice.stream = null; }
    voiceHud('', false);
    if (B.SFX.voiceOff) B.SFX.voiceOff();
  }
  document.addEventListener('keydown', function (e) {
    if (e.code === 'KeyK' && !e.repeat) startTalking();
  });
  document.addEventListener('keyup', function (e) {
    if (e.code === 'KeyK') stopTalking();
  });
  window.addEventListener('blur', stopTalking);

  /* ---------------- Partida ---------------- */
  function humanChars() {
    return room ? room.players.map(function (p) { return p.char; }) : [];
  }
  function activeBotChars() {
    if (!room || room.mode !== 'bots') return [];
    if (Array.isArray(room.bots)) return room.bots.slice(0, 11);
    var size = room.size || B.teamSize || 5;
    var taken = humanChars();
    var out = [];
    ['insurgentes', 'militares'].forEach(function (team) {
      var humansTeam = room.players.filter(function (p) { return p.team === team; }).length;
      B.CHARACTERS.filter(function (c) { return c.team === team && taken.indexOf(c.id) < 0; })
        .slice(0, Math.max(0, size - humansTeam))
        .forEach(function (c) { out.push(c.id); });
    });
    return out.slice(0, 11);
  }
  function applyAssignments() {
    if (!inMatch || !room) return;
    var humans = humanChars();
    var bots = activeBotChars();
    var me = myPlayer();
    B.fighters.forEach(function (f) {
      var isMe = me && f.cfg.id === me.char;
      var isHuman = humans.indexOf(f.cfg.id) >= 0;
      var isActiveBot = bots.indexOf(f.cfg.id) >= 0;
      f.onlineAbsent = false;
      f.onlineRemote = false;
      if (isMe) return;
      if (isHuman) {
        f.onlineRemote = true;
      } else if (!isActiveBot) {
        // fora do tamanho da sala (ou sem bot no modo só amigos): ausente
        f.onlineAbsent = true;
        f.alive = false; f.hp = 0;
        f.model.group.visible = false;
        f.tag.sprite.visible = false;
      } else if (!isHost) {
        f.onlineRemote = true; // bot simulado pelo dono da sala
      }
    });
    B.updatePips();
  }

  function startOnlineMatch(msg) {
    room = room || {};
    room.mode = msg.mode; room.map = msg.map; room.difficulty = msg.difficulty;
    room.players = msg.players; room.hostId = msg.hostId; room.code = msg.code;
    room.size = msg.size || 5; room.visibility = msg.visibility;
    room.name = msg.name; room.bots = msg.bots;
    isHost = msg.hostId === myId;
    var me = myPlayer();
    if (!me) return;
    inMatch = true;
    window.__tahaddiOnlineActive = true;
    explodedRound = false;
    if (msg.bomb) setBomb(msg.bomb);
    deathSentFor = {};
    pendingDrop = false; pendingPickup = null;
    if (B.clearWeaponDrops) B.clearWeaponDrops();
    remoteTargets = {};
    window.__onlineSpawnOffset = msg.spawnOffset;
    B.selMap = msg.map;
    B.selTeam = me.team;
    B.selChar = me.char;
    B.difficulty = msg.difficulty;
    document.querySelectorAll('.mapCard').forEach(function (c) {
      c.classList.toggle('sel', c.getAttribute('data-map') === msg.map);
    });
    document.querySelectorAll('.teamBtn').forEach(function (b) {
      b.classList.toggle('sel', b.getAttribute('data-team') === me.team);
    });
    B.buildMap(msg.map);
    B.renderCharGrid();
    ui.style.display = 'none';
    hud.style.display = 'block';
    hud.textContent = (msg.name ? msg.name.toUpperCase() + ' · ' : 'SALA ' + msg.code + ' · ') +
      sizeLabel(msg.size || 5) + (isHost ? ' · VOCÊ É O DONO' : '');
    if (B.setTeamSize) B.setTeamSize(msg.size || 5, me.char, humanChars());
    // relógio da RODADA (1 min) autoritativo: mesmo tempo p/ todos
    if (B.setMatchEndsAt) B.setMatchEndsAt(msg.roundEndsAt || msg.matchEndsAt || null);
    B.startMatch();
    if (msg.rejoin) {
      reconnectInfo = null;
      serverPhase = msg.phase || 'buy';
      B.roundNum = msg.round || 1;
      if (msg.score) {
        B.score = {
          me: msg.score[me.team] || 0,
          enemy: msg.score[B.enemyTeam(me.team)] || 0
        };
      }
      if (B.setupRoundPositions) B.setupRoundPositions();
      if (msg.phase === 'live') {
        bypass.begin = true;
        B.beginRound(false);
        bypass.begin = false;
        B.showToast('RECONECTADO — VOCÊ VOLTOU PARA A PARTIDA');
      } else if (msg.phase === 'explode') {
        if (B.explodeMap) B.explodeMap(); // reconectou bem na explosão
      } else if (msg.phase === 'over') {
        B.phase = 'over';
        var bm2 = document.getElementById('buyMenu');
        if (bm2) bm2.classList.add('hidden');
        B.showBanner('RECONECTADO', 'AGUARDANDO A PRÓXIMA RODADA…', 2200);
      } else {
        B.showToast('RECONECTADO — VOCÊ VOLTOU PARA A SALA');
      }
      B.updateHUD();
    }
    // loja abre sozinha no respawn, já nas pistolas: se algo escondeu o
    // menu, reabre (startMatch já entra em fase de compra)
    var bm = document.getElementById('buyMenu');
    if (B.phase === 'buy' && bm && bm.classList.contains('hidden') && B.openBuyMenu) B.openBuyMenu();
    applyAssignments();
  }

  function applyRemoteState(char, st) {
    remoteTargets[char] = st;
    var f = B.fighterByChar(char);
    if (!f || f.isPlayer) return;
    if (typeof st.hp === 'number') f.hp = st.hp;
    if (typeof st.alive === 'boolean' && st.alive !== f.alive) {
      f.alive = st.alive;
      if (!st.alive) { f.deadT = 0; f.tag.sprite.visible = false; }
    }
    if (typeof st.armor === 'number') f.armor = st.armor;
    f.quad = typeof st.quad === 'number' ? st.quad : -1;
    if (typeof st.helmet === 'boolean') f.helmet = st.helmet;
    var tagHp = Math.round(Math.max(0, f.hp));
    if (f._tagHp !== tagHp || f._tagAlly !== (f.team === B.selTeam)) {
      f._tagHp = tagHp; f._tagAlly = f.team === B.selTeam;
      B.drawTag(f.tag, f.cfg.name, tagHp, f._tagAlly);
      B.updatePips();
    }
  }

  function handle(msg) {
    switch (msg.type) {
      case 'welcome': myId = msg.id; break;
      case 'roomList':
        openRooms = Array.isArray(msg.rooms) ? msg.rooms : [];
        var st2 = $('oConnStatus'); if (st2) st2.textContent = 'Conectado — salas abertas em tempo real:';
        renderRoomList();
        break;
      case 'joined': myId = msg.id; err(''); if (!inMatch) reconnectInfo = null; break;
      case 'error':
        quickStart = false;
        err(msg.message);
        if (reconnectInfo && !inMatch) {
          reconnectInfo = null;
          room = null;
          if (B.quitToMenu) B.quitToMenu();
          hud.style.display = 'none';
          ui.style.display = 'flex';
          send({ type: 'listRooms' });
        }
        break;
      case 'lobby':
        room = msg;
        isHost = msg.hostId === myId;
        if (quickStart && !inMatch) { quickStart = false; if (isHost) send({ type: 'start' }); }
        if (!inMatch) renderLobby();
        else applyAssignments();
        break;
      case 'hostChange':
        if (room) { room.hostId = msg.hostId; if (msg.bots) room.bots = msg.bots; }
        isHost = msg.hostId === myId;
        if (inMatch) {
          applyAssignments();
          if (isHost) B.showToast('VOCÊ VIROU O DONO DA SALA — BOTS SOB SEU COMANDO');
        }
        break;
      case 'matchStart': startOnlineMatch(msg); break;
      case 'phase': {
        serverPhase = msg.phase;
        if (msg.bomb) setBomb(msg.bomb);
        if (msg.phase === 'live' && (msg.roundEndsAt || msg.endsAt) && B.setMatchEndsAt) {
          B.setMatchEndsAt(msg.roundEndsAt || msg.endsAt);
        }
        if (!inMatch) break;
        if (msg.score) {
          B.score = {
            me: msg.score[B.selTeam] || 0,
            enemy: msg.score[B.enemyTeam(B.selTeam)] || 0
          };
        }
        if (typeof msg.spawnOffset === 'number') window.__onlineSpawnOffset = msg.spawnOffset;
        if (msg.phase === 'live' && B.phase === 'buy') {
          bypass.begin = true;
          B.beginRound(false);
          bypass.begin = false;
          if (typeof msg.seconds === 'number') B.roundTimer = msg.seconds; // 60s online
          if (window.__onOnlineRoundLive) window.__onOnlineRoundLive(msg);
        } else if (msg.phase === 'buy' && B.phase !== 'buy') {
          if (B.clearExplode) B.clearExplode();
          if (explodedRound && !B.player.alive) {
            // morreu na rodada que explodiu: perde arma/colete/granadas
            if (B.resetPlayerWeapons) B.resetPlayerWeapons();
            B.player.armor = 0; B.player.helmet = false;
            B.player.nades = { he: 0, flash: 0, smoke: 0 };
          }
          explodedRound = false;
          bypass.after = true;
          B.afterRoundOver();
          bypass.after = false;
          applyAssignments();
        }
        /* rodada autoritativa depois da transição (afterRoundOver incrementa) */
        if (msg.round) B.roundNum = msg.round;
        B.updateHUD();
        break;
      }
      case 'mapExplode': {
        // tempo da RODADA esgotou (ou a bomba explodiu): mapa explode p/
        // todos; o servidor manda a próxima rodada (compra) logo depois
        serverPhase = 'explode';
        explodedRound = true;
        deathSentFor = {};
        pendingDrop = false; pendingPickup = null;
        window.__explodeReason = msg.scope === 'bomb'
          ? 'A BOMBA EXPLODIU · TERRORISTAS VENCEM A RODADA'
          : '5 MINUTOS SEM VENCEDOR · PRÓXIMA RODADA';
        if (inMatch && B.explodeMap) B.explodeMap();
        break;
      }
      case 'bombState':
        setBomb(msg.bomb);
        break;
      case 'bombPlanted':
        if (bomb) { bomb.state = 'planted'; bomb.site = msg.site; bomb.endsAt = msg.endsAt; }
        if (B.setMatchEndsAt) B.setMatchEndsAt(msg.endsAt);
        B.roundTimer = msg.bombSeconds || 60;
        setBomb(bomb); // online-plus anuncia (voz, som e faixa)
        break;
      case 'bombDefused':
        break;
      case 'radio': {
        if (!inMatch) break;
        var rf = B.fighterByChar(msg.fromChar);
        B.addKillfeed('📻 <b>' + (rf ? rf.cfg.name : 'EQUIPE') + '</b>: ' + msg.phrase);
        if (window.TahaddiVoice) window.TahaddiVoice.radio(msg.fromChar);
        if (B.SFX.radio) B.SFX.radio();
        break;
      }
      case 'roundEnd': {
        if (!inMatch || B.phase !== 'live') break;
        var won = msg.winnerTeam === null ? null : msg.winnerTeam === B.selTeam;
        bypass.end = true;
        B.endRound(won, msg.reason || '');
        bypass.end = false;
        break;
      }
      case 'matchEnd':
        if (window.__onOnlineMatchEnd) window.__onOnlineMatchEnd(msg);
        if (B.setMatchEndsAt) B.setMatchEndsAt(null);
        bypass.after = true;
        B.afterRoundOver(); // mostra a tela de vitória/derrota do jogo
        bypass.after = false;
        inMatch = false; window.__tahaddiOnlineActive = false;
        if (B.clearWeaponDrops) B.clearWeaponDrops();
        hud.style.display = 'none';
        setTimeout(function () {
          ui.style.display = 'flex';
          if (room) renderLobby();
        }, 4500);
        break;
      case 'state':
        if (inMatch && msg.char) applyRemoteState(msg.char, msg);
        break;
      case 'bots':
        if (inMatch && !isHost) {
          msg.bots.forEach(function (b) { applyRemoteState(b.char, b); });
        }
        break;
      case 'hit': {
        if (!inMatch) break;
        var attacker = B.fighterByChar(msg.attackerChar);
        var opts = {
          zone: msg.zone, headshot: msg.zone === 'head',
          weaponName: msg.weaponName,
          attackerFighter: attacker && !attacker.isPlayer ? attacker : undefined,
          attackerPos: attacker ? attacker.pos.clone() : undefined
        };
        var me = myPlayer();
        if (me && msg.targetChar === me.char) {
          B.damagePlayer(msg.dmg, opts);
        } else {
          // alvo é um bot simulado aqui (dono da sala)
          var f = B.fighterByChar(msg.targetChar);
          if (f && !f.onlineRemote && !f.isPlayer) {
            bypassDamage = true;
            B.damageFighter(f, msg.dmg, opts);
            bypassDamage = false;
          }
        }
        break;
      }
      case 'shot': {
        if (!inMatch || !msg.origin || !msg.dir) break;
        var from = new THREE.Vector3(msg.origin.x, msg.origin.y, msg.origin.z);
        var distShot = from.distanceTo(B.player.pos);
        if (msg.weapon === 'knife') {
          if (B.SFX.knife) B.SFX.knife();
          break;
        }
        var to = from.clone().add(new THREE.Vector3(msg.dir.x, msg.dir.y, msg.dir.z).multiplyScalar(60));
        B.fireTracer(from, to, 0xffd98a);
        var tierSound = { pistol: 'usp', smg: 'mp5', shotgun: 'nova', rifle: 'ak', sniper: 'awp' };
        if (B.SFX.enemyShot) B.SFX.enemyShot(distShot, tierSound[msg.weapon] || msg.weapon);
        var shooter = B.fighterByChar(msg.fromChar);
        if (shooter && shooter.model) {
          shooter.fireFlash = 0.06;
          shooter.model.flash.material.opacity = 0.95;
        }
        break;
      }
      case 'grenade': {
        if (!inMatch || !msg.origin || !msg.vel) break;
        applyingRemoteGrenade = true;
        // visual apenas: o dano é calculado por quem jogou a granada e
        // chega pela rota de 'hit'; ownerTeam local evita dano duplicado
        B.spawnGrenade(msg.grenadeType,
          new THREE.Vector3(msg.origin.x, msg.origin.y, msg.origin.z),
          new THREE.Vector3(msg.vel.x, msg.vel.y, msg.vel.z),
          msg.fuse, B.selTeam, B.fighterByChar(msg.ownerChar), false);
        applyingRemoteGrenade = false;
        break;
      }
      case 'voice': {
        if (inMatch && msg.data) playVoiceChunk(msg.data, msg.sampleRate, msg.fromName);
        break;
      }
      case 'dropSpawn': {
        // loot sincronizado: o servidor é o dono do registro de drops
        if (!inMatch || !msg.drop || !B.spawnWeaponDrop) break;
        B.spawnWeaponDrop(msg.drop);
        if (msg.source === 'manual' && msg.fromId === myId) {
          pendingDrop = false;
          if (B.player.current === msg.drop.weaponId && B.removeCurrentWeaponFromInventory) {
            B.removeCurrentWeaponFromInventory();
          }
          if (B.SFX.dropWeapon) B.SFX.dropWeapon();
          B.showToast('DROPOU ' + (B.WEAPON_CATALOG[msg.drop.weaponId] || {}).name + ' · [E] PARA PEGAR DE VOLTA');
        }
        break;
      }
      case 'airdrop':
        if (window.TahaddiAirdrop) window.TahaddiAirdrop.add(msg);
        break;
      case 'airdropTaken':
        if (window.TahaddiAirdrop) window.TahaddiAirdrop.take(msg.id, msg.byChar);
        break;
      case 'dropRemoved':
        if (B.removeWeaponDrop) B.removeWeaponDrop(msg.dropId);
        break;
      case 'dropClear':
        if (B.clearWeaponDrops) B.clearWeaponDrops();
        break;
      case 'pickupGrant': {
        pendingPickup = null;
        if (!inMatch || !msg.drop) break;
        if (B.removeWeaponDrop) B.removeWeaponDrop(msg.drop.id);
        if (B.applyPickedWeapon) B.applyPickedWeapon(msg.drop.weaponId, msg.drop.ammo);
        break;
      }
      case 'pickupDenied':
        if (pendingPickup === msg.dropId) {
          pendingPickup = null;
          B.showToast('ESSA ARMA JÁ FOI PEGA');
        }
        break;
      case 'death': {
        if (!inMatch) break;
        var victim = B.fighterByChar(msg.victimChar);
        var me2 = myPlayer();
        if (victim && !victim.isPlayer && victim.alive) {
          var att = B.fighterByChar(msg.attackerChar);
          var iKilled = me2 && msg.attackerChar === me2.char;
          bypassDamage = true;
          B.killFighter(victim, {
            zone: msg.zone, weaponName: msg.weaponName,
            attacker: iKilled ? 'player' : undefined,
            attackerFighter: !iKilled && att && !att.isPlayer ? att : undefined
          });
          bypassDamage = false;
        }
        break;
      }
    }
  }

  /* ---------------- Hooks no jogo base ---------------- */
  var bypassDamage = false;

  function sendDeath(victimChar, opts, dropDesc) {
    opts = opts || {};
    var key = victimChar + ':' + B.roundNum;
    if (deathSentFor[key]) return;
    deathSentFor[key] = true;
    var attackerChar = '';
    if (opts.attacker === 'player') {
      var me = myPlayer();
      attackerChar = me ? me.char : B.selChar;
    } else if (opts.attackerFighter) attackerChar = opts.attackerFighter.cfg.id;
    send({
      type: 'death', victimChar: victimChar, attackerChar: attackerChar,
      zone: opts.zone || 'chest', weaponName: opts.weaponName || '',
      drop: dropDesc || null // loot: servidor cria o drop no chão p/ todos
    });
  }

  window.__OH = {
    updateBot: function (f, dt) {
      if (!inMatch) return false;
      if (f.onlineAbsent) {
        f.model.group.visible = false;
        f.tag.sprite.visible = false;
        return true;
      }
      if (!f.onlineRemote) return false;
      // jogador remoto / bot do dono: interpola para o estado recebido
      var st = remoteTargets[f.cfg.id];
      var g = f.model.group;
      if (!f.alive) {
        f.deadT += dt;
        var fall = Math.min(1, f.deadT * 2.6);
        g.rotation.order = 'YXZ'; g.rotation.x = -fall * Math.PI / 2 * 0.96;
        g.position.copy(f.pos); g.position.y += fall * 0.17;
        f.tag.sprite.visible = false;
        return true;
      }
      g.rotation.x = 0;
      g.visible = B.phase !== 'buy' || true;
      if (st && st.pos) {
        var k = Math.min(1, dt * 14);
        f.pos.x += (st.pos.x - f.pos.x) * k;
        f.pos.y += (st.pos.y - f.pos.y) * k;
        f.pos.z += (st.pos.z - f.pos.z) * k;
        if (typeof st.yaw === 'number') {
          var dy = st.yaw - f.yaw;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          f.yaw += dy * k;
        }
        f.crouchT = st.crouch ? Math.min(1, f.crouchT + dt * 8) : Math.max(0, f.crouchT - dt * 8);
        f.speedNow = st.speed || 0;
      }
      f.fireFlash = Math.max(0, f.fireFlash - dt);
      TahaddiHuman.animate(f, dt, { grounded: !(B.groundHeightAt && st && st.pos && st.pos.y - B.groundHeightAt(f.pos.x, f.pos.z, f.pos.y) > 0.35),
        crouch: f.crouchT, fire: f.fireFlash > 0 });
      g.position.copy(f.pos);
      g.rotation.y = f.yaw;
      if (f.fireFlash <= 0) f.model.flash.material.opacity = 0;
      f.tag.sprite.position.set(f.pos.x, f.pos.y + 2.25 - f.crouchT * 0.4, f.pos.z);
      var distP = f.pos.distanceTo(B.player.pos);
      f.tag.sprite.visible = B.phase !== 'menu' && f.alive &&
        (f.team === B.selTeam ? distP < 80 : distP < 55);
      return true;
    },
    damageFighter: function (f, dmg, opts) {
      if (!inMatch || bypassDamage) return false;
      opts = opts || {};
      if (f.onlineAbsent) return true;
      if (f.onlineRemote) {
        // quem decide o dano é o dono do alvo (jogador remoto ou dono dos bots)
        var me = myPlayer();
        send({
          type: 'hit', targetChar: f.cfg.id, dmg: dmg, zone: opts.zone || 'chest',
          weaponName: opts.weaponName || (B.WEAPON_CATALOG[B.player.current] || {}).name || '',
          attackerChar: opts.attacker === 'player' ? (me ? me.char : B.selChar)
            : (opts.attackerFighter ? opts.attackerFighter.cfg.id : '')
        });
        if (opts.attacker === 'player' && opts.feedback) {
          var zone = opts.zone || 'chest';
          if (B.showHitmarker) B.showHitmarker(f.hp - dmg <= 0, zone === 'head');
          if (B.showDmgPop) B.showDmgPop(dmg, zone);
          if (zone === 'head' && B.SFX.headshot) B.SFX.headshot();
          else if (B.SFX.hit) B.SFX.hit();
        }
        return true;
      }
      return false;
    },
    damagePlayer: function () { return false; },
    beginRound: function (fromGesture) {
      if (!inMatch || bypass.begin) return false;
      // PRONTO: prende o mouse já no clique e avisa que está pronto;
      // a rodada começa para todos juntos quando o servidor mandar.
      send({ type: 'ready' });
      var buyMenu = document.getElementById('buyMenu');
      if (buyMenu) buyMenu.classList.add('hidden');
      B.showBanner('PRONTO!', 'ESPERANDO OS OUTROS JOGADORES…', 1600);
      if (fromGesture) B.enterImmersive();
      return true;
    },
    endRound: function (won, reason) {
      if (!inMatch || bypass.end) return false;
      var winnerTeam = won === null ? null
        : won ? B.selTeam : B.enemyTeam(B.selTeam);
      send({ type: 'roundClaim', winnerTeam: winnerTeam, reason: reason || '' });
      return true;
    },
    afterRoundOver: function () {
      if (!inMatch || bypass.after) return false;
      return true; // servidor manda a próxima fase
    },
    openBuyPhase: function () {
      if (!inMatch) return;
      deathSentFor = {};
      pendingDrop = false; pendingPickup = null;
      if (B.clearWeaponDrops) B.clearWeaponDrops();
      setTimeout(applyAssignments, 0);
    },
    checkRoundEnd: function () {
      if (!inMatch) return false;
      var myAlive = B.aliveCount(B.selTeam);
      var enemyAlive = B.aliveCount(B.enemyTeam(B.selTeam));
      if (myAlive <= 0 && enemyAlive <= 0) send({ type: 'roundClaim', winnerTeam: null, reason: 'EMPATE' });
      else if (enemyAlive <= 0) send({ type: 'roundClaim', winnerTeam: B.selTeam, reason: 'TIME INIMIGO ELIMINADO' });
      else if (myAlive <= 0) send({ type: 'roundClaim', winnerTeam: B.enemyTeam(B.selTeam), reason: 'SEU TIME FOI ELIMINADO' });
      return true;
    },
    grenade: function (type, origin, vel, fuse, ownerTeam, ownerFighter, fromPlayer) {
      if (!inMatch || applyingRemoteGrenade) return;
      var me = myPlayer();
      var ownerChar = fromPlayer ? (me ? me.char : B.selChar)
        : (ownerFighter ? ownerFighter.cfg.id : '');
      if (!fromPlayer && !isHost) return; // bots só o dono simula
      send({
        type: 'grenade', grenadeType: type,
        origin: { x: origin.x, y: origin.y, z: origin.z },
        vel: { x: vel.x, y: vel.y, z: vel.z },
        fuse: fuse, ownerTeam: ownerTeam, ownerChar: ownerChar
      });
    },
    playerShoot: function () {
      if (!inMatch) return;
      var dir = new THREE.Vector3(0, 0, -1).applyQuaternion(B.camera.quaternion);
      var origin = B.playerEyePos();
      send({
        type: 'shot',
        origin: { x: origin.x, y: origin.y, z: origin.z },
        dir: { x: dir.x, y: dir.y, z: dir.z },
        weapon: B.player.current
      });
    },
    botShoot: function (f) {
      if (!inMatch || !isHost) return;
      var dir = new THREE.Vector3(Math.sin(f.yaw), 0, Math.cos(f.yaw));
      send({
        type: 'shot',
        origin: { x: f.pos.x, y: f.pos.y + 1.45, z: f.pos.z },
        dir: { x: dir.x, y: 0, z: dir.z },
        weapon: f.weaponTier, fromChar: f.cfg.id
      });
    },
    killFighter: function (f, opts) {
      if (!inMatch) return;
      // bot meu / alvo local: avisa a morte com o loot que ele dropa
      if (!f.onlineRemote) sendDeath(f.cfg.id, opts, B.botDropDescriptor ? B.botDropDescriptor(f) : null);
    },
    killPlayer: function (opts) {
      if (!inMatch) return;
      var me = myPlayer();
      sendDeath(me ? me.char : B.selChar, opts, B.playerDropDescriptor ? B.playerDropDescriptor() : null);
    },
    /* ---- loot online: servidor valida/autoriza (sem duplicar) ---- */
    onlineDrops: function () { return inMatch; },
    dropRequest: function (desc) {
      if (!inMatch) return false;
      if (pendingDrop) return true;
      pendingDrop = true;
      setTimeout(function () { pendingDrop = false; }, 1200);
      send({ type: 'dropRequest', drop: desc });
      return true;
    },
    pickupRequest: function (drop) {
      if (!inMatch) return false;
      if (pendingPickup) return true;
      pendingPickup = drop.id;
      setTimeout(function () { if (pendingPickup === drop.id) pendingPickup = null; }, 1500);
      var w = B.WEAPON_CATALOG[drop.weaponId];
      var oldId = w && B.player.slots ? B.player.slots[w.slotNum] : null;
      send({
        type: 'pickupRequest', dropId: drop.id,
        x: B.player.pos.x, z: B.player.pos.z,
        swap: oldId ? { weaponId: oldId, ammo: B.player.ammo[oldId] } : null
      });
      return true;
    }
  };

  /* ---------------- Envio periódico de estado ---------------- */
  setInterval(function () {
    if (!inMatch || !ws || ws.readyState !== 1) return;
    var now = performance.now();
    if (now - lastStateSent >= 66) { // ~15x por segundo
      lastStateSent = now;
      send({
        type: 'state',
        quad: window.TahaddiQuad ? window.TahaddiQuad.index() : -1,
        pos: { x: B.player.pos.x, y: B.player.pos.y, z: B.player.pos.z },
        yaw: B.player.yaw, pitch: B.player.pitch,
        hp: B.player.hp, alive: B.player.alive,
        armor: B.player.armor, helmet: B.player.helmet,
        weapon: B.player.current, crouch: B.player.crouch,
        speed: B.player.speedNow
      });
    }
    if (isHost && room && room.mode === 'bots' && now - lastBotsSent >= 100) {
      lastBotsSent = now;
      var humans = humanChars();
      send({
        type: 'bots',
        bots: B.fighters.filter(function (f) {
          return !f.isPlayer && !f.onlineAbsent && humans.indexOf(f.cfg.id) < 0;
        }).slice(0, 11).map(function (f) {
          return {
            char: f.cfg.id,
            pos: { x: f.pos.x, y: f.pos.y, z: f.pos.z },
            yaw: f.yaw, hp: f.hp, alive: f.alive, armor: f.armor,
            helmet: f.helmet, crouch: f.crouchT > 0.5, speed: f.speedNow,
            weapon: f.weaponTier
          };
        })
      });
    }
  }, 50);
})();
