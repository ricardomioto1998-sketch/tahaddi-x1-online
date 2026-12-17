'use strict';
/*
 * TAHADDI Online — servidor
 * Serve o jogo (public/) e sincroniza as salas por WebSocket.
 * Salas abertas públicas (lista em tempo real, com salas persistentes
 * pré-criadas) + salas privadas por código. Tamanhos X1, 4x4, 5x5 e 6x6.
 * Sem banco de dados: as salas vivem na memória (perfeito para jogar com amigos).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const BUY_SECONDS = 15;
const ROUND_SECONDS = 100;
const OVER_SECONDS = 4;
const WIN_ROUNDS = 6;

const CHARACTERS = {
  desert: 'insurgentes', shadow: 'insurgentes', nomad: 'insurgentes',
  viper: 'insurgentes', scorpion: 'insurgentes', dune: 'insurgentes',
  falcon: 'militares', valkyrie: 'militares', ghost: 'militares',
  rhino: 'militares', sniper: 'militares', atlas: 'militares'
};
const MAPS = ['alhajar', 'dubai', 'qatar'];
const MODES = ['amigos', 'bots'];
const DIFFS = ['facil', 'normal', 'dificil', 'lenda'];
const SIZES = [1, 4, 5, 6]; // jogadores por time: X1, 4x4, 5x5, 6x6
const TEAMS = ['insurgentes', 'militares'];
function validSize(v) {
  const n = parseInt(v, 10);
  return SIZES.includes(n) ? n : 5;
}
function sizeLabel(size) {
  return size === 1 ? 'X1 (1x1)' : size + 'x' + size;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2'
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, publicRooms: publicRoomList().length }));
    return;
  }
  let file = url.pathname === '/' ? '/index.html' : url.pathname;
  file = path.normalize(file).replace(/^(\.\.[/\\])+/, '');
  const full = path.join(PUBLIC_DIR, file);
  if (!full.startsWith(PUBLIC_DIR)) { res.writeHead(403); res.end(); return; }
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Não encontrado'); return; }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(full)] || 'application/octet-stream',
      'Cache-Control': /\.(html|js|css)$/.test(file) ? 'no-cache' : 'public, max-age=3600'
    });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });
const rooms = new Map(); // code -> room

function makeCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = Array.from({ length: 6 }, () => chars[crypto.randomInt(chars.length)]).join('');
  } while (rooms.has(code));
  return code;
}
function cleanName(n) {
  return String(n || 'Jogador').replace(/[<>]/g, '').trim().slice(0, 18) || 'Jogador';
}
function cleanRoomName(n, fallback) {
  return String(n || '').replace(/[<>]/g, '').trim().slice(0, 32) || fallback;
}
function teamCount(room, team) {
  let n = 0;
  for (const p of room.players.values()) if (p.team === team) n++;
  return n;
}
function validChar(team, char) {
  return CHARACTERS[char] === team;
}
function freeChar(room, team, wanted) {
  if (teamCount(room, team) >= room.size) return null; // time cheio p/ o tamanho
  const taken = new Set([...room.players.values()].map(p => p.char));
  if (wanted && validChar(team, wanted) && !taken.has(wanted)) return wanted;
  return Object.keys(CHARACTERS).find(c => CHARACTERS[c] === team && !taken.has(c)) || null;
}
function send(ws, obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}
function broadcast(room, obj, exceptId) {
  for (const p of room.players.values()) {
    if (p.id !== exceptId) send(p.ws, obj);
  }
}
function publicPlayers(room) {
  return [...room.players.values()].map(p => ({
    id: p.id, name: p.name, team: p.team, char: p.char,
    host: p.id === room.hostId, ready: !!p.ready, alive: p.alive, hp: p.hp
  }));
}
function lobbyState(room) {
  return {
    type: 'lobby', code: room.code, name: room.name, mode: room.mode, map: room.map,
    difficulty: room.difficulty, phase: room.phase, round: room.round,
    score: room.score, hostId: room.hostId, players: publicPlayers(room),
    size: room.size, maxPlayers: room.size * 2,
    vacancies: Math.max(0, room.size * 2 - room.players.size),
    visibility: room.visibility, persistent: !!room.persistent,
    bots: botChars(room)
  };
}
function botChars(room) {
  // bots completam cada time só até o tamanho da sala (X1=1, 4x4=4, 5x5=5, 6x6=6)
  if (room.mode !== 'bots') return [];
  const taken = new Set([...room.players.values()].map(p => p.char));
  const out = [];
  for (const team of TEAMS) {
    const slots = Math.max(0, room.size - teamCount(room, team));
    out.push(...Object.keys(CHARACTERS)
      .filter(c => CHARACTERS[c] === team && !taken.has(c)).slice(0, slots));
  }
  return out;
}
/* ---- salas abertas públicas: lista empurrada em tempo real ---- */
function publicRoomList() {
  return [...rooms.values()]
    .filter(r => r.visibility === 'public')
    .sort((a, b) => (Number(b.persistent) - Number(a.persistent)) ||
      a.name.localeCompare(b.name, 'pt-BR', { numeric: true }))
    .map(r => ({
      code: r.code, name: r.name, persistent: !!r.persistent,
      players: r.players.size, maxPlayers: r.size * 2,
      size: r.size, sizeLabel: sizeLabel(r.size),
      mode: r.mode, map: r.map, difficulty: r.difficulty, phase: r.phase,
      vacancies: Math.max(0, r.size * 2 - r.players.size),
      teamCounts: {
        insurgentes: teamCount(r, 'insurgentes'),
        militares: teamCount(r, 'militares')
      }
    }));
}
function pushRoomList() {
  const msg = { type: 'roomList', rooms: publicRoomList() };
  for (const ws of wss.clients) send(ws, msg);
}
function makeRoom(opts) {
  return {
    code: opts.code || makeCode(),
    name: opts.name || 'Sala aberta',
    visibility: opts.visibility === 'public' ? 'public' : 'private',
    persistent: !!opts.persistent,
    hostId: opts.hostId || null,
    mode: MODES.includes(opts.mode) ? opts.mode : 'bots',
    map: MAPS.includes(opts.map) ? opts.map : 'alhajar',
    difficulty: DIFFS.includes(opts.difficulty) ? opts.difficulty : 'normal',
    size: validSize(opts.size),
    phase: 'lobby', round: 1, score: { insurgentes: 0, militares: 0 },
    spawnOffset: 0, players: new Map(), botAlive: {}, timer: null, phaseEndsAt: 0,
    defaults: opts.persistent ? {
      mode: MODES.includes(opts.mode) ? opts.mode : 'bots',
      map: MAPS.includes(opts.map) ? opts.map : 'alhajar',
      difficulty: DIFFS.includes(opts.difficulty) ? opts.difficulty : 'normal',
      size: validSize(opts.size)
    } : null
  };
}
function resetPersistentRoom(room) {
  // sala pública fixa: esvaziou (ou acabou a partida), volta ao estado inicial
  clearTimers(room);
  room.phase = 'lobby';
  room.round = 1;
  room.score = { insurgentes: 0, militares: 0 };
  room.spawnOffset = 0;
  room.botAlive = {};
  room.phaseEndsAt = 0;
  if (room.players.size === 0) room.hostId = null;
  if (room.defaults && room.players.size === 0) {
    room.mode = room.defaults.mode;
    room.map = room.defaults.map;
    room.difficulty = room.defaults.difficulty;
    room.size = room.defaults.size;
  }
  for (const p of room.players.values()) { p.alive = true; p.hp = 100; p.ready = false; }
}
function aliveByTeam(room) {
  const alive = { insurgentes: 0, militares: 0 };
  for (const p of room.players.values()) if (p.alive) alive[p.team]++;
  for (const c of botChars(room)) if (room.botAlive[c]) alive[CHARACTERS[c]]++;
  return alive;
}
function clearTimers(room) {
  if (room.timer) clearTimeout(room.timer);
  room.timer = null;
}
function setPhase(room, phase, seconds) {
  clearTimers(room);
  room.phase = phase;
  room.phaseEndsAt = Date.now() + seconds * 1000;
  broadcast(room, {
    type: 'phase', phase, round: room.round, score: room.score,
    seconds, endsAt: room.phaseEndsAt, spawnOffset: room.spawnOffset
  });
  pushRoomList();
  if (phase === 'buy') {
    room.timer = setTimeout(() => startLive(room), seconds * 1000);
  } else if (phase === 'live') {
    room.timer = setTimeout(() => {
      const alive = aliveByTeam(room);
      const winner = alive.insurgentes === alive.militares ? null
        : (alive.insurgentes > alive.militares ? 'insurgentes' : 'militares');
      endRound(room, winner, 'TEMPO ESGOTADO');
    }, seconds * 1000);
  } else if (phase === 'over') {
    room.timer = setTimeout(() => nextRound(room), seconds * 1000);
  }
}
function resetAlive(room) {
  for (const p of room.players.values()) { p.alive = true; p.hp = 100; p.ready = false; }
  room.botAlive = {};
  for (const c of botChars(room)) room.botAlive[c] = true;
}
function startMatch(room) {
  room.round = 1;
  room.score = { insurgentes: 0, militares: 0 };
  room.spawnOffset = crypto.randomInt(6);
  resetAlive(room);
  broadcast(room, {
    type: 'matchStart', code: room.code, name: room.name, mode: room.mode, map: room.map,
    difficulty: room.difficulty, spawnOffset: room.spawnOffset,
    players: publicPlayers(room), hostId: room.hostId,
    size: room.size, maxPlayers: room.size * 2,
    visibility: room.visibility, persistent: !!room.persistent,
    bots: botChars(room)
  });
  setPhase(room, 'buy', BUY_SECONDS);
}
function startLive(room) {
  if (room.phase !== 'buy') return;
  setPhase(room, 'live', ROUND_SECONDS);
}
function endRound(room, winnerTeam, reason) {
  if (room.phase !== 'live') return;
  if (winnerTeam) room.score[winnerTeam]++;
  broadcast(room, { type: 'roundEnd', winnerTeam, reason: reason || '', score: room.score, round: room.round });
  setPhase(room, 'over', OVER_SECONDS);
}
function nextRound(room) {
  if (room.score.insurgentes >= WIN_ROUNDS || room.score.militares >= WIN_ROUNDS) {
    room.phase = 'lobby';
    broadcast(room, { type: 'matchEnd', score: room.score });
    if (room.persistent) resetPersistentRoom(room); // reseta após a partida
    broadcast(room, lobbyState(room));
    pushRoomList();
    return;
  }
  room.round++;
  resetAlive(room);
  setPhase(room, 'buy', BUY_SECONDS);
}
function checkRoundEnd(room) {
  if (room.phase !== 'live') return;
  const alive = aliveByTeam(room);
  if (alive.insurgentes <= 0 && alive.militares <= 0) endRound(room, null, 'EMPATE');
  else if (alive.insurgentes <= 0) endRound(room, 'militares', 'TIME INIMIGO ELIMINADO');
  else if (alive.militares <= 0) endRound(room, 'insurgentes', 'TIME INIMIGO ELIMINADO');
}
function leaveRoom(player) {
  const room = player.room;
  if (!room) return;
  room.players.delete(player.id);
  player.room = null;
  if (room.players.size === 0) {
    clearTimers(room);
    if (room.persistent) resetPersistentRoom(room); // sala fixa não some
    else rooms.delete(room.code);
    pushRoomList();
    return;
  }
  if (room.hostId === player.id) {
    room.hostId = [...room.players.values()][0].id;
  }
  broadcast(room, lobbyState(room));
  if (room.phase === 'live') checkRoundEnd(room);
  pushRoomList();
}

/* Salas públicas persistentes: sempre na lista, mesmo vazias.
   Variam mapa, tamanho e modo; o primeiro a entrar vira o dono. */
const PERSISTENT_ROOMS = [
  { name: 'Sala 1', map: 'alhajar', size: 5, mode: 'bots', difficulty: 'normal' },
  { name: 'Sala 2', map: 'dubai', size: 5, mode: 'bots', difficulty: 'normal' },
  { name: 'Sala 3', map: 'qatar', size: 4, mode: 'bots', difficulty: 'facil' },
  { name: 'Sala 4', map: 'alhajar', size: 1, mode: 'bots', difficulty: 'dificil' },
  { name: 'Sala 5', map: 'dubai', size: 6, mode: 'bots', difficulty: 'normal' },
  { name: 'Sala 6', map: 'qatar', size: 6, mode: 'amigos', difficulty: 'normal' }
];
for (const cfg of PERSISTENT_ROOMS) {
  const room = makeRoom({ ...cfg, visibility: 'public', persistent: true });
  rooms.set(room.code, room);
}

wss.on('connection', (ws) => {
  const player = {
    id: crypto.randomUUID(), ws, room: null, name: 'Jogador',
    team: 'insurgentes', char: 'desert', ready: false, alive: true, hp: 100,
    lastHitAt: 0, lastVoiceAt: 0, voiceBytesWindow: 0, voiceWindowStart: 0
  };
  send(ws, { type: 'welcome', id: player.id });
  send(ws, { type: 'roomList', rooms: publicRoomList() });

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg.type !== 'string') return;
    const room = player.room;

    switch (msg.type) {
      case 'listRooms': {
        send(ws, { type: 'roomList', rooms: publicRoomList() });
        break;
      }
      case 'create': {
        leaveRoom(player);
        const team = msg.team === 'militares' ? 'militares' : 'insurgentes';
        player.name = cleanName(msg.name);
        const visibility = msg.visibility === 'public' ? 'public' : 'private';
        const newRoom = makeRoom({
          hostId: player.id, mode: msg.mode, map: msg.map,
          difficulty: msg.difficulty, size: msg.size, visibility,
          name: cleanRoomName(msg.roomName,
            visibility === 'public' ? 'Sala de ' + player.name : 'Sala privada')
        });
        player.team = team;
        player.char = freeChar(newRoom, team, msg.char);
        player.room = newRoom;
        newRoom.players.set(player.id, player);
        rooms.set(newRoom.code, newRoom);
        send(ws, { type: 'joined', id: player.id, code: newRoom.code });
        send(ws, lobbyState(newRoom));
        pushRoomList();
        break;
      }
      case 'join': {
        const code = String(msg.code || '').toUpperCase().trim();
        const target = rooms.get(code);
        if (!target) { send(ws, { type: 'error', message: 'Sala não encontrada. Confira o código.' }); return; }
        if (target.phase !== 'lobby') { send(ws, { type: 'error', message: 'A partida já começou nessa sala.' }); return; }
        if (player.room !== target && target.players.size >= target.size * 2) {
          send(ws, { type: 'error', message: 'Sala cheia (' + (target.size * 2) + ' jogadores — ' + sizeLabel(target.size) + '). Escolha outra sala aberta.' });
          return;
        }
        leaveRoom(player);
        let team = msg.team === 'militares' ? 'militares' : 'insurgentes';
        let char = freeChar(target, team, msg.char);
        if (!char) { // time cheio: tenta o outro
          team = team === 'insurgentes' ? 'militares' : 'insurgentes';
          char = freeChar(target, team, null);
        }
        if (!char) {
          send(ws, { type: 'error', message: 'Sala cheia: os dois times já têm ' + target.size + ' jogador(es) (' + sizeLabel(target.size) + ').' });
          return;
        }
        player.name = cleanName(msg.name);
        player.team = team;
        player.char = char;
        player.room = target;
        target.players.set(player.id, player);
        if (!target.hostId || !target.players.has(target.hostId)) target.hostId = player.id;
        send(ws, { type: 'joined', id: player.id, code: target.code });
        broadcast(target, lobbyState(target));
        pushRoomList();
        break;
      }
      case 'setChar': {
        if (!room || room.phase !== 'lobby') return;
        const team = msg.team === 'militares' ? 'militares' : 'insurgentes';
        const taken = new Set([...room.players.values()].filter(p => p.id !== player.id).map(p => p.char));
        if (team !== player.team && teamCount(room, team) >= room.size) {
          send(ws, { type: 'error', message: 'Time cheio: já tem ' + room.size + ' jogador(es) (' + sizeLabel(room.size) + ').' });
          send(ws, lobbyState(room));
        } else if (validChar(team, msg.char) && !taken.has(msg.char)) {
          player.team = team; player.char = msg.char;
          broadcast(room, lobbyState(room));
          pushRoomList();
        } else {
          send(ws, { type: 'error', message: 'Personagem já escolhido por outro jogador.' });
          send(ws, lobbyState(room));
        }
        break;
      }
      case 'lobbyUpdate': {
        if (!room || room.hostId !== player.id || room.phase !== 'lobby') return;
        if (msg.size !== undefined) {
          const newSize = parseInt(msg.size, 10);
          if (SIZES.includes(newSize) && newSize !== room.size) {
            if (teamCount(room, 'insurgentes') > newSize ||
                teamCount(room, 'militares') > newSize) {
              send(ws, { type: 'error', message: 'Não cabe: já tem mais de ' + newSize + ' jogador(es) num time para virar ' + sizeLabel(newSize) + '.' });
              send(ws, lobbyState(room));
              return;
            }
            room.size = newSize;
          }
        }
        if (MODES.includes(msg.mode)) room.mode = msg.mode;
        if (MAPS.includes(msg.map)) room.map = msg.map;
        if (DIFFS.includes(msg.difficulty)) room.difficulty = msg.difficulty;
        broadcast(room, lobbyState(room));
        pushRoomList();
        break;
      }
      case 'start': {
        if (!room || room.hostId !== player.id || room.phase !== 'lobby') return;
        const teams = new Set([...room.players.values()].map(p => p.team));
        if (room.mode === 'amigos' && teams.size < 2) {
          send(ws, { type: 'error', message: 'No modo Só amigos precisa de pelo menos 1 jogador em cada time.' });
          return;
        }
        startMatch(room);
        break;
      }
      case 'ready': {
        if (!room || room.phase !== 'buy') return;
        player.ready = true;
        broadcast(room, { type: 'readyUpdate', players: publicPlayers(room) });
        if ([...room.players.values()].every(p => p.ready)) startLive(room);
        break;
      }
      case 'state': {
        if (!room) return;
        if (typeof msg.hp === 'number') player.hp = Math.max(0, Math.min(100, msg.hp));
        if (typeof msg.alive === 'boolean') player.alive = msg.alive;
        broadcast(room, {
          type: 'state', id: player.id, char: player.char, team: player.team,
          pos: msg.pos, yaw: msg.yaw, pitch: msg.pitch, hp: player.hp,
          alive: player.alive, armor: msg.armor, helmet: msg.helmet,
          weapon: msg.weapon, crouch: msg.crouch, speed: msg.speed
        }, player.id);
        break;
      }
      case 'bots': {
        if (!room || room.hostId !== player.id || !Array.isArray(msg.bots)) return;
        for (const b of msg.bots) {
          if (b && typeof b.char === 'string' && typeof b.alive === 'boolean') {
            room.botAlive[b.char] = b.alive;
          }
        }
        broadcast(room, { type: 'bots', bots: msg.bots.slice(0, 11) }, player.id);
        break;
      }
      case 'hit': {
        if (!room || room.phase !== 'live') return;
        const now = Date.now();
        if (now - player.lastHitAt < 40) return; // anti-flood simples
        player.lastHitAt = now;
        const targetChar = String(msg.targetChar || '');
        if (!CHARACTERS[targetChar] || CHARACTERS[targetChar] === player.team) return;
        const dmg = Math.max(0, Math.min(200, Number(msg.dmg) || 0));
        if (!dmg) return;
        const payload = {
          type: 'hit', targetChar, dmg, zone: String(msg.zone || 'chest'),
          weaponName: String(msg.weaponName || '').slice(0, 24),
          attackerChar: String(msg.attackerChar || player.char),
          attackerId: player.id
        };
        const targetPlayer = [...room.players.values()].find(p => p.char === targetChar);
        if (targetPlayer) send(targetPlayer.ws, payload);
        else {
          // alvo é bot: quem simula e aplica o dano é o dono da sala.
          // Se foi o próprio dono que acertou, ele já aplicou localmente.
          const host = room.players.get(room.hostId);
          if (host && host.id !== player.id) send(host.ws, payload);
        }
        break;
      }
      case 'shot':
      case 'grenade': {
        if (!room) return;
        broadcast(room, { ...msg, fromId: player.id, fromChar: player.char }, player.id);
        break;
      }
      case 'death': {
        if (!room) return;
        const victimChar = String(msg.victimChar || '');
        if (!CHARACTERS[victimChar]) return;
        const victim = [...room.players.values()].find(p => p.char === victimChar);
        if (victim) { victim.alive = false; victim.hp = 0; }
        else room.botAlive[victimChar] = false;
        broadcast(room, {
          type: 'death', victimChar,
          attackerChar: String(msg.attackerChar || ''),
          zone: String(msg.zone || 'chest'),
          weaponName: String(msg.weaponName || '').slice(0, 24)
        });
        checkRoundEnd(room);
        break;
      }
      case 'roundClaim': {
        if (!room || room.phase !== 'live') return;
        const winner = ['insurgentes', 'militares'].includes(msg.winnerTeam) ? msg.winnerTeam : null;
        endRound(room, winner, String(msg.reason || '').slice(0, 60));
        break;
      }
      case 'voice': {
        // chat de voz: só para a própria equipe, com limite de tamanho/taxa
        if (!room || typeof msg.data !== 'string') return;
        if (msg.data.length > 24000) return; // ~18KB de PCM por pacote
        const now = Date.now();
        if (now - player.voiceWindowStart > 1000) {
          player.voiceWindowStart = now; player.voiceBytesWindow = 0;
        }
        player.voiceBytesWindow += msg.data.length;
        if (player.voiceBytesWindow > 90000) return; // ~64KB/s no máximo
        const sampleRate = [8000, 16000, 22050, 44100, 48000].includes(msg.sampleRate)
          ? msg.sampleRate : 16000;
        for (const p of room.players.values()) {
          if (p.id !== player.id && p.team === player.team) {
            send(p.ws, {
              type: 'voice', data: msg.data, sampleRate,
              fromId: player.id, fromChar: player.char, fromName: player.name
            });
          }
        }
        break;
      }
      case 'leave': {
        leaveRoom(player);
        send(ws, { type: 'left' });
        break;
      }
      case 'ping': {
        send(ws, { type: 'pong', t: msg.t });
        break;
      }
    }
  });

  ws.on('close', () => leaveRoom(player));
  ws.on('error', () => leaveRoom(player));
});

// mantém conexões vivas em hospedagens que cortam socket ocioso
setInterval(() => {
  for (const ws of wss.clients) if (ws.readyState === 1) ws.ping();
}, 30000);

server.listen(PORT, () => {
  console.log(`TAHADDI Online rodando na porta ${PORT}`);
  console.log(`Abra http://localhost:${PORT} no navegador`);
});
