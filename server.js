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
/* Cronômetro POR RODADA (online): 5 minutos de rodada viva. Se ninguém
   vencer nesse tempo, o mapa explode e a próxima rodada começa.
   (Env só p/ teste automatizado; produção = 60s.) */
const ROUND_SECONDS = Math.max(3, parseInt(process.env.TAHADDI_ROUND_SECONDS, 10) || 300);
const OVER_SECONDS = 4;
const WIN_ROUNDS = 6;
const EXPLODE_SECONDS = Math.max(1, parseInt(process.env.TAHADDI_EXPLODE_SECONDS, 10) || 4);
/* Modo bomba (online): Terroristas plantam em A ou B, Militares defusam. */
const BOMB_SITES = { A: { x: -62, z: 0 }, B: { x: 62, z: 0 } };
const BOMB_SITE_RADIUS = 11;
const BOMB_SECONDS = Math.max(3, parseInt(process.env.TAHADDI_BOMB_SECONDS, 10) || 60);
const PLANT_SECONDS = Math.max(0.2, parseFloat(process.env.TAHADDI_PLANT_SECONDS) || 3.2);
const DEFUSE_SECONDS = Math.max(0.2, parseFloat(process.env.TAHADDI_DEFUSE_SECONDS) || 5);

const CHARACTERS = {
  desert: 'insurgentes', shadow: 'insurgentes', nomad: 'insurgentes',
  viper: 'insurgentes', scorpion: 'insurgentes', dune: 'insurgentes',
  falcon: 'militares', valkyrie: 'militares', ghost: 'militares',
  rhino: 'militares', sniper: 'militares', atlas: 'militares'
};
const MAPS = ['alhajar', 'dubai', 'qatar', 'floresta'];
/* Drop aéreo: pontos livres em todos os mapas, 2 por rodada. */
const AIRDROP_SPOTS = [[0, 22], [0, -22], [0, 46], [0, -46], [0, 72], [0, -72], [36, 0], [-36, 0], [18, 34], [-18, -34], [-18, 34], [18, -34]];
const AIRDROP_WEAPONS = ['awp', 'm4', 'ak', 'p90', 'xm', 'scout', 'galil', 'mp5', 'nova', 'deagle', 'vest', 'vest'];
const AIRDROP_TIMES = [30, 60, 90, 120, 150, 180, 210, 240, 270]; // um avião a cada 30 s
const AIRDROP_FALL_MS = 9000;
function clearAirdrops(room) {
  (room.airdropTimers || []).forEach(clearTimeout);
  room.airdropTimers = [];
  room.airdrops = new Map();
}
function scheduleAirdrops(room) {
  clearAirdrops(room);
  room.airdropTimers = AIRDROP_TIMES.map((sec, i) => setTimeout(() => {
    if (room.phase !== 'live') return;
    const s = AIRDROP_SPOTS[Math.floor(Math.random() * AIRDROP_SPOTS.length)];
    const drop = {
      id: 'air' + room.round + '-' + i, x: s[0], z: s[1],
      weapon: AIRDROP_WEAPONS[Math.floor(Math.random() * AIRDROP_WEAPONS.length)],
      landsAt: Date.now() + AIRDROP_FALL_MS
    };
    room.airdrops.set(drop.id, drop);
    broadcast(room, { type: 'airdrop', id: drop.id, x: drop.x, z: drop.z, weapon: drop.weapon });
  }, sec * 1000));
}
const MODES = ['amigos', 'bots'];
const DIFFS = ['facil', 'normal', 'dificil', 'insano'];
function cleanDiff(d) { return d === 'lenda' ? 'insano' : (DIFFS.includes(d) ? d : 'normal'); }
const SIZES = [1, 4, 5, 6]; // jogadores por time: X1, 4x4, 5x5, 6x6
const TEAMS = ['insurgentes', 'militares'];
/* loot: armas que podem dropar (sem faca) e tamanho do pente p/ clampar munição */
const DROP_WEAPONS = {
  glock: 20, usp: 12, p250: 13, deagle: 7, nova: 6, xm: 7, mp5: 30,
  p90: 50, galil: 30, ak: 30, m4: 30, scout: 10, awp: 5
};
const DROP_SLOTS = { // slot de cada arma: swap só vale dentro do mesmo slot
  glock: 2, usp: 2, p250: 2, deagle: 2, mp5: 3, p90: 3, nova: 3, xm: 3,
  galil: 4, ak: 4, m4: 4, scout: 5, awp: 5
};
const MAX_DROPS = 48;
const PICKUP_RANGE = 4.2; // tolerância p/ state a ~15Hz
function cleanDrop(desc) {
  if (!desc || typeof desc !== 'object') return null;
  const weaponId = String(desc.weaponId || desc.weapon || '');
  if (!(weaponId in DROP_WEAPONS)) return null;
  const x = Number(desc.x), y = Number(desc.y), z = Number(desc.z);
  if (![x, z].every(Number.isFinite)) return null;
  if (Math.abs(x) > 104 || Math.abs(z) > 104) return null;
  const ammoN = Math.round(Number(desc.ammo));
  return {
    weaponId,
    ammo: Number.isFinite(ammoN) ? Math.max(0, Math.min(DROP_WEAPONS[weaponId], ammoN)) : DROP_WEAPONS[weaponId],
    x, y: Number.isFinite(y) ? Math.max(0, Math.min(30, y)) : 0, z,
    yaw: Number.isFinite(Number(desc.yaw)) ? Number(desc.yaw) : 0
  };
}
function publicDrop(d) {
  return { id: d.id, weaponId: d.weaponId, ammo: d.ammo, x: d.x, y: d.y, z: d.z, yaw: d.yaw, source: d.source };
}
function spawnRoomDrop(room, desc, source, fromId) {
  const clean = cleanDrop(desc);
  if (!clean) return null;
  if (room.drops.size >= MAX_DROPS) {
    const oldest = room.drops.keys().next().value;
    room.drops.delete(oldest);
    broadcast(room, { type: 'dropRemoved', dropId: oldest });
  }
  const drop = { id: 'srv-' + (++room.dropSeq), ...clean, source: source || 'death', fromId: fromId || null };
  room.drops.set(drop.id, drop);
  broadcast(room, { type: 'dropSpawn', drop: publicDrop(drop), fromId: drop.fromId, source: drop.source });
  return drop;
}
function clearRoomDrops(room, notify) {
  if (!room.drops) room.drops = new Map();
  const had = room.drops.size > 0;
  room.drops.clear();
  room.deathDrops = new Set();
  if (notify && had) broadcast(room, { type: 'dropClear' });
}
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
  '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2'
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
function finiteNum(v, min, max, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}
function cleanVec(v, lim) {
  if (!v || typeof v !== 'object') return null;
  const x = Number(v.x), y = Number(v.y), z = Number(v.z);
  if (![x, y, z].every(Number.isFinite)) return null;
  return {
    x: Math.max(-lim, Math.min(lim, x)),
    y: Math.max(-lim, Math.min(lim, y)),
    z: Math.max(-lim, Math.min(lim, z))
  };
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
    difficulty: cleanDiff(opts.difficulty),
    size: validSize(opts.size),
    phase: 'lobby', round: 1, score: { insurgentes: 0, militares: 0 },
    spawnOffset: 0, players: new Map(), botAlive: {}, timer: null, phaseEndsAt: 0,
    matchEndsAt: 0, matchTimer: null, roundEndsAt: 0,
    bomb: null, bombTimer: null, bombActionTimer: null, botPos: {},
    drops: new Map(), dropSeq: 0, deathDrops: new Set(),
    defaults: opts.persistent ? {
      mode: MODES.includes(opts.mode) ? opts.mode : 'bots',
      map: MAPS.includes(opts.map) ? opts.map : 'alhajar',
      difficulty: cleanDiff(opts.difficulty),
      size: validSize(opts.size)
    } : null
  };
}
function resetPersistentRoom(room) {
  // sala pública fixa: esvaziou (ou acabou a partida), volta ao estado inicial
  clearTimers(room);
  clearMatchTimer(room);
  clearBombTimers(room);
  room.bomb = null;
  room.matchEndsAt = 0;
  room.roundEndsAt = 0;
  room.phase = 'lobby';
  room.round = 1;
  room.score = { insurgentes: 0, militares: 0 };
  room.spawnOffset = 0;
  room.botAlive = {};
  clearRoomDrops(room, false);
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
function clearMatchTimer(room) {
  if (room.matchTimer) clearTimeout(room.matchTimer);
  room.matchTimer = null;
}
function clearBombTimers(room) {
  if (room.bombTimer) clearTimeout(room.bombTimer);
  if (room.bombActionTimer) clearTimeout(room.bombActionTimer);
  room.bombTimer = null;
  room.bombActionTimer = null;
}
function publicBomb(room) {
  if (!room.bomb) return null;
  const b = room.bomb;
  return {
    state: b.state, site: b.site, x: b.x, z: b.z, carrierChar: b.carrierChar,
    endsAt: b.endsAt || 0, bombSeconds: BOMB_SECONDS,
    plantSeconds: PLANT_SECONDS, defuseSeconds: DEFUSE_SECONDS,
    sites: BOMB_SITES, siteRadius: BOMB_SITE_RADIUS,
    action: b.action ? { type: b.action.type, byChar: b.action.byChar, endsAt: b.action.endsAt } : null
  };
}
function broadcastBomb(room) {
  broadcast(room, { type: 'bombState', bomb: publicBomb(room), round: room.round });
}
function aliveChars(room, team) {
  const out = [];
  for (const p of room.players.values()) if (p.team === team && p.alive) out.push(p.char);
  for (const c of botChars(room)) if (CHARACTERS[c] === team && room.botAlive[c]) out.push(c);
  return out;
}
function assignBombCarrier(room) {
  if (!room.bomb || room.bomb.state !== 'carried') return;
  const alive = aliveChars(room, 'insurgentes');
  if (!alive.length) { room.bomb.carrierChar = null; return; }
  if (!alive.includes(room.bomb.carrierChar)) {
    const human = [...room.players.values()].find(p => p.team === 'insurgentes' && p.alive);
    room.bomb.carrierChar = human ? human.char : alive[0];
  }
}
function resetBomb(room) {
  clearBombTimers(room);
  room.bomb = { state: 'carried', site: null, x: null, z: null, carrierChar: null, endsAt: 0, action: null };
  assignBombCarrier(room);
}
function actorPos(room, player, charId) {
  const p = [...room.players.values()].find(pl => pl.char === charId);
  if (p) return p.pos;
  return room.botPos[charId] || null;
}
function actorAlive(room, charId) {
  const p = [...room.players.values()].find(pl => pl.char === charId);
  if (p) return !!p.alive;
  return !!room.botAlive[charId];
}
function setPhase(room, phase, seconds) {
  clearTimers(room);
  room.phase = phase;
  room.phaseEndsAt = Date.now() + seconds * 1000;
  if (phase === 'live') room.roundEndsAt = room.phaseEndsAt;
  broadcast(room, {
    type: 'phase', phase, round: room.round, score: room.score,
    seconds, endsAt: room.phaseEndsAt, spawnOffset: room.spawnOffset,
    roundEndsAt: room.roundEndsAt, roundSeconds: ROUND_SECONDS,
    matchEndsAt: room.roundEndsAt, matchSeconds: ROUND_SECONDS,
    bomb: publicBomb(room)
  });
  pushRoomList();
  if (phase === 'buy') {
    room.timer = setTimeout(() => startLive(room), seconds * 1000);
  } else if (phase === 'live') {
    room.timer = setTimeout(() => {
      /* 5 minutos sem vencedor: o mapa explode e vem a próxima rodada.
         Com a bomba plantada o relógio da bomba manda (timer trocado). */
      if (room.bomb && room.bomb.state === 'planted') return;
      explodeRound(room);
    }, seconds * 1000);
  } else if (phase === 'over') {
    room.timer = setTimeout(() => nextRound(room), seconds * 1000);
  }
}
function resetAlive(room) {
  clearRoomDrops(room, true); // loot some ao virar a rodada
  for (const p of room.players.values()) { p.alive = true; p.hp = 100; p.ready = false; }
  room.botAlive = {};
  for (const c of botChars(room)) room.botAlive[c] = true;
}
function matchStartPayload(room, extra) {
  return {
    type: 'matchStart', code: room.code, name: room.name, mode: room.mode, map: room.map,
    difficulty: room.difficulty, spawnOffset: room.spawnOffset,
    players: publicPlayers(room), hostId: room.hostId,
    size: room.size, maxPlayers: room.size * 2,
    visibility: room.visibility, persistent: !!room.persistent,
    bots: botChars(room), phase: room.phase, round: room.round, score: room.score,
    roundEndsAt: room.roundEndsAt, roundSeconds: ROUND_SECONDS,
    matchEndsAt: room.roundEndsAt, matchSeconds: ROUND_SECONDS,
    bomb: publicBomb(room),
    ...(extra || {})
  };
}
function startMatch(room) {
  room.round = 1;
  room.score = { insurgentes: 0, militares: 0 };
  room.spawnOffset = crypto.randomInt(6);
  resetAlive(room);
  resetBomb(room);
  clearMatchTimer(room);
  room.matchEndsAt = 0;
  room.roundEndsAt = 0;
  broadcast(room, matchStartPayload(room));
  setPhase(room, 'buy', BUY_SECONDS);
}
/* Tempo da RODADA esgotado (1 min sem vencedor): o mapa explode p/
   todos, ninguém pontua e a próxima rodada começa na mesma sala. */
function explodeRound(room) {
  if (room.phase !== 'live') return;
  clearTimers(room);
  clearBombTimers(room);
  if (room.bomb) room.bomb.action = null;
  clearRoomDrops(room, true);
  room.phase = 'explode';
  room.phaseEndsAt = Date.now() + EXPLODE_SECONDS * 1000;
  broadcast(room, {
    type: 'mapExplode', scope: 'round', score: room.score, round: room.round,
    reason: 'TEMPO DA RODADA ESGOTADO'
  });
  pushRoomList();
  room.timer = setTimeout(() => {
    if (room.players.size === 0) {
      if (room.persistent) resetPersistentRoom(room);
      else { room.phase = 'lobby'; broadcast(room, lobbyState(room)); pushRoomList(); }
      return;
    }
    if (room.score.insurgentes >= WIN_ROUNDS || room.score.militares >= WIN_ROUNDS) {
      room.phase = 'lobby';
      broadcast(room, { type: 'matchEnd', score: room.score });
      if (room.persistent) resetPersistentRoom(room);
      broadcast(room, lobbyState(room));
      pushRoomList();
      return;
    }
    room.round++;
    resetAlive(room);
    resetBomb(room);
    setPhase(room, 'buy', BUY_SECONDS);
  }, EXPLODE_SECONDS * 1000);
}
function bombExploded(room) {
  if (room.phase !== 'live' || !room.bomb || room.bomb.state !== 'planted') return;
  room.bomb.state = 'exploded';
  room.bomb.action = null;
  broadcastBomb(room);
  broadcast(room, {
    type: 'mapExplode', scope: 'bomb', score: room.score, round: room.round,
    reason: 'A BOMBA EXPLODIU'
  });
  endRound(room, 'insurgentes', 'A BOMBA EXPLODIU NO SITE ' + room.bomb.site);
}
function startLive(room) {
  if (room.phase !== 'buy') return;
  if (!room.bomb || room.bomb.state !== 'carried') resetBomb(room);
  else assignBombCarrier(room);
  setPhase(room, 'live', ROUND_SECONDS);
  scheduleAirdrops(room);
  broadcastBomb(room);
}
function endRound(room, winnerTeam, reason) {
  if (room.phase !== 'live') return;
  clearBombTimers(room);
  if (room.bomb) room.bomb.action = null;
  clearRoomDrops(room, true); // fim da rodada: drops somem
  if (winnerTeam) room.score[winnerTeam]++;
  broadcast(room, { type: 'roundEnd', winnerTeam, reason: reason || '', score: room.score, round: room.round });
  setPhase(room, 'over', OVER_SECONDS);
}
function nextRound(room) {
  if (room.score.insurgentes >= WIN_ROUNDS || room.score.militares >= WIN_ROUNDS) {
    clearMatchTimer(room);
    clearBombTimers(room);
    room.matchEndsAt = 0;
    room.phase = 'lobby';
    broadcast(room, { type: 'matchEnd', score: room.score });
    if (room.persistent) resetPersistentRoom(room); // reseta após a partida
    broadcast(room, lobbyState(room));
    pushRoomList();
    return;
  }
  room.round++;
  resetAlive(room);
  resetBomb(room);
  setPhase(room, 'buy', BUY_SECONDS);
}
function checkRoundEnd(room) {
  if (room.phase !== 'live') return;
  const alive = aliveByTeam(room);
  const planted = room.bomb && room.bomb.state === 'planted';
  if (alive.militares <= 0 && alive.insurgentes > 0) {
    endRound(room, 'insurgentes', planted ? 'MILITARES ELIMINADOS · BOMBA PLANTADA' : 'TIME INIMIGO ELIMINADO');
  } else if (alive.insurgentes <= 0 && !planted) {
    endRound(room, alive.militares <= 0 ? null : 'militares',
      alive.militares <= 0 ? 'EMPATE' : 'TIME INIMIGO ELIMINADO');
  }
  /* bomba plantada + terroristas mortos: rodada continua até defusar/explodir */
}
function leaveRoom(player) {
  const room = player.room;
  if (!room) return;
  room.players.delete(player.id);
  player.room = null;
  if (room.players.size === 0) {
    clearTimers(room);
    clearMatchTimer(room);
    clearBombTimers(room);
    room.matchEndsAt = 0;
    if (room.persistent) resetPersistentRoom(room); // sala fixa não some
    else rooms.delete(room.code);
    pushRoomList();
    return;
  }
  const hostLeft = room.hostId === player.id;
  if (hostLeft) {
    room.hostId = [...room.players.values()][0].id;
  }
  broadcast(room, lobbyState(room));
  if (hostLeft) {
    // dono novo assume os bots na hora, mesmo no meio da partida
    broadcast(room, { type: 'hostChange', hostId: room.hostId, bots: botChars(room) });
  }
  if (room.phase === 'buy' && [...room.players.values()].every(p => p.ready)) startLive(room);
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
    lastHitAt: 0, lastVoiceAt: 0, voiceBytesWindow: 0, voiceWindowStart: 0,
    pos: null, lastDropAt: 0, lastPickupAt: 0, lastRadioAt: 0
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
        const rejoining = target.phase !== 'lobby';
        if (rejoining && !msg.rejoin) { send(ws, { type: 'error', message: 'A partida já começou nessa sala.' }); return; }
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
        player.alive = true; player.hp = 100;
        player.ready = target.phase !== 'buy';
        target.players.set(player.id, player);
        delete target.botAlive[char];
        if (!target.hostId || !target.players.has(target.hostId)) target.hostId = player.id;
        send(ws, { type: 'joined', id: player.id, code: target.code });
        if (rejoining) {
          // reconexão no meio da partida: entra já sincronizado na fase atual
          send(ws, matchStartPayload(target, { rejoin: true }));
        }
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
        if (msg.difficulty !== undefined) room.difficulty = cleanDiff(msg.difficulty);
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
        const wasAlive = player.alive;
        if (typeof msg.hp === 'number' && Number.isFinite(msg.hp)) {
          player.hp = Math.max(0, Math.min(100, msg.hp));
        }
        if (typeof msg.alive === 'boolean') player.alive = msg.alive;
        const pos = cleanVec(msg.pos, 110);
        if (pos) { pos.y = Math.max(0, Math.min(30, pos.y)); player.pos = pos; }
        broadcast(room, {
          type: 'state', id: player.id, char: player.char, team: player.team,
          pos: player.pos,
          yaw: finiteNum(msg.yaw, -Math.PI * 2, Math.PI * 2, 0),
          pitch: finiteNum(msg.pitch, -1.6, 1.6, 0),
          hp: player.hp, alive: player.alive,
          armor: finiteNum(msg.armor, 0, 100, 0),
          helmet: !!msg.helmet,
          quad: Number.isInteger(msg.quad) && msg.quad >= 0 && msg.quad < 8 ? msg.quad : -1,
          weapon: String(msg.weapon || '').slice(0, 16),
          crouch: !!msg.crouch,
          speed: finiteNum(msg.speed, 0, 30, 0)
        }, player.id);
        if (wasAlive && !player.alive && room.phase === 'live') checkRoundEnd(room);
        break;
      }
      case 'bots': {
        if (!room || room.hostId !== player.id || !Array.isArray(msg.bots)) return;
        const cleanBots = [];
        for (const b of msg.bots.slice(0, 11)) {
          if (!b || !CHARACTERS[b.char]) continue;
          const bpos = cleanVec(b.pos, 110);
          if (!bpos) continue;
          bpos.y = Math.max(0, Math.min(30, bpos.y));
          if (typeof b.alive === 'boolean') room.botAlive[b.char] = b.alive;
          room.botPos[b.char] = bpos;
          cleanBots.push({
            char: b.char, pos: bpos,
            yaw: finiteNum(b.yaw, -Math.PI * 2, Math.PI * 2, 0),
            hp: finiteNum(b.hp, 0, 100, 100), alive: !!b.alive,
            armor: finiteNum(b.armor, 0, 100, 0), helmet: !!b.helmet,
            crouch: !!b.crouch, speed: finiteNum(b.speed, 0, 30, 0),
            weapon: String(b.weapon || '').slice(0, 16)
          });
        }
        broadcast(room, { type: 'bots', bots: cleanBots }, player.id);
        if (room.phase === 'live') checkRoundEnd(room);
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
        let attackerChar = String(msg.attackerChar || player.char);
        if (!CHARACTERS[attackerChar] || CHARACTERS[attackerChar] === CHARACTERS[targetChar]) {
          attackerChar = player.char;
        }
        const payload = {
          type: 'hit', targetChar, dmg, zone: String(msg.zone || 'chest').slice(0, 12),
          weaponName: String(msg.weaponName || '').slice(0, 24),
          attackerChar, attackerId: player.id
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
      case 'shot': {
        if (!room || room.phase !== 'live') return;
        const origin = cleanVec(msg.origin, 110);
        const dir = cleanVec(msg.dir, 2);
        if (!origin || !dir) return;
        broadcast(room, {
          type: 'shot', origin, dir,
          weapon: String(msg.weapon || '').slice(0, 16),
          fromId: player.id, fromChar: player.char
        }, player.id);
        break;
      }
      case 'grenade': {
        if (!room || room.phase !== 'live') return;
        if (!['he', 'flash', 'smoke'].includes(msg.grenadeType)) return;
        const gOrigin = cleanVec(msg.origin, 110);
        const gVel = cleanVec(msg.vel, 40);
        if (!gOrigin || !gVel) return;
        const ownerChar = CHARACTERS[msg.ownerChar] ? msg.ownerChar : player.char;
        // granada de bot so o dono da sala anuncia; a do jogador, ele mesmo
        if (ownerChar !== player.char && room.hostId !== player.id) return;
        broadcast(room, {
          type: 'grenade', grenadeType: msg.grenadeType,
          origin: gOrigin, vel: gVel,
          fuse: finiteNum(msg.fuse, 0.2, 4, 1.5),
          ownerTeam: CHARACTERS[ownerChar], ownerChar,
          fromId: player.id, fromChar: player.char
        }, player.id);
        break;
      }
      case 'death': {
        if (!room) return;
        const victimChar = String(msg.victimChar || '');
        if (!CHARACTERS[victimChar]) return;
        const victimIsBot = ![...room.players.values()].some(p => p.char === victimChar);
        if (victimChar !== player.char && !(victimIsBot && room.hostId === player.id)) return;
        const victim = [...room.players.values()].find(p => p.char === victimChar);
        const wasAlive = victim ? victim.alive : !!room.botAlive[victimChar];
        if (victim) { victim.alive = false; victim.hp = 0; }
        else room.botAlive[victimChar] = false;
        // loot da morte: só na transição vivo->morto, uma vez por rodada
        const deathKey = room.round + ':' + victimChar;
        if (wasAlive && room.phase === 'live' && msg.drop && !room.deathDrops.has(deathKey)) {
          // humano: o loot cai onde o corpo caiu (posição conhecida do servidor)
          const dc = cleanDrop(msg.drop);
          const nearBody = !victim || !victim.pos || !dc ||
            Math.hypot(dc.x - victim.pos.x, dc.z - victim.pos.z) <= 7;
          if (dc && nearBody) {
            room.deathDrops.add(deathKey);
            spawnRoomDrop(room, dc, 'death', victim ? victim.id : player.id);
          }
        }
        if (room.bomb && room.bomb.action && room.bomb.action.byChar === victimChar) {
          clearTimeout(room.bombActionTimer); room.bombActionTimer = null;
          room.bomb.action = null; broadcastBomb(room);
        }
        if (room.bomb && room.bomb.state === 'carried' && room.bomb.carrierChar === victimChar) {
          assignBombCarrier(room); broadcastBomb(room);
        }
        broadcast(room, {
          type: 'death', victimChar,
          attackerChar: String(msg.attackerChar || ''),
          zone: String(msg.zone || 'chest'),
          weaponName: String(msg.weaponName || '').slice(0, 24)
        });
        checkRoundEnd(room);
        break;
      }
      case 'airdropClaim': {
        if (!room || room.phase !== 'live' || !player.alive || !room.airdrops) return;
        const drop = room.airdrops.get(String(msg.id || ''));
        if (!drop || Date.now() < drop.landsAt - 600) return;
        if (!player.pos || Math.hypot(player.pos.x - drop.x, player.pos.z - drop.z) > 5) return;
        room.airdrops.delete(drop.id);
        broadcast(room, { type: 'airdropTaken', id: drop.id, byChar: player.char });
        break;
      }
      case 'dropRequest': {
        // dropar a arma atual (tecla X): servidor cria e avisa todos;
        // o cliente só tira do inventário ao receber o dropSpawn (ack)
        if (!room || room.phase !== 'live' || !player.alive) return;
        const nowD = Date.now();
        if (nowD - player.lastDropAt < 350) return;
        const clean = cleanDrop(msg.drop);
        if (!clean) return;
        if (player.pos && Math.hypot(clean.x - player.pos.x, clean.z - player.pos.z) > 4) return;
        player.lastDropAt = nowD;
        spawnRoomDrop(room, clean, 'manual', player.id);
        break;
      }
      case 'pickupRequest': {
        // pegar loot (tecla E): o servidor é o dono do registro;
        // quem pedir primeiro leva, o segundo encontra o drop já removido
        if (!room || room.phase !== 'live' || !player.alive) return;
        const nowP = Date.now();
        if (nowP - player.lastPickupAt < 200) return;
        player.lastPickupAt = nowP;
        const dropId = String(msg.dropId || '');
        const drop = room.drops.get(dropId);
        if (!drop) { send(ws, { type: 'pickupDenied', dropId }); return; }
        const px = player.pos ? player.pos.x : Number(msg.x);
        const pz = player.pos ? player.pos.z : Number(msg.z);
        if (![px, pz].every(Number.isFinite) ||
            Math.hypot(drop.x - px, drop.z - pz) > PICKUP_RANGE) {
          send(ws, { type: 'pickupDenied', dropId }); return;
        }
        room.drops.delete(dropId); // atômico: sem duplicar
        broadcast(room, { type: 'dropRemoved', dropId });
        send(ws, { type: 'pickupGrant', drop: publicDrop(drop) });
        // arma trocada do mesmo slot dropa no lugar (slot diferente = recusa:
        // ninguém "troca" uma AK por uma AWP que não tinha)
        if (msg.swap && DROP_SLOTS[String(msg.swap.weaponId || '')] === DROP_SLOTS[drop.weaponId]) {
          const swap = cleanDrop({ ...msg.swap, x: drop.x + 0.7, y: drop.y, z: drop.z + 0.4, yaw: drop.yaw + 0.8 });
          if (swap) spawnRoomDrop(room, swap, 'swap', player.id);
        }
        break;
      }
      case 'roundClaim': {
        if (!room || room.phase !== 'live') return;
        // nao confia no cliente: so encerra se o servidor tambem ve
        // um time zerado (ou os dois, no empate)
        const alive = aliveByTeam(room);
        if (alive.insurgentes > 0 && alive.militares > 0) return;
        if (room.bomb && room.bomb.state === 'planted' && alive.militares > 0) return;
        const winner = alive.insurgentes === alive.militares ? null
          : (alive.insurgentes > alive.militares ? 'insurgentes' : 'militares');
        endRound(room, winner, String(msg.reason || '').slice(0, 60));
        break;
      }
      case 'bombAction': {
        /* plantar/defusar: servidor valida time, vida, posição e tempo.
           Humano age por si; bot só o dono da sala anuncia. */
        if (!room || room.phase !== 'live' || !room.bomb) return;
        const action = String(msg.action || '');
        if (action === 'cancel') {
          if (room.bomb.action && (room.bomb.action.byId === player.id ||
              (room.hostId === player.id && room.bomb.action.byChar === String(msg.char || '')))) {
            clearTimeout(room.bombActionTimer); room.bombActionTimer = null;
            room.bomb.action = null; broadcastBomb(room);
          }
          return;
        }
        if (action !== 'plant' && action !== 'defuse') return;
        if (room.bomb.action) return; // já tem alguém plantando/defusando
        const charId = String(msg.char || player.char);
        const isBotActor = ![...room.players.values()].some(p => p.char === charId);
        if (isBotActor && room.hostId !== player.id) return;
        if (!isBotActor && charId !== player.char) return;
        if (!CHARACTERS[charId] || !actorAlive(room, charId)) return;
        const pos = actorPos(room, player, charId);
        if (!pos) return;
        let site = null;
        if (action === 'plant') {
          if (CHARACTERS[charId] !== 'insurgentes') return;
          if (room.bomb.state !== 'carried' || room.bomb.carrierChar !== charId) return;
          for (const [name, s] of Object.entries(BOMB_SITES)) {
            if (Math.hypot(pos.x - s.x, pos.z - s.z) <= BOMB_SITE_RADIUS) site = name;
          }
          if (!site) return;
        } else {
          if (CHARACTERS[charId] !== 'militares') return;
          if (room.bomb.state !== 'planted') return;
          if (Math.hypot(pos.x - room.bomb.x, pos.z - room.bomb.z) > 4.5) return;
          site = room.bomb.site;
        }
        const secs = action === 'plant' ? PLANT_SECONDS : DEFUSE_SECONDS;
        room.bomb.action = { type: action, byChar: charId, byId: player.id, site, endsAt: Date.now() + secs * 1000 };
        broadcastBomb(room);
        clearTimeout(room.bombActionTimer);
        room.bombActionTimer = setTimeout(() => {
          room.bombActionTimer = null;
          if (!room.bomb || !room.bomb.action || room.phase !== 'live') return;
          const act = room.bomb.action;
          room.bomb.action = null;
          const p2 = actorPos(room, player, act.byChar);
          if (!actorAlive(room, act.byChar) || !p2) { broadcastBomb(room); return; }
          if (act.type === 'plant') {
            const s = BOMB_SITES[act.site];
            if (room.bomb.state !== 'carried' || room.bomb.carrierChar !== act.byChar ||
                Math.hypot(p2.x - s.x, p2.z - s.z) > BOMB_SITE_RADIUS + 1.5) { broadcastBomb(room); return; }
            room.bomb.state = 'planted';
            room.bomb.site = act.site;
            room.bomb.x = Math.max(s.x - BOMB_SITE_RADIUS, Math.min(s.x + BOMB_SITE_RADIUS, p2.x));
            room.bomb.z = Math.max(s.z - BOMB_SITE_RADIUS, Math.min(s.z + BOMB_SITE_RADIUS, p2.z));
            room.bomb.endsAt = Date.now() + BOMB_SECONDS * 1000;
            clearTimers(room); // relógio da rodada para; manda o da bomba
            room.roundEndsAt = room.bomb.endsAt;
            clearTimeout(room.bombTimer);
            room.bombTimer = setTimeout(() => bombExploded(room), BOMB_SECONDS * 1000);
            broadcastBomb(room);
            broadcast(room, { type: 'bombPlanted', site: act.site, byChar: act.byChar, endsAt: room.bomb.endsAt, bombSeconds: BOMB_SECONDS });
          } else {
            if (room.bomb.state !== 'planted' ||
                Math.hypot(p2.x - room.bomb.x, p2.z - room.bomb.z) > 5.5) { broadcastBomb(room); return; }
            room.bomb.state = 'defused';
            broadcastBomb(room);
            broadcast(room, { type: 'bombDefused', site: room.bomb.site, byChar: act.byChar });
            endRound(room, 'militares', 'BOMBA DESARMADA NO SITE ' + room.bomb.site);
          }
        }, secs * 1000);
        break;
      }
      case 'radio': {
        /* rádio de equipe (bots/humanos): só o próprio time ouve */
        if (!room || room.phase !== 'live') return;
        const nowR = Date.now();
        if (nowR - player.lastRadioAt < 2500) return;
        player.lastRadioAt = nowR;
        const phrase = String(msg.phrase || '').replace(/[<>]/g, '').slice(0, 80);
        if (!phrase) return;
        const fromChar = CHARACTERS[msg.fromChar] && CHARACTERS[msg.fromChar] === player.team
          ? msg.fromChar : player.char;
        for (const p of room.players.values()) {
          if (p.id !== player.id && p.team === player.team) {
            send(p.ws, { type: 'radio', phrase, fromChar });
          }
        }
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
