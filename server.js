'use strict';
/*
 * tahaddi X1 Online — servidor
 * Serve o jogo (public/) e sincroniza as salas por WebSocket.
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
  viper: 'insurgentes', scorpion: 'insurgentes',
  falcon: 'militares', valkyrie: 'militares', ghost: 'militares',
  rhino: 'militares', sniper: 'militares'
};
const MAPS = ['alhajar', 'dubai', 'qatar'];
const MODES = ['amigos', 'bots'];
const DIFFS = ['facil', 'normal', 'dificil', 'lenda'];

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
    res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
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
      'Cache-Control': file.endsWith('.html') ? 'no-cache' : 'public, max-age=3600'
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
function validChar(team, char) {
  return CHARACTERS[char] === team;
}
function freeChar(room, team, wanted) {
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
    type: 'lobby', code: room.code, mode: room.mode, map: room.map,
    difficulty: room.difficulty, phase: room.phase, round: room.round,
    score: room.score, hostId: room.hostId, players: publicPlayers(room)
  };
}
function botChars(room) {
  if (room.mode !== 'bots') return [];
  const taken = new Set([...room.players.values()].map(p => p.char));
  return Object.keys(CHARACTERS).filter(c => !taken.has(c));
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
    type: 'matchStart', code: room.code, mode: room.mode, map: room.map,
    difficulty: room.difficulty, spawnOffset: room.spawnOffset,
    players: publicPlayers(room), hostId: room.hostId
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
    broadcast(room, lobbyState(room));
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
    rooms.delete(room.code);
    return;
  }
  if (room.hostId === player.id) {
    room.hostId = [...room.players.values()][0].id;
  }
  broadcast(room, lobbyState(room));
  if (room.phase === 'live') checkRoundEnd(room);
}

wss.on('connection', (ws) => {
  const player = {
    id: crypto.randomUUID(), ws, room: null, name: 'Jogador',
    team: 'insurgentes', char: 'desert', ready: false, alive: true, hp: 100,
    lastHitAt: 0, lastVoiceAt: 0, voiceBytesWindow: 0, voiceWindowStart: 0
  };
  send(ws, { type: 'welcome', id: player.id });

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg.type !== 'string') return;
    const room = player.room;

    switch (msg.type) {
      case 'create': {
        leaveRoom(player);
        const team = msg.team === 'militares' ? 'militares' : 'insurgentes';
        const newRoom = {
          code: makeCode(), hostId: player.id,
          mode: MODES.includes(msg.mode) ? msg.mode : 'bots',
          map: MAPS.includes(msg.map) ? msg.map : 'alhajar',
          difficulty: DIFFS.includes(msg.difficulty) ? msg.difficulty : 'normal',
          phase: 'lobby', round: 1, score: { insurgentes: 0, militares: 0 },
          spawnOffset: 0, players: new Map(), botAlive: {}, timer: null, phaseEndsAt: 0
        };
        player.name = cleanName(msg.name);
        player.team = team;
        player.char = freeChar(newRoom, team, msg.char);
        player.room = newRoom;
        newRoom.players.set(player.id, player);
        rooms.set(newRoom.code, newRoom);
        send(ws, { type: 'joined', id: player.id, code: newRoom.code });
        send(ws, lobbyState(newRoom));
        break;
      }
      case 'join': {
        const code = String(msg.code || '').toUpperCase().trim();
        const target = rooms.get(code);
        if (!target) { send(ws, { type: 'error', message: 'Sala não encontrada. Confira o código.' }); return; }
        if (target.phase !== 'lobby') { send(ws, { type: 'error', message: 'A partida já começou nessa sala.' }); return; }
        if (target.players.size >= 10) { send(ws, { type: 'error', message: 'Sala cheia (10 jogadores).' }); return; }
        leaveRoom(player);
        let team = msg.team === 'militares' ? 'militares' : 'insurgentes';
        let char = freeChar(target, team, msg.char);
        if (!char) { // time cheio: tenta o outro
          team = team === 'insurgentes' ? 'militares' : 'insurgentes';
          char = freeChar(target, team, null);
        }
        if (!char) { send(ws, { type: 'error', message: 'Sala cheia.' }); return; }
        player.name = cleanName(msg.name);
        player.team = team;
        player.char = char;
        player.room = target;
        target.players.set(player.id, player);
        send(ws, { type: 'joined', id: player.id, code: target.code });
        broadcast(target, lobbyState(target));
        break;
      }
      case 'setChar': {
        if (!room || room.phase !== 'lobby') return;
        const team = msg.team === 'militares' ? 'militares' : 'insurgentes';
        const taken = new Set([...room.players.values()].filter(p => p.id !== player.id).map(p => p.char));
        if (validChar(team, msg.char) && !taken.has(msg.char)) {
          player.team = team; player.char = msg.char;
          broadcast(room, lobbyState(room));
        } else {
          send(ws, { type: 'error', message: 'Personagem já escolhido por outro jogador.' });
          send(ws, lobbyState(room));
        }
        break;
      }
      case 'lobbyUpdate': {
        if (!room || room.hostId !== player.id || room.phase !== 'lobby') return;
        if (MODES.includes(msg.mode)) room.mode = msg.mode;
        if (MAPS.includes(msg.map)) room.map = msg.map;
        if (DIFFS.includes(msg.difficulty)) room.difficulty = msg.difficulty;
        broadcast(room, lobbyState(room));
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
        broadcast(room, { type: 'bots', bots: msg.bots.slice(0, 9) }, player.id);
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
  console.log(`tahaddi X1 Online rodando na porta ${PORT}`);
  console.log(`Abra http://localhost:${PORT} no navegador`);
});
