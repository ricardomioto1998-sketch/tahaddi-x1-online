'use strict';
/* Teste automático: sobe o servidor e simula dois jogadores na mesma sala.
   Uso: npm test */
const { spawn } = require('child_process');
const http = require('http');
const WebSocket = require('ws');

const PORT = 3457;
const base = `http://localhost:${PORT}`;
let failures = 0;
function check(name, ok) {
  console.log((ok ? '✅' : '❌') + ' ' + name);
  if (!ok) failures++;
}
function get(path) {
  return new Promise((resolve, reject) => {
    http.get(base + path, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ status: res.statusCode, data }));
    }).on('error', reject);
  });
}
function client(port) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://localhost:${port || PORT}`);
    const c = { ws, msgs: [], waiters: [] };
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw);
      c.msgs.push(msg);
      c.waiters = c.waiters.filter((w) => {
        if (w.type === msg.type) { w.resolve(msg); return false; }
        return true;
      });
    });
    c.waitFor = (type, timeout = 5000) => new Promise((res, rej) => {
      const found = c.msgs.find((m) => m.type === type);
      if (found) return res(found);
      const w = { type, resolve: res };
      c.waiters.push(w);
      setTimeout(() => rej(new Error('timeout esperando ' + type)), timeout);
    });
    c.send = (obj) => ws.send(JSON.stringify(obj));
    ws.on('open', () => resolve(c));
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFrom(c, mark, type, pred, timeout = 5000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const m = c.msgs.slice(mark).find((x) => x.type === type && (!pred || pred(x)));
    if (m) return m;
    await sleep(20);
  }
  throw new Error('timeout esperando ' + type);
}

(async () => {
  const server = spawn('node', ['server.js'], {
    cwd: __dirname + '/..',
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  try {
    await sleep(900);
    const health = await get('/health');
    check('servidor responde /health', health.status === 200 && health.data.includes('"ok":true'));
    const home = await get('/');
    check('página do jogo é servida', home.status === 200 && home.data.includes('tahaddi'));
    const online = await get('/online.js');
    check('online.js é servido', online.status === 200 && online.data.includes('__OH'));
    const enh = await get('/enhancements.js');
    check('enhancements.js é servido', enh.status === 200 && enh.data.includes('detailWeapon'));
    check('todos os personagens lado a lado, sem setas/carrossel',
      home.data.includes('charLineup') && home.data.includes('charRow') &&
      !home.data.includes('charPrev') && !home.data.includes('charNext') &&
      !online.data.includes('oCharPrev') && !online.data.includes('lCharNext') &&
      online.data.includes('oCharGrid') && online.data.includes('oCharCard'));
    check('tela principal primeiro: Modo Casual + Modo Online',
      home.data.includes('JOGAR ONLINE') && home.data.includes('▶ JOGAR') && home.data.includes('btnOnline'));
    check('painel online abre/fecha com X (não sobrepõe ao abrir)',
      online.data.includes('oClose') && online.data.includes('openOnlinePanel') &&
      online.data.includes('closeOnlinePanel') && online.data.includes('#onlineUI{position:fixed;inset:0;z-index:60;display:none'));
    check('personagem realista de corpo inteiro (rosto/barba/equipamento)',
      home.data.includes('charFigureSVG') && home.data.includes('corpo inteiro') &&
      home.data.includes('beard:') && home.data.includes('female:1') &&
      online.data.includes('charFigureSVG'));
    check('mira configurável (ponto/bolinha/cruz + cores)',
      home.data.includes('chShapeRow') && home.data.includes('data-shape="bolinha"') && home.data.includes('#35e065'));
    const world = await get('/world.js');
    check('mapas com interiores e túneis', world.data.includes('function house') && world.data.includes('function tunnel') && world.data.includes('function floresta'));
    check('setinha de equipe azul/vermelha', home.data.includes('#2f8fff') && home.data.includes('#ff3b30'));
    check('microfone da equipe (tecla K)', online.data.includes('KeyK') && online.data.includes("type: 'voice'"));
    check('UI de salas abertas + seletores de tamanho/visibilidade',
      online.data.includes('oRoomList') && online.data.includes('oSize') &&
      online.data.includes('oVisibility') && online.data.includes('lSize') &&
      online.data.includes("case 'roomList'") && online.data.includes('SALAS ABERTAS'));
    check('cliente chama setTeamSize antes da partida e limita bots a 11',
      online.data.includes('B.setTeamSize(msg.size || 5, me.char, humanChars())') &&
      online.data.includes('.slice(0, 11)'));
    check('identidade TAHADDI sem X1 + logo/favicon',
      home.data.includes('<title>TAHADDI') && home.data.includes('tahaddi-logo.png') &&
      home.data.includes('favicon.png') && !home.data.includes('tahaddi X1') &&
      !online.data.includes('X1 <em>tahaddi</em>'));
    const logo = await get('/tahaddi-logo.png');
    check('logo TAHADDI é servida', logo.status === 200 && logo.data.length > 10000);
    check('armas por números: faca inicial + slots 1-5',
      home.data.includes("slots:{1:'knife',2:null,3:null,4:null,5:null}") &&
      home.data.includes('switchToSlot') && home.data.includes('SLOT_LABELS') &&
      home.data.includes('1 FACA · 2 PISTOLA · 3 SMG · 4 FUZIL · 5 SNIPER'));
    check('faca corpo a corpo + correr mais rápido',
      home.data.includes('function knifeAttack') && home.data.includes('moveMult:1.14') &&
      home.data.includes('SFX.knifeHit'));
    check('pistolas diferentes + som próprio por arma',
      home.data.includes('GUN_SOUND_PROFILES') && home.data.includes('gunshotSound') &&
      home.data.includes("sound:'glock',auto:true") && home.data.includes("sound:'usp',auto:false") &&
      home.data.includes("sound:'deagle',auto:false"));
    check('bots com faca/pistola conforme economia',
      home.data.includes("Math.random()<0.58?'pistol':'knife'") &&
      home.data.includes('hasPistol') && home.data.includes("botSwitchWeapon(f,'knife')"));
    check('bots insano: rajada precisa no corpo + sprint + rádio da equipe',
      home.data.includes('botRadioCallout') && JSON.parse(require('fs').readFileSync(require('path').join(__dirname,'../public/voices/manifest.json'),'utf8')).lines.spotted.length>=3 &&
      home.data.includes('sprint:1.42') && home.data.includes('acc=Math.min(acc,0.78)'));
    check('física rígida: colliders em tudo + substeps anti-tunneling + degrau 0,55m',
      home.data.includes('moveWithCollision') && home.data.includes('STEP_UP') &&
      home.data.includes('colliderGrid'));
    check('casas sem porta: vão aberto de 2,3m (só passa pelo vão)',
      world.data.includes('w: 2.3') && world.data.includes("kind: 'doorIn'"));
    check('bots inteligentes: navegação fina + POIs (casas/túneis) + A*',
      home.data.includes('navPOIs') && home.data.includes('findPath') &&
      world.data.includes("kind: 'door'") && world.data.includes("'tunnelOut'"));
    check('bots anti-preso: progresso, backtrack pela trilha e ponto livre',
      home.data.includes('stuckLevel') && home.data.includes('backtrackDir') &&
      home.data.includes('nearestFreePoint') && home.data.includes('Anti-preso escalonado') &&
      home.data.includes('whiskers'));
    check('online: rodada de 1 min, mapa explode e vem a próxima rodada',
      home.data.includes('id="matchClock"') &&
      home.data.includes('function explodeMap') && home.data.includes('O MAPA') &&
      home.data.includes('RODADA ') && home.data.includes('__tahaddiOnlineActive') &&
      online.data.includes("case 'mapExplode'") && online.data.includes('roundEndsAt'));
    const plus = await get('/online-plus.js');
    check('online-plus: bomba A/B, espectador, patente/skins, minimapa e pôr-do-sol',
      plus.status === 200 && plus.data.includes('bombAction') &&
      plus.data.includes('cycleSpectate') && plus.data.includes('__spectateChar') &&
      plus.data.includes('PATENTE') && plus.data.includes('SKINS') &&
      plus.data.includes('drawBombOnRadar') && plus.data.includes('alhajar') &&
      home.data.includes('online-plus.js') && home.data.includes('ONLINE_RECOIL') &&
      online.data.includes('showHitmarker') && online.data.includes("case 'radio'"));
    check('jogabilidade: coyote/buffer de pulo, fila de troca, dano direcional',
      home.data.includes('coyoteT') && home.data.includes('jumpBufferT') &&
      home.data.includes('queuedWeapon') && home.data.includes('id="dmgDir"'));
    check('voz "Vamos lá" só no respawn ao fim da compra (1x por rodada)',
      home.data.includes("speakVamosLa") && home.data.includes("'Vamos lá!'") &&
      home.data.includes('vamosLaRound===key'));
    check('loot: drop na morte, prompt E flutuante, X dropa, botão mobile PEGAR',
      home.data.includes('deathWeaponDrop(botDropDescriptor(f))') &&
      home.data.includes('makeDropPromptSprite') && home.data.includes("e.code==='KeyE'") &&
      home.data.includes("e.code==='KeyX'") && home.data.includes('btnPickup') &&
      home.data.includes('pickupPrompt') && home.data.includes('applyPickedWeapon'));
    check('loot online sincronizado pelo servidor (sem duplicar)',
      online.data.includes("case 'dropSpawn'") && online.data.includes("type: 'pickupRequest'") &&
      online.data.includes("type: 'dropRequest'") && online.data.includes('onlineDrops'));
    check('loja abre sozinha no respawn já nas pistolas (slot 2, faca no 1)',
      home.data.includes('buyTab=0; /* loja abre sozinha já na aba PISTOLAS (slot 2) */') &&
      home.data.includes('VOCÊ COMEÇA DE FACA [1] · COMPRE UMA PISTOLA [2]') &&
      home.data.includes('pistolCallout') &&
      home.data.includes("title:'PISTOLAS · [2]'") &&
      home.data.includes('price:200') && home.data.includes('money=800') &&
      online.data.includes('loja abre sozinha no respawn, já nas pistolas') &&
      online.data.includes("msg.phase === 'buy' && B.phase !== 'buy'"));
    check('texturas procedurais ricas + paleta por mapa + anisotropia/bump',
      home.data.includes('texStucco') && home.data.includes('texSteelBlue') &&
      home.data.includes('texRoofTile') && home.data.includes('applyMapPalette') &&
      home.data.includes('MAP_PALETTES') && home.data.includes('getMaxAnisotropy') &&
      home.data.includes('bumpMap') && home.data.includes('texDustBase') &&
      home.data.includes('argamassa escura'));
    check('viewmodel distinto por arma (14 variantes) + saque em duas fases',
      home.data.includes('weaponVariantGroups') &&
      ['glock','usp','p250','deagle','mp5','p90','nova','xm','galil','ak','m4','scout','awp','knife']
        .every((id) => (() => { const src = require('fs').readFileSync(require('path').join(__dirname, '../public/arsenal.js'), 'utf8'); return src.includes('W.' + id + ' =') || src.includes("'" + id + "'"); })()) &&
      home.data.includes('arsenal.js') && home.data.includes('TahaddiArsenal.build') &&
      home.data.includes('WEAPON_VIEW') && home.data.includes('commitWeaponSwitch') &&
      home.data.includes('pendingWeapon') && home.data.includes('shownWeaponId'));
    check('cérebro individual por bot (persona, memória, audição, rotas próprias)',
      home.data.includes('BOT_PERSONAS') && home.data.includes('makeBotBrain') &&
      home.data.includes('huntPointFor') && home.data.includes('brain.memory') &&
      home.data.includes('focusWounded') && home.data.includes('targetLock') &&
      home.data.includes('POI já é destino de aliado'));
    check('música árabe limpa: oud hijaz espaçado + darbuka maqsum (96bpm)',
      home.data.includes('oudNote') && home.data.includes('maqsum') &&
      home.data.includes('60/96/2') && home.data.includes('hijaz') &&
      !home.data.includes('electroKick') && !home.data.includes('synthLead') && home.data.includes('vocalChant'));
    check('terroristas com nomes árabes (Hamed, Mohamed, Riad, Tariq, Khalid, Omar)',
      home.data.includes("name:'TERRORISTAS'") &&
      ['HAMED','MOHAMED','RIAD','TARIQ','KHALID','OMAR'].every((n) => home.data.includes("name:'" + n + "'")) &&
      !home.data.includes('INSURGENTES') && online.data.includes('TERRORISTAS') &&
      !online.data.includes('>Insurgentes<') && !online.data.includes('value="lenda"') &&
      online.data.includes('value="insano"'));
    check('granada na mão (G equipa, segurar carrega, soltar lança) + mira com arco/marcador',
      home.data.includes('equipGrenade') && home.data.includes('nadeEquipped') &&
      home.data.includes('updateNadeAim') && home.data.includes('nadeTraj') &&
      home.data.includes('nadeLand') && home.data.includes('nadeAim') &&
      home.data.includes("e.code==='KeyG')equipGrenade()") &&
      home.data.includes('launchEquippedGrenade') && home.data.includes('FORÇA'));
    check('online: reconexão automática + troca de dono no meio da partida',
      online.data.includes('hostChange') && online.data.includes('reconnectTimer') &&
      online.data.includes('VOCÊ VIROU O DONO DA SALA') && online.data.includes('rejoin: true') &&
      online.data.includes('RECONECTADO'));
    check('personagens novos dune/atlas + tamanhos de time no jogo',
      home.data.includes("id:'dune'") && home.data.includes("id:'atlas'") &&
      home.data.includes('setTeamSize') && home.data.includes('teamLabel'));

    // Jogador 1 cria sala "Só amigos"
    const a = await client();
    await a.waitFor('welcome');
    a.send({ type: 'create', name: 'Ricardo', team: 'insurgentes', char: 'desert', mode: 'amigos', map: 'alhajar', difficulty: 'normal' });
    const lobbyA = await a.waitFor('lobby');
    check('sala criada com código de 6 letras', /^[A-Z0-9]{6}$/.test(lobbyA.code));
    check('modo só amigos sem bots no lobby', lobbyA.mode === 'amigos' && lobbyA.players.length === 1);

    // Jogador 2 entra com o código, no outro time
    const b = await client();
    await b.waitFor('welcome');
    b.send({ type: 'join', code: lobbyA.code, name: 'Amigo', team: 'militares', char: 'falcon' });
    const lobbyB = await b.waitFor('lobby');
    check('segundo jogador entrou com o código', lobbyB.players.length === 2);
    await sleep(150);
    const lobbyA2 = a.msgs.filter((m) => m.type === 'lobby').pop();
    check('dono da sala vê o amigo no lobby', lobbyA2.players.length === 2);

    // Código errado é recusado
    const c = await client();
    await c.waitFor('welcome');
    c.send({ type: 'join', code: 'XXXXXX', name: 'Perdido', team: 'insurgentes', char: 'shadow' });
    const errMsg = await c.waitFor('error');
    check('código inválido é recusado', /não encontrada/.test(errMsg.message));
    c.ws.close();

    // Começa a partida: fase de compra, os dois prontos, rodada ao vivo
    a.send({ type: 'start' });
    const startA = await a.waitFor('matchStart');
    const startB = await b.waitFor('matchStart');
    check('partida começou para os dois', startA.code === lobbyA.code && startB.players.length === 2);
    const buyPhase = await a.waitFor('phase');
    check('fase de compra de 15s', buyPhase.phase === 'buy' && buyPhase.seconds === 15);
    a.send({ type: 'ready' });
    b.send({ type: 'ready' });
    await sleep(300);
    const livePhase = a.msgs.filter((m) => m.type === 'phase').pop();
    check('rodada ao vivo quando os dois estão prontos', livePhase.phase === 'live');

    // Um vê o outro se mexendo
    a.send({ type: 'state', pos: { x: 1, y: 0, z: 40 }, yaw: 0.5, pitch: 0, hp: 100, alive: true, armor: 0, helmet: false, weapon: 'glock', crouch: false, speed: 5 });
    const stateB = await b.waitFor('state');
    check('jogador 2 vê a posição do jogador 1', stateB.char === 'desert' && stateB.pos.x === 1 && stateB.pos.z === 40);
    b.send({ type: 'state', pos: { x: -2, y: 0, z: -40 }, yaw: 3.1, pitch: 0, hp: 100, alive: true, armor: 100, helmet: true, weapon: 'usp', crouch: true, speed: 0 });
    const stateA = await a.waitFor('state');
    check('jogador 1 vê a posição do jogador 2', stateA.char === 'falcon' && stateA.armor === 100);

    // Tiro e headshot: dano chega no alvo
    a.send({ type: 'shot', origin: { x: 1, y: 1.6, z: 40 }, dir: { x: 0, y: 0, z: -1 }, weapon: 'glock' });
    const shotB = await b.waitFor('shot');
    check('tiro é sincronizado', shotB.fromChar === 'desert');
    a.send({ type: 'hit', targetChar: 'falcon', dmg: 150, zone: 'head', weaponName: 'GLOCK-18', attackerChar: 'desert' });
    const hitB = await b.waitFor('hit');
    check('headshot chega no alvo com dano letal', hitB.dmg === 150 && hitB.zone === 'head');

    // Morte encerra a rodada (1x1 só amigos) e soma o placar
    b.send({ type: 'death', victimChar: 'falcon', attackerChar: 'desert', zone: 'head', weaponName: 'GLOCK-18' });
    const deathA = await a.waitFor('death');
    check('morte é avisada para a sala', deathA.victimChar === 'falcon');
    const roundEnd = await a.waitFor('roundEnd');
    check('rodada termina com vitória dos insurgentes', roundEnd.winnerTeam === 'insurgentes' && roundEnd.score.insurgentes === 1);

    // Voz da equipe: aliado ouve, inimigo não
    const d = await client();
    await d.waitFor('welcome');
    // sala em partida não aceita entrada; usa nova sala para testar a voz
    const e = await client();
    await e.waitFor('welcome');
    e.send({ type: 'create', name: 'Voz1', team: 'insurgentes', char: 'desert', mode: 'amigos', map: 'dubai', difficulty: 'normal' });
    const lobbyE = await e.waitFor('lobby');
    const f = await client();
    await f.waitFor('welcome');
    f.send({ type: 'join', code: lobbyE.code, name: 'Aliado', team: 'insurgentes', char: 'shadow' });
    await f.waitFor('lobby');
    const g = await client();
    await g.waitFor('welcome');
    g.send({ type: 'join', code: lobbyE.code, name: 'Inimigo', team: 'militares', char: 'falcon' });
    await g.waitFor('lobby');
    const pcm = Buffer.alloc(3200).toString('base64');
    e.send({ type: 'voice', sampleRate: 16000, data: pcm });
    const voiceF = await f.waitFor('voice', 3000);
    check('voz chega no aliado da mesma equipe', voiceF.fromName === 'Voz1' && voiceF.data === pcm);
    await sleep(400);
    check('voz NÃO chega no time inimigo', !g.msgs.some((m) => m.type === 'voice'));
    d.ws.close(); e.ws.close(); f.ws.close(); g.ws.close();
    a.ws.close(); b.ws.close();

    // ---- Salas abertas públicas (lista em tempo real) ----
    const listener = await client();
    const list0 = await listener.waitFor('roomList');
    const sala1 = list0.rooms.find((r) => r.name === 'Sala 1');
    const sala4 = list0.rooms.find((r) => r.name === 'Sala 4');
    check('salas abertas listadas ao conectar (Sala 1 a 6 persistentes)',
      list0.rooms.length >= 6 &&
      ['Sala 1', 'Sala 2', 'Sala 3', 'Sala 4', 'Sala 5', 'Sala 6']
        .every((n) => list0.rooms.some((r) => r.name === n && r.persistent)));
    check('lista mostra jogadores/max, tamanho, modo, mapa, fase e vagas',
      !!sala1 && sala1.players === 0 && sala1.maxPlayers === 10 && sala1.size === 5 &&
      sala1.mode === 'bots' && sala1.map === 'alhajar' && sala1.phase === 'lobby' &&
      sala1.vacancies === 10 && sala1.teamCounts.insurgentes === 0);
    check('salas persistentes variam tamanho/modo (X1, 4x4, 6x6, só amigos)',
      list0.rooms.some((r) => r.size === 1) && list0.rooms.some((r) => r.size === 4) &&
      list0.rooms.some((r) => r.size === 6) && list0.rooms.some((r) => r.mode === 'amigos'));

    // Entrar numa sala aberta pelo código vindo da lista
    const guest = await client();
    await guest.waitFor('welcome');
    let mark = listener.msgs.length;
    guest.send({ type: 'join', code: sala1.code, name: 'Visitante', team: 'insurgentes', char: 'desert' });
    const guestLobby = await guest.waitFor('lobby');
    check('entrou numa sala aberta da lista',
      guestLobby.code === sala1.code && guestLobby.size === 5 &&
      guestLobby.visibility === 'public' && guestLobby.players.length === 1);
    const list1 = await waitFrom(listener, mark, 'roomList', (m) => {
      const r = m.rooms.find((x) => x.code === sala1.code);
      return r && r.players === 1 && r.vacancies === 9;
    });
    check('lista atualiza em tempo real quando alguém entra', !!list1);
    mark = listener.msgs.length;
    guest.send({ type: 'leave' });
    await waitFrom(listener, mark, 'roomList', (m) => {
      const r = m.rooms.find((x) => x.code === sala1.code);
      return r && r.players === 0;
    });
    check('sala persistente continua na lista vazia (não some)', true);
    guest.ws.close();

    // Sala X1 persistente com bot: só 1 bot completa o outro lado
    const solo = await client();
    await solo.waitFor('welcome');
    solo.send({ type: 'join', code: sala4.code, name: 'SoloX1', team: 'insurgentes', char: 'desert' });
    const soloLobby = await solo.waitFor('lobby');
    check('X1 com bots: 1 humano + 1 bot (botChars limitado)',
      soloLobby.size === 1 && soloLobby.maxPlayers === 2 && soloLobby.bots.length === 1);
    solo.ws.close();

    // Sala privada não aparece; sala aberta do usuário aparece e some ao esvaziar
    const priv = await client();
    await priv.waitFor('welcome');
    priv.send({ type: 'create', name: 'Privado', team: 'insurgentes', char: 'desert', mode: 'bots', map: 'dubai', difficulty: 'normal', size: 5, visibility: 'private' });
    const privLobby = await priv.waitFor('lobby');
    check('5x5 com 1 humano: 9 bots, sem dune/atlas extras',
      privLobby.bots.length === 9 && !privLobby.bots.includes('dune') && !privLobby.bots.includes('atlas'));
    mark = listener.msgs.length;
    listener.send({ type: 'listRooms' });
    const listPriv = await waitFrom(listener, mark, 'roomList');
    check('sala privada não aparece na lista de abertas',
      !listPriv.rooms.some((r) => r.code === privLobby.code));

    const pub = await client();
    await pub.waitFor('welcome');
    pub.send({ type: 'create', name: 'Aberto', roomName: 'Sala do Teste', team: 'insurgentes', char: 'shadow', mode: 'bots', map: 'qatar', difficulty: 'normal', size: 4, visibility: 'public' });
    const pubLobby = await pub.waitFor('lobby');
    check('sala aberta criada pelo usuário (4x4, bots até o tamanho)',
      pubLobby.size === 4 && pubLobby.maxPlayers === 8 && pubLobby.bots.length === 7);
    mark = listener.msgs.length;
    listener.send({ type: 'listRooms' });
    const listPub = await waitFrom(listener, mark, 'roomList',
      (m) => m.rooms.some((r) => r.code === pubLobby.code));
    const pubEntry = listPub.rooms.find((r) => r.code === pubLobby.code);
    check('sala aberta do usuário aparece na lista com vagas',
      pubEntry.name === 'Sala do Teste' && pubEntry.size === 4 &&
      pubEntry.players === 1 && pubEntry.vacancies === 7);

    // Host troca tamanho/modo/mapa/dificuldade, mas não encolhe abaixo dos jogadores
    const ally = await client();
    await ally.waitFor('welcome');
    ally.send({ type: 'join', code: pubLobby.code, name: 'Aliado2', team: 'insurgentes', char: 'nomad' });
    await ally.waitFor('lobby');
    mark = pub.msgs.length;
    pub.send({ type: 'lobbyUpdate', mode: 'bots', map: 'qatar', difficulty: 'normal', size: 1 });
    const shrinkErr = await waitFrom(pub, mark, 'error', (m) => /Não cabe/.test(m.message));
    check('host não encolhe a sala abaixo dos jogadores do time', !!shrinkErr);
    mark = pub.msgs.length;
    pub.send({ type: 'lobbyUpdate', mode: 'bots', map: 'dubai', difficulty: 'dificil', size: 6 });
    const grown = await waitFrom(pub, mark, 'lobby', (m) => m.size === 6 && m.map === 'dubai' && m.difficulty === 'dificil');
    check('host troca tamanho/mapa/dificuldade no lobby', grown.maxPlayers === 12);
    ally.ws.close(); pub.ws.close(); priv.ws.close();
    await sleep(250);
    mark = listener.msgs.length;
    listener.send({ type: 'listRooms' });
    const listAfter = await waitFrom(listener, mark, 'roomList');
    check('sala aberta do usuário some quando esvazia',
      !listAfter.rooms.some((r) => r.code === pubLobby.code));

    // ---- Tamanho X1: capacidade 2, time cheio cai para o outro, terceiro recusado ----
    const x1a = await client();
    await x1a.waitFor('welcome');
    x1a.send({ type: 'create', name: 'X1A', team: 'insurgentes', char: 'desert', mode: 'amigos', map: 'alhajar', difficulty: 'normal', size: 1, visibility: 'private' });
    const x1Lobby = await x1a.waitFor('lobby');
    check('sala X1 criada (capacidade 2, sem bots no modo amigos)',
      x1Lobby.size === 1 && x1Lobby.maxPlayers === 2 && x1Lobby.bots.length === 0);
    const x1b = await client();
    await x1b.waitFor('welcome');
    x1b.send({ type: 'join', code: x1Lobby.code, name: 'X1B', team: 'insurgentes', char: 'shadow' });
    const x1LobbyB = await x1b.waitFor('lobby');
    const x1bPlayer = x1LobbyB.players.find((p) => p.name === 'X1B');
    check('join com time cheio cai para o outro time (X1)',
      x1LobbyB.players.length === 2 && x1LobbyB.vacancies === 0 &&
      x1bPlayer.team === 'militares');
    const x1c = await client();
    await x1c.waitFor('welcome');
    x1c.send({ type: 'join', code: x1Lobby.code, name: 'X1C', team: 'insurgentes', char: 'shadow' });
    const x1Err = await x1c.waitFor('error');
    check('terceiro jogador é recusado no X1 (sala cheia)', /cheia/.test(x1Err.message));
    mark = x1b.msgs.length;
    x1b.send({ type: 'setChar', team: 'insurgentes', char: 'shadow' });
    const x1SetErr = await waitFrom(x1b, mark, 'error', (m) => /Time cheio/.test(m.message));
    check('setChar respeita a capacidade do time destino', !!x1SetErr);
    x1a.send({ type: 'start' });
    const x1Start = await x1a.waitFor('matchStart');
    check('partida X1 começa com size=1', x1Start.size === 1 && x1Start.players.length === 2);
    x1a.ws.close(); x1b.ws.close(); x1c.ws.close();

    // ---- 6x6 com dune/atlas e botChars limitado ----
    const big = await client();
    await big.waitFor('welcome');
    big.send({ type: 'create', name: 'Big', team: 'insurgentes', char: 'dune', mode: 'bots', map: 'dubai', difficulty: 'normal', size: 6, visibility: 'private' });
    const bigLobby = await big.waitFor('lobby');
    check('6x6 aceita dune (insurgentes)',
      bigLobby.players[0].char === 'dune' && bigLobby.size === 6 && bigLobby.maxPlayers === 12);
    check('botChars limitado ao tamanho (6x6, 1 humano = 11 bots, com atlas)',
      bigLobby.bots.length === 11 && bigLobby.bots.includes('atlas'));
    const big2 = await client();
    await big2.waitFor('welcome');
    big2.send({ type: 'join', code: bigLobby.code, name: 'Big2', team: 'militares', char: 'atlas' });
    const bigLobby2 = await big2.waitFor('lobby');
    check('6x6 aceita atlas (militares) e os bots caem para 10',
      bigLobby2.players.some((p) => p.char === 'atlas') && bigLobby2.bots.length === 10);
    big.send({ type: 'start' });
    const bigStart = await big.waitFor('matchStart');
    check('partida 6x6 começa com size=6 e 10 bots',
      bigStart.size === 6 && bigStart.bots.length === 10);
    mark = big2.msgs.length;
    big.send({ type: 'bots', bots: Array.from({ length: 14 }, (_, i) => ({ char: ['desert','shadow','nomad','viper','scorpion','dune','falcon','valkyrie','ghost','rhino','sniper','atlas'][i % 12], alive: true, pos: { x: i, y: 0, z: 0 }, yaw: 0, hp: 100 })) });
    const botsMsg = await waitFrom(big2, mark, 'bots');
    check('servidor limita o estado de bots enviado a 11', botsMsg.bots.length === 11);
    big.ws.close(); big2.ws.close();

    // ---- Loot online: drop manual, pickup sem duplicar, swap e drop da morte ----
    const lootA = await client(); await lootA.waitFor('welcome');
    lootA.send({ type: 'create', name: 'LootA', team: 'insurgentes', char: 'desert', mode: 'amigos', map: 'alhajar', difficulty: 'normal', size: 5, visibility: 'private' });
    const lootLobby = await lootA.waitFor('lobby');
    const lootB = await client(); await lootB.waitFor('welcome');
    lootB.send({ type: 'join', code: lootLobby.code, name: 'LootB', team: 'militares', char: 'falcon' });
    await lootB.waitFor('lobby');
    lootA.send({ type: 'start' });
    await lootA.waitFor('matchStart');
    lootA.send({ type: 'ready' }); lootB.send({ type: 'ready' });
    await waitFrom(lootA, 0, 'phase', (m) => m.phase === 'live');
    lootA.send({ type: 'state', pos: { x: 0, y: 0, z: 40 }, yaw: 0, hp: 100, alive: true, weapon: 'ak' });
    lootB.send({ type: 'state', pos: { x: 2, y: 0, z: 40 }, yaw: 0, hp: 100, alive: true, weapon: 'usp' });
    await sleep(120);
    // faca não dropa
    let lm = lootA.msgs.length;
    lootA.send({ type: 'dropRequest', drop: { weaponId: 'knife', ammo: 0, x: 0, y: 0, z: 41 } });
    await sleep(250);
    check('faca não dropa (servidor recusa)', !lootA.msgs.slice(lm).some((m) => m.type === 'dropSpawn'));
    // drop manual válido: munição clampada no pente, todos veem
    lm = lootB.msgs.length;
    lootA.send({ type: 'dropRequest', drop: { weaponId: 'ak', ammo: 99, x: 0, y: 0, z: 41, yaw: 0 } });
    const spawn1 = await waitFrom(lootB, lm, 'dropSpawn', (m) => m.drop.weaponId === 'ak');
    check('drop manual sincronizado com munição clampada (99->30)',
      spawn1.source === 'manual' && spawn1.drop.ammo === 30 && !!spawn1.drop.id);
    // os dois apertam E: só um leva, o outro é recusado
    const lmA = lootA.msgs.length, lmB = lootB.msgs.length;
    lootB.send({ type: 'pickupRequest', dropId: spawn1.drop.id, x: 2, z: 40, swap: { weaponId: 'galil', ammo: 9 } });
    lootA.send({ type: 'pickupRequest', dropId: spawn1.drop.id, x: 0, z: 40 });
    const grant = await waitFrom(lootB, lmB, 'pickupGrant', (m) => m.drop.id === spawn1.drop.id);
    const denied = await waitFrom(lootA, lmA, 'pickupDenied', (m) => m.dropId === spawn1.drop.id);
    check('pickup sem duplicar: primeiro leva, segundo é recusado', !!grant && !!denied);
    const swapSpawn = await waitFrom(lootA, lmA, 'dropSpawn', (m) => m.source === 'swap' && m.drop.weaponId === 'galil');
    check('arma trocada do mesmo slot dropa no lugar (swap com munição)',
      swapSpawn.drop.ammo === 9);
    // longe demais não pega
    lootA.send({ type: 'state', pos: { x: -40, y: 0, z: -40 }, yaw: 0, hp: 100, alive: true, weapon: 'knife' });
    await sleep(400);
    const lmA2 = lootA.msgs.length;
    lootA.send({ type: 'pickupRequest', dropId: swapSpawn.drop.id, x: -40, z: -40 });
    const farDenied = await waitFrom(lootA, lmA2, 'pickupDenied', (m) => m.dropId === swapSpawn.drop.id);
    check('pickup longe demais é recusado pelo servidor', !!farDenied);
    // morte dropa a arma; repetir a morte não duplica; fim da rodada limpa
    const lmB2 = lootB.msgs.length;
    lootB.send({ type: 'death', victimChar: 'falcon', attackerChar: 'desert', zone: 'chest', weaponName: 'AK-47',
      drop: { weaponId: 'awp', ammo: 3, x: 2, y: 0, z: 40, yaw: 1 } });
    const deathDrop = await waitFrom(lootA, 0, 'dropSpawn', (m) => m.source === 'death' && m.drop.weaponId === 'awp');
    check('morte dropa a arma com a munição que tinha', deathDrop.drop.ammo === 3);
    lootB.send({ type: 'death', victimChar: 'falcon', attackerChar: 'desert', zone: 'chest', weaponName: 'AK-47',
      drop: { weaponId: 'awp', ammo: 3, x: 2, y: 0, z: 40, yaw: 1 } });
    await sleep(300);
    check('morte repetida não duplica o drop',
      lootA.msgs.filter((m) => m.type === 'dropSpawn' && m.source === 'death').length === 1);
    check('drops somem no fim da rodada (dropClear)',
      lootA.msgs.slice(lmB2).some((m) => m.type === 'dropClear') ||
      lootB.msgs.some((m) => m.type === 'dropClear'));
    lootA.ws.close(); lootB.ws.close();
    // ---- Loot de aliado: amigo dropa (X), outro amigo pega (E), sem duplicar ----
    const allyA = await client(); await allyA.waitFor('welcome');
    allyA.send({ type: 'create', name: 'AliadoA', team: 'insurgentes', char: 'desert', mode: 'amigos', map: 'qatar', difficulty: 'normal', size: 5, visibility: 'private' });
    const allyLobby = await allyA.waitFor('lobby');
    const allyC = await client(); await allyC.waitFor('welcome');
    allyC.send({ type: 'join', code: allyLobby.code, name: 'AliadoC', team: 'insurgentes', char: 'shadow' });
    await allyC.waitFor('lobby');
    const allyB = await client(); await allyB.waitFor('welcome');
    allyB.send({ type: 'join', code: allyLobby.code, name: 'InimigoB', team: 'militares', char: 'falcon' });
    await allyB.waitFor('lobby');
    allyA.send({ type: 'start' });
    await allyA.waitFor('matchStart');
    allyA.send({ type: 'ready' }); allyC.send({ type: 'ready' }); allyB.send({ type: 'ready' });
    await waitFrom(allyA, 0, 'phase', (m) => m.phase === 'live');
    allyA.send({ type: 'state', pos: { x: 0, y: 0, z: 40 }, yaw: 0, hp: 100, alive: true, weapon: 'usp' });
    allyC.send({ type: 'state', pos: { x: 2, y: 0, z: 40 }, yaw: 0, hp: 100, alive: true, weapon: 'deagle' });
    allyB.send({ type: 'state', pos: { x: 0, y: 0, z: -40 }, yaw: 0, hp: 100, alive: true, weapon: 'ak' });
    await sleep(150);
    let am = allyA.msgs.length;
    allyC.send({ type: 'dropRequest', drop: { weaponId: 'deagle', ammo: 5, x: 1, y: 0, z: 40, yaw: 0 } });
    const allyDrop = await waitFrom(allyA, am, 'dropSpawn', (m) => m.drop.weaponId === 'deagle');
    check('aliado dropa com X e o time vê o loot', allyDrop.source === 'manual' && allyDrop.drop.ammo === 5);
    const amA = allyA.msgs.length, amC = allyC.msgs.length;
    // A pega a Deagle do amigo; tenta "trocar" por AWP (slot errado) — servidor ignora o swap
    allyA.send({ type: 'pickupRequest', dropId: allyDrop.drop.id, x: 0, z: 40, swap: { weaponId: 'awp', ammo: 5 } });
    const allyGrant = await waitFrom(allyA, amA, 'pickupGrant', (m) => m.drop.id === allyDrop.drop.id);
    check('pegou arma dropada de AMIGO com E (grant do servidor)', !!allyGrant);
    await sleep(300);
    check('swap de slot diferente é recusado (sem inventar AWP)',
      !allyA.msgs.slice(amA).some((m) => m.type === 'dropSpawn' && m.source === 'swap'));
    allyC.send({ type: 'pickupRequest', dropId: allyDrop.drop.id, x: 2, z: 40 });
    const allyDenied = await waitFrom(allyC, amC, 'pickupDenied', (m) => m.dropId === allyDrop.drop.id);
    check('loot de aliado não duplica (segundo E recusado)', !!allyDenied);
    allyA.ws.close(); allyC.ws.close(); allyB.ws.close(); listener.ws.close();

    // ---- Correções online: dificuldade, validações, dono sai, ready ----
    const fixA = await client(); await fixA.waitFor('welcome');
    fixA.send({ type: 'create', name: 'FixA', team: 'insurgentes', char: 'desert', mode: 'amigos', map: 'alhajar', difficulty: 'lenda', size: 5, visibility: 'private' });
    const fixLobby = await fixA.waitFor('lobby');
    check('dificuldade "lenda" (cliente antigo) vira "insano", sem crash', fixLobby.difficulty === 'insano');
    const fixB = await client(); await fixB.waitFor('welcome');
    fixB.send({ type: 'join', code: fixLobby.code, name: 'FixB', team: 'militares', char: 'falcon' });
    await fixB.waitFor('lobby');
    const fixC = await client(); await fixC.waitFor('welcome');
    fixC.send({ type: 'join', code: fixLobby.code, name: 'FixC', team: 'militares', char: 'ghost' });
    await fixC.waitFor('lobby');
    const fixD = await client(); await fixD.waitFor('welcome');
    fixD.send({ type: 'join', code: fixLobby.code, name: 'FixD', team: 'militares', char: 'rhino' });
    await fixD.waitFor('lobby');
    const fixF = await client(); await fixF.waitFor('welcome');
    fixF.send({ type: 'join', code: fixLobby.code, name: 'FixF', team: 'insurgentes', char: 'shadow' });
    await fixF.waitFor('lobby');
    fixA.send({ type: 'start' });
    await fixA.waitFor('matchStart');
    fixA.send({ type: 'ready' }); fixC.send({ type: 'ready' }); fixD.send({ type: 'ready' }); fixF.send({ type: 'ready' });
    await sleep(200);
    // B sai na fase de compra: todos os restantes prontos -> rodada abre
    let fm = fixA.msgs.length;
    fixB.ws.close();
    const liveAfterLeave = await waitFrom(fixA, fm, 'phase', (m) => m.phase === 'live');
    check('sair na compra não trava a rodada (ready reavaliado)', !!liveAfterLeave);
    // roundClaim falso (ninguém morreu) é ignorado pelo servidor
    fm = fixA.msgs.length;
    fixA.send({ type: 'state', pos: { x: 0, y: 0, z: 40 }, yaw: 0, hp: 100, alive: true, weapon: 'knife' });
    fixA.send({ type: 'roundClaim', winnerTeam: 'insurgentes', reason: 'fake' });
    await sleep(350);
    check('roundClaim falso é recusado (servidor confere os vivos)',
      !fixA.msgs.slice(fm).some((m) => m.type === 'roundEnd'));
    // death de outro jogador (ghost, humano) anunciada por terceiro: recusada
    fixA.send({ type: 'death', victimChar: 'ghost', attackerChar: 'desert', zone: 'head', weaponName: 'AK-47' });
    await sleep(350);
    check('morte forjada de outro jogador é recusada',
      !fixA.msgs.slice(fm).some((m) => m.type === 'death' && m.victimChar === 'ghost'));
    // state absurdo é clampado
    const fmC = fixC.msgs.length;
    fixA.send({ type: 'state', pos: { x: 9999, y: 999, z: -9999 }, yaw: 'x', hp: 500, alive: true, weapon: 'ak' });
    const clamped = await waitFrom(fixC, fmC, 'state', (m) => m.char === 'desert');
    check('state absurdo é saneado (posição/hp/yaw)',
      clamped.pos.x <= 110 && clamped.pos.z >= -110 && clamped.hp === 100 && clamped.yaw === 0);
    // granada inválida não é espalhada; válida chega saneada
    const fmC2 = fixC.msgs.length;
    fixA.send({ type: 'grenade', grenadeType: 'nuke', origin: { x: 0, y: 1, z: 40 }, vel: { x: 0, y: 5, z: -20 }, fuse: 99, ownerChar: 'desert' });
    fixA.send({ type: 'grenade', grenadeType: 'he', origin: { x: 0, y: 1, z: 40 }, vel: { x: 0, y: 5, z: -20 }, fuse: 99, ownerChar: 'desert' });
    const nadeMsg = await waitFrom(fixC, fmC2, 'grenade', (m) => m.grenadeType === 'he');
    check('granada válida sincronizada com fuse clampado; tipo inválido ignorado',
      nadeMsg.fuse === 4 && !fixC.msgs.slice(fmC2).some((m) => m.grenadeType === 'nuke'));
    // dono sai no meio da partida: novo dono é avisado (assume os bots)
    const fmC3 = fixC.msgs.length;
    fixA.ws.close();
    const hostMsg = await waitFrom(fixC, fmC3, 'hostChange');
    check('dono sai no meio da partida -> hostChange para o novo dono', !!hostMsg.hostId);
    // entrar no meio da partida sem ser reconexão continua recusado
    const fixE = await client(); await fixE.waitFor('welcome');
    fixE.send({ type: 'join', code: fixLobby.code, name: 'FixE', team: 'militares', char: 'sniper' });
    const joinErr = await fixE.waitFor('error');
    check('join comum no meio da partida é recusado', /já começou/.test(joinErr.message));
    fixE.ws.close();
    // D cai e reconecta: volta para a mesma partida, já na fase ao vivo
    fixD.ws.close();
    await sleep(300);
    const fixD2 = await client(); await fixD2.waitFor('welcome');
    fixD2.send({ type: 'join', code: fixLobby.code, rejoin: true, name: 'FixD', team: 'militares', char: 'rhino' });
    const rejoinStart = await fixD2.waitFor('matchStart');
    check('reconexão volta para a partida em andamento (fase/placar/rodada)',
      rejoinStart.rejoin === true && rejoinStart.phase === 'live' &&
      rejoinStart.round === 1 && !!rejoinStart.score &&
      rejoinStart.players.some((p) => p.char === 'rhino'));
    fixC.ws.close(); fixD2.ws.close(); fixF.ws.close();

    // ---- Rodada de 1 min (env curta): explode -> próxima rodada ----
    // Servidor separado com relógios curtos (env de teste); produção:
    // rodada 180s, bomba 60s, plantar 3.2s, defusar 5s.
    const boomServer = spawn('node', ['server.js'], {
      cwd: __dirname + '/..',
      env: { ...process.env, PORT: '3458', TAHADDI_ROUND_SECONDS: '4',
        TAHADDI_EXPLODE_SECONDS: '1', TAHADDI_PLANT_SECONDS: '0.4',
        TAHADDI_DEFUSE_SECONDS: '0.4', TAHADDI_BOMB_SECONDS: '30' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    try {
      await sleep(900);
      const boom = await client(3458);
      await boom.waitFor('welcome');
      boom.send({ type: 'create', name: 'Boom', team: 'insurgentes', char: 'desert', mode: 'bots', map: 'alhajar', difficulty: 'normal', size: 1, visibility: 'private' });
      await boom.waitFor('lobby');
      boom.send({ type: 'start' });
      const boomStart = await boom.waitFor('matchStart');
      check('bomba nasce com o terrorista (carrier) e sites A/B no payload',
        boomStart.bomb && boomStart.bomb.state === 'carried' &&
        boomStart.bomb.carrierChar === 'desert' &&
        !!boomStart.bomb.sites.A && !!boomStart.bomb.sites.B);
      boom.send({ type: 'ready' });
      const live1 = await waitFrom(boom, 0, 'phase', (m) => m.phase === 'live' && m.round === 1);
      check('relógio da rodada vem do servidor (roundEndsAt + roundSeconds)',
        live1.roundSeconds === 4 && live1.roundEndsAt > Date.now() &&
        live1.roundEndsAt < Date.now() + 5500);
      const boomMark = boom.msgs.length;
      const exploded = await waitFrom(boom, boomMark, 'mapExplode', null, 9000);
      check('1 min sem vencedor: servidor manda o mapa explodir (scope round)',
        exploded.scope === 'round' && exploded.round === 1);
      const buy2 = await waitFrom(boom, boomMark, 'phase',
        (m) => m.phase === 'buy' && m.round === 2, 9000);
      check('depois da explosão: próxima rodada (compra, rodada 2, placar 0x0)',
        !!buy2 && buy2.score.insurgentes === 0 && buy2.score.militares === 0);

      // ---- Modo bomba: plantar no site A e defusar ----
      const mil = await client(3458);
      await mil.waitFor('welcome');
      // sala nova 1x1 só amigos p/ controlar os dois lados
      const t1 = await client(3458); await t1.waitFor('welcome');
      t1.send({ type: 'create', name: 'T', team: 'insurgentes', char: 'desert', mode: 'amigos', map: 'alhajar', difficulty: 'normal', size: 1, visibility: 'private' });
      const tLobby = await t1.waitFor('lobby');
      mil.send({ type: 'join', code: tLobby.code, name: 'M', team: 'militares', char: 'falcon' });
      await mil.waitFor('lobby');
      t1.send({ type: 'start' });
      await t1.waitFor('matchStart');
      t1.send({ type: 'ready' }); mil.send({ type: 'ready' });
      await waitFrom(t1, 0, 'phase', (m) => m.phase === 'live');
      // terrorista vai ao site A e planta
      t1.send({ type: 'state', pos: { x: -62, y: 0, z: 0 }, yaw: 0, hp: 100, alive: true, weapon: 'knife' });
      mil.send({ type: 'state', pos: { x: 62, y: 0, z: 0 }, yaw: 0, hp: 100, alive: true, weapon: 'knife' });
      await sleep(150);
      const plantMark = mil.msgs.length;
      t1.send({ type: 'bombAction', action: 'plant' });
      const planted = await waitFrom(mil, plantMark, 'bombPlanted', null, 6000);
      check('terrorista planta a bomba no site A (servidor confirma)',
        planted.site === 'A' && planted.endsAt > Date.now());
      // militar vai até a bomba e defusa
      mil.send({ type: 'state', pos: { x: -62, y: 0, z: 1 }, yaw: 0, hp: 100, alive: true, weapon: 'knife' });
      await sleep(150);
      const defMark = t1.msgs.length;
      mil.send({ type: 'bombAction', action: 'defuse' });
      const defused = await waitFrom(t1, defMark, 'bombDefused', null, 6000);
      check('militar defusa a bomba (servidor confirma)', defused.site === 'A');
      const roundEnd = await waitFrom(t1, defMark, 'roundEnd', null, 6000);
      check('defuse encerra a rodada p/ os militares',
        roundEnd.winnerTeam === 'militares' && /DESARMADA/.test(roundEnd.reason));
      // rádio de equipe: só o próprio time recebe
      const radioMark = mil.msgs.length;
      t1.send({ type: 'radio', phrase: 'Inimigo no A!', fromChar: 'desert' });
      await sleep(350);
      check('rádio não vaza para o time inimigo',
        !mil.msgs.slice(radioMark).some((m) => m.type === 'radio'));
      boom.ws.close(); t1.ws.close(); mil.ws.close();
    } finally {
      boomServer.kill();
    }
  } catch (e) {
    check('teste sem exceções (' + e.message + ')', false);
  } finally {
    server.kill();
  }
  console.log(failures === 0 ? '\n🎉 Todos os testes passaram.' : `\n⚠️ ${failures} teste(s) falharam.`);
  process.exit(failures === 0 ? 0 : 1);
})();
