/* Gera as falas com o Fish Audio durante o build (ex.: no Render).
   FISH_API_KEY  chave da API (só variável de ambiente, nunca no código)
   FISH_VOICES   m1=ID,m2=ID,m3=ID,m4=ID,m5=ID,f1=ID,ann=ID  (ID = fim do link fish.audio/m/ID)
   FISH_MODEL    opcional
   Sem essas variáveis, ou se algo falhar, o jogo usa as vozes que já vêm nele. */
'use strict';
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'public', 'voices'), out = path.join(dir, 'fish');
const API = process.env.FISH_API_URL || 'https://api.fish.audio';
const ANN = { planted: 'A bomba foi plantada.', defused: 'Bomba desarmada.', exploded: 'A bomba explodiu.',
  drop: 'Suprimento aéreo a caminho.', minute: 'Resta um minuto.', thirty: 'Trinta segundos.',
  double: 'Abate duplo!', triple: 'Abate triplo!', multi: 'Imparável!', ace: 'Equipe inimiga eliminada!' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const deadline = Date.now() + 9 * 60 * 1000;
let model = process.env.FISH_MODEL || 's3-pro-free';

async function tts(key, voice, text) {
  for (let i = 0; i < 4; i++) {
    if (Date.now() > deadline) throw new Error('tempo esgotado');
    let res;
    try {
      res = await fetch(API + '/v1/tts', { method: 'POST', signal: AbortSignal.timeout(45000),
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', model },
        body: JSON.stringify({ text, reference_id: voice, format: 'mp3' }) });
    } catch (e) { await sleep(3000); continue; }
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    const msg = (await res.text()).slice(0, 200);
    if (res.status === 429 || res.status >= 500) { await sleep(5000 * (i + 1)); continue; }
    throw new Error('HTTP ' + res.status + ' ' + msg);
  }
  throw new Error('sem resposta após várias tentativas');
}

async function main() {
  const key = process.env.FISH_API_KEY;
  const voices = {};
  String(process.env.FISH_VOICES || '').split(',').forEach((p) => {
    const m = p.trim().match(/^(m[1-5]|f1|ann)\s*=\s*(?:.*\/m\/)?([A-Za-z0-9]+)\/?$/);
    if (m) voices[m[1]] = m[2];
  });
  fs.rmSync(out, { recursive: true, force: true });
  if (!key || !Object.keys(voices).length) { console.log('[fish] sem FISH_API_KEY/FISH_VOICES: usando vozes padrão'); return; }
  const lines = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).lines;
  fs.mkdirSync(out, { recursive: true });
  const done = [];
  for (const [profile, id] of Object.entries(voices)) {
    const jobs = [];
    if (profile === 'ann') for (const [k, t] of Object.entries(ANN)) jobs.push(['ann_' + k, t]);
    else for (const [cat, list] of Object.entries(lines)) list.forEach((t, i) => {
      t = t.replace('{eu}', 'eu').replace('{so}', profile === 'f1' ? 'sozinha' : 'sozinho');
      if (profile === 'f1') t = t.replace('Homem caído', 'Aliado caído');
      jobs.push([`${profile}_${cat}_${i}`, t]);
    });
    try {
      for (const [name, text] of jobs) fs.writeFileSync(path.join(out, name + '.mp3'), await tts(key, id, text));
      done.push(profile);
      fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({ voices: done }));
      console.log('[fish] voz pronta:', profile);
    } catch (e) { console.log('[fish] voz', profile, 'falhou:', e.message); }
  }
}
main().catch((e) => console.log('[fish] erro:', e.message)); /* nunca derruba o build */
