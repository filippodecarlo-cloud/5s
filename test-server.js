// Prova automatica di 5S Live: avvia server.js su una porta libera, simula regia e studenti e controlla il flusso.
// Uso: node test-server.js   (nessuna dipendenza; serve Node 18 o successivo)
'use strict';
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const os = require('os');
const assert = require('assert');

const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = 'http://localhost:' + PORT;
const PIN = 'prova';
let ok = 0;
const check = (cond, msg) => { assert.ok(cond, msg); ok++; console.log('  ✓ ' + msg); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const srv = spawn(process.execPath, [path.join(__dirname, 'server.js'), String(PORT)], {
  env: Object.assign({}, process.env, { DOCENTE_PIN: PIN, FS_COUNTDOWN: '200', FS_OPEN: '', FS_SAVE: path.join(os.tmpdir(), '5s-live-test-' + PORT + '.json') }),
  stdio: ['ignore', 'pipe', 'inherit']
});

const req = (method, u, body) => fetch(BASE + u, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
  .then(async r => ({ status: r.status, json: await r.json().catch(() => null), text: '' }));
const getText = u => fetch(BASE + u).then(async r => ({ status: r.status, text: await r.text() }));

// client SSE minimo: raccoglie i messaggi
function sse(u) {
  const c = { msgs: [], closed: false };
  c.req = http.get(BASE + u, res => {
    c.status = res.statusCode;
    let buf = '';
    res.setEncoding('utf8');
    res.on('data', d => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
        const line = chunk.split('\n').find(l => l.startsWith('data: '));
        if (line) c.msgs.push(JSON.parse(line.slice(6)));
      }
    });
    res.on('end', () => { c.closed = true; });
  });
  c.req.on('error', () => { c.closed = true; });
  c.last = type => [...c.msgs].reverse().find(m => !type || m.type === type);
  c.close = () => c.req.destroy();
  return c;
}
async function waitFor(fn, msg, ms = 3000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (fn()) return; await sleep(30); }
  throw new Error('Tempo scaduto: ' + msg);
}
const ctl = (a, extra = '') => req('POST', `/api/ctl?pin=${PIN}&a=${a}${extra}`);

(async () => {
  await new Promise(r => srv.stdout.once('data', r));
  console.log('5S Live — prova del server sulla porta ' + PORT);

  console.log('Pagine');
  const home = await getText('/');
  check(home.status === 200 && home.text.includes('window.FIVES_TEAM=1') && home.text.includes('team.js') && home.text.includes('regia.js'), 'index.html servito con team.js e regia.js');
  check(!home.text.includes('<!--FIVES-TEAM-->'), 'marcatore sostituito');
  check((await getText('/team.js')).status === 200 && (await getText('/regia.js')).status === 200, 'team.js e regia.js serviti');
  check((await getText('/server.js')).status === 404 && (await getText('/../CLAUDE.md')).status === 404, 'altri file non serviti');

  console.log('Acceso / spento');
  check((await req('GET', '/api/ping')).json.off === true, 'parte spento');
  const s0 = sse('/api/events?p=abcdef01&name=Anna&team=Rossi');
  await waitFor(() => s0.closed, 'flusso chiuso da spento');
  check(s0.msgs[0] && s0.msgs[0].type === 'off', 'studente riceve «off» da spento');
  check((await req('POST', '/api/power?pin=sbagliato&on=1')).status === 403, 'accensione con PIN errato rifiutata');
  check((await req('POST', '/api/power?pin=' + PIN + '&extend=1')).status === 409, '+1 h rifiutato da spento');
  const on = await req('POST', '/api/power?pin=' + PIN + '&on=1');
  check(on.json.off === false && on.json.openUntil > Date.now(), 'il docente accende');
  const ext = await req('POST', '/api/power?pin=' + PIN + '&extend=1');
  check(ext.json.openUntil - on.json.openUntil >= 3599e3, '+1 h aggiunge un\'ora');
  check((await req('GET', '/api/pin?pin=' + PIN)).json.ok && !(await req('GET', '/api/pin?pin=x')).json.ok, 'verifica del PIN');

  console.log('Studenti e regia');
  const w = sse('/api/watch?pin=' + PIN);
  const a = sse('/api/events?p=abcdef01&name=Anna&team=Rossi');
  const b = sse('/api/events?p=abcdef02&name=Bruno&team=Rossi');
  const c = sse('/api/events?p=abcdef03&name=<b>Carla</b>&team=Verdi');
  await waitFor(() => a.last('init') && b.last('init') && c.last('init'), 'init studenti');
  check(a.last('init').session.status === 'idle' && a.last('init').me.name === 'Anna', 'init con sessione e nome');
  check(c.last('init').me.name === 'bCarla/b', 'nome ripulito da < >');
  check((await getText('/api/events?p=X')).status === 400, 'id studente non valido rifiutato');
  await waitFor(() => { const s = w.last('snap'); return s && s.players.filter(p => p.online).length === 3; }, 'regia vede 3 collegati');
  check(true, 'la regia vede 3 studenti collegati');
  check((await getText('/api/watch?pin=x')).status === 403, 'regia con PIN errato rifiutata');

  console.log('Flusso di un gioco');
  check((await ctl('intro', '&step=0')).status === 400, 'niente passo senza gioco');
  check((await ctl('game', '&game=num&mode=timed')).json.session.mode === 'timed', 'scelta gioco dei numeri a tempo');
  await waitFor(() => a.last('session') && a.last('session').session.game === 'num', 'studente riceve il gioco');
  check(true, 'gli studenti ricevono il gioco scelto');
  check((await ctl('go')).status === 409, '«Via» rifiutato prima di un passo');
  await ctl('intro', '&step=0');
  const g = await ctl('go');
  check(g.json.session.status === 'live' && g.json.session.startAt > Date.now(), '«Via» con conto alla rovescia');
  const run = g.json.session.run;
  check((await req('POST', '/api/result?p=abcdef01', { game: 'num', step: 0, run, r: { score: 18, reached: 18, time: 20, complete: false } })).json.ok, 'risultato di Anna accettato');
  check((await req('POST', '/api/result?p=abcdef02', { game: 'num', step: 1, run, r: { score: 5 } })).status === 409, 'risultato di un altro passo rifiutato');
  check((await req('POST', '/api/result?p=abcdef02', { game: 'bench', step: 0, run, r: { bench: 3 } })).status === 409, 'risultato di un altro gioco rifiutato');
  check((await req('POST', '/api/result?p=zzzzzz99', { game: 'num', step: 0, run, r: {} })).status === 404, 'studente sconosciuto rifiutato');
  check((await req('POST', '/api/progress?p=abcdef02', { game: 'num', step: 0, run, a: 15, b: 15 })).json.ok, 'avanzamento dal vivo accettato');
  await waitFor(() => { const p = w.last('snap').players.find(x => x.pid === 'abcdef02'); return p && p.live && p.live.a === 15; }, 'regia vede l\'avanzamento');
  check(true, 'la regia vede «arrivato al 15» di Bruno');
  check((await req('POST', '/api/progress?p=abcdef02', { game: 'num', step: 3, run, a: 1, b: 1 })).status === 409, 'avanzamento di un altro passo rifiutato');
  await ctl('close');
  check((await req('POST', '/api/result?p=abcdef02', { game: 'num', step: 0, run, r: { score: 12, reached: 12, time: 20, complete: false } })).json.ok, 'risultato accettato anche a passo chiuso (passo interrotto)');
  await waitFor(() => { const s = w.last('snap'); const p = s.players.find(x => x.pid === 'abcdef02'); return p && p.results.num && p.results.num[0]; }, 'regia riceve i risultati');
  const snap = w.last('snap');
  const an = snap.players.find(x => x.pid === 'abcdef01').results.num[0];
  check(an.score === 18 && an.mode === 'timed' && an.run === run, 'la regia vede il risultato con modalità e giro');
  await ctl('intro', '&step=1');
  check((await req('POST', '/api/result?p=abcdef03', { game: 'num', step: 0, run, r: { score: 9 } })).status === 409, 'risultato in ritardo (passo cambiato) rifiutato');
  // ripetizione di un passo: i risultati vecchi del passo si cancellano
  await ctl('intro', '&step=0');
  await ctl('go');
  await waitFor(() => { const s = w.last('snap'); return s.session.status === 'live' && !s.players.find(x => x.pid === 'abcdef01').results.num[0]; }, 'ripetizione azzera il passo');
  check(true, 'ripetere un passo azzera i suoi risultati');
  check((await ctl('months', '&v=9')).status === 400 && (await ctl('months', '&v=5')).json.session.months === 5, 'mesi senza audit (0-6)');
  check((await ctl('final')).json.session.status === 'final', 'risultati finali');
  check((await ctl('game', '&game=bench&mode=timed')).json.session.mode === 'free', 'l\'officina è sempre a tempo libero');
  check((await ctl('lobby')).json.session.game === null, 'ritorno all\'attesa');
  check((await req('POST', `/api/ctl?pin=x&a=lobby`)).status === 403, 'comando con PIN errato rifiutato');

  console.log('Togli studente, nuova lezione, spegnimento');
  await ctl('remove', '&pid=abcdef03');
  await waitFor(() => c.closed, 'Carla scollegata');
  check(c.last().type === 'removed', 'studente tolto riceve «removed»');
  const rs = await req('POST', '/api/reset?pin=' + PIN);
  check(rs.json.ok, 'nuova lezione');
  await waitFor(() => a.closed && b.closed, 'studenti scollegati al reset');
  check(a.last().type === 'reset', 'gli studenti ricevono «reset»');
  await waitFor(() => w.last('snap').players.length === 0, 'regia vuota');
  check(true, 'la regia non ha più studenti');
  const d = sse('/api/events?p=abcdef04&name=Dario');
  await waitFor(() => d.last('init'), 'init Dario');
  await req('POST', '/api/power?pin=' + PIN + '&on=0');
  await waitFor(() => d.closed && w.closed, 'tutti scollegati allo spegnimento');
  check(d.last().type === 'off' && w.last().type === 'off', 'allo spegnimento studenti e regia ricevono «off»');
  check((await req('GET', '/api/ping')).json.off === true, 'il gioco risulta spento');
  check((await req('POST', '/api/result?p=abcdef04', { game: 'num', step: 0, run: 0, r: {} })).status === 503, 'da spento i risultati sono rifiutati');

  console.log('\nTutto bene: ' + ok + ' controlli superati.');
  srv.kill();
  process.exit(0);
})().catch(e => { console.error('\n✗ ' + (e && e.message || e)); srv.kill(); process.exit(1); });
