// 5S Live — server della versione in aula del serious game 5S (nessuna dipendenza npm).
// Serve index.html (lo stesso del gioco singolo su GitHub Pages) aggiungendo team.js e regia.js,
// tiene allineati studenti e regia con Server-Sent Events e raccoglie i risultati.
// Il docente sceglie il gioco, mostra ogni passo, dà il via e lo chiude: gli studenti non avanzano da soli.
// © 2026 Filippo De Carlo. Tutti i diritti riservati.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ARGS = process.argv.slice(2);
const PORT = process.env.PORT || ARGS.find(a => /^\d+$/.test(a)) || 3000;
const PIN = process.env.DOCENTE_PIN || 'lean';
const ROOT = __dirname;
const SAVE = process.env.FS_SAVE || path.join(os.tmpdir(), '5s-live-state.json');
const COUNTDOWN = process.env.FS_COUNTDOWN != null ? +process.env.FS_COUNTDOWN : 3500; // ms tra «Via!» e partenza
const STEPS = { num: 6, tools: 6, bench: 6 };   // passi di ogni gioco (bench: partenza + 5 fasi)
const STATUSES = ['idle', 'intro', 'live', 'closed', 'final'];
const PID_RE = /^[a-z0-9]{6,24}$/;
const MAX_PLAYERS = 400;
const STATIC = { '/': 'index.html', '/index.html': 'index.html', '/team.js': 'team.js', '/regia.js': 'regia.js' };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const INJECT = '<script>window.FIVES_TEAM=1</script><script src="team.js" defer></script><script src="regia.js" defer></script>';

// Il gioco PARTE SPENTO a ogni avvio (anche quando Render lo risveglia): lo accende solo il docente
// dalla regia e si spegne da solo dopo OPEN_HOURS ore. Da spento le connessioni vengono chiuse e i
// browser non richiamano il server, così il servizio gratuito di Render si addormenta.
// FS_OPEN=1 (oppure «--open» sulla riga di comando) lo fa partire acceso: solo per le prove in locale.
const OPEN_HOURS = Math.max(0.0001, +process.env.FS_OPEN_HOURS || 4);
let openUntil = (process.env.FS_OPEN === '1' || ARGS.includes('--open')) ? Date.now() + OPEN_HOURS * 3600e3 : 0;
const isOff = () => !openUntil || Date.now() > openUntil;

const freshSession = () => ({ game: null, mode: 'free', step: -1, status: 'idle', startAt: 0, run: 0, months: 3, rev: 0 });
let session = freshSession();
const players = new Map();   // pid → { pid, name, team, results: {gioco: {passo: risultato}}, conns: Set, seen }
const watchers = new Set();  // connessioni della regia
let dirty = false, watchT = null;

try {
  const saved = JSON.parse(fs.readFileSync(SAVE, 'utf8'));
  if (saved.session && STATUSES.includes(saved.session.status)) session = Object.assign(freshSession(), saved.session);
  for (const p of saved.players || []) {
    if (PID_RE.test(p.pid)) players.set(p.pid, { pid: p.pid, name: p.name, team: p.team, results: p.results || {}, conns: new Set(), seen: p.seen || Date.now() });
  }
} catch (e) { /* primo avvio */ }

const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>"`]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
function sendTo(res, obj) { try { res.write('data: ' + JSON.stringify(obj) + '\n\n'); } catch (e) { /* connessione già chiusa */ } }
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(obj));
}
const SSE_HEAD = { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive',
  'X-Accel-Buffering': 'no', 'Access-Control-Allow-Origin': '*' };

function publicPlayer(p) { return { pid: p.pid, name: p.name, team: p.team, online: p.conns.size > 0, results: p.results, live: p.live || null }; }
function snapshot() {
  return { type: 'snap', session, now: Date.now(), openUntil: isOff() ? null : openUntil, players: [...players.values()].map(publicPlayer) };
}
function notifyWatchers() {
  if (watchT || !watchers.size) return;
  watchT = setTimeout(() => { watchT = null; const s = snapshot(); for (const res of watchers) sendTo(res, s); }, 250);
}
function pushSession() {
  session.rev++;
  dirty = true;
  const m = { type: 'session', session, now: Date.now() };
  for (const p of players.values()) for (const r of p.conns) sendTo(r, m);
  notifyWatchers();
}
function closeAll(msg) {
  for (const p of players.values()) { for (const r of p.conns) { sendTo(r, msg); r.end(); } p.conns.clear(); }
}
function shutdown() {
  openUntil = 0;
  closeAll({ type: 'off' });
  for (const w of watchers) { sendTo(w, { type: 'off' }); w.end(); }
  watchers.clear();
}

// Risultato di un passo: solo campi numerici noti, per gioco.
function cleanResult(game, r) {
  if (!r || typeof r !== 'object') return null;
  const n = (v, max) => { if (v === null || v === undefined || v === '') return null; v = +v; return Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v * 100) / 100 : null; };
  const o = { complete: !!r.complete };
  if (game === 'bench') { o.bench = n(r.bench, 3600); o.mistakes = n(r.mistakes, 9999) || 0; }
  else if (game === 'num') { o.time = n(r.time, 3600); o.score = n(r.score, 99); o.reached = n(r.reached, 99); }
  else { o.time = n(r.time, 3600); o.found = n(r.found, 999); o.total = n(r.total, 999); o.errors = n(r.errors, 9999) || 0; }
  return o;
}

setInterval(() => {
  const now = Date.now();
  if (openUntil && now > openUntil) shutdown();            // spegnimento automatico
  for (const [id, p] of players) {
    if (!p.conns.size && now - p.seen > 24 * 3600e3) { players.delete(id); dirty = true; }
    for (const r of p.conns) r.write(': ping\n\n');
  }
  for (const res of watchers) res.write(': ping\n\n');
  if (dirty) {
    dirty = false;
    const out = { session, players: [...players.values()].map(p => ({ pid: p.pid, name: p.name, team: p.team, results: p.results, seen: p.seen })) };
    fs.writeFile(SAVE, JSON.stringify(out), () => {});
  }
}, 15000).unref();

function readBody(req, max, cb) {
  let body = '';
  req.on('data', d => { body += d; if (body.length > max) req.destroy(); });
  req.on('end', () => { let o = null; try { o = JSON.parse(body || '{}'); } catch (e) { /* corpo non valido */ } cb(o); });
}

const server = http.createServer((req, res) => {
  let u;
  try { u = new URL(req.url, 'http://x'); } catch (e) { res.writeHead(400); return res.end(); }
  const p = u.pathname, q = u.searchParams;
  const pinOk = () => q.get('pin') === PIN;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST', 'Access-Control-Allow-Headers': 'Content-Type' });
    return res.end();
  }

  if (p === '/api/ping') return json(res, 200, { ok: true, app: '5s-live', v: 1, off: isOff(), openUntil: isOff() ? null : openUntil });
  if (p === '/api/pin') return json(res, 200, { ok: pinOk() });

  // interruttore del docente: on=1 accende per OPEN_HOURS ore, extend=1 aggiunge un'ora, on=0 spegne
  if (p === '/api/power' && req.method === 'POST') {
    if (!pinOk()) return json(res, 403, { error: 'pin' });
    if (q.get('extend') === '1') {
      if (isOff()) return json(res, 409, { error: 'off' });
      openUntil += 3600e3;
    } else if (q.get('on') === '1') openUntil = Date.now() + OPEN_HOURS * 3600e3;
    else shutdown();
    notifyWatchers();
    return json(res, 200, { ok: true, off: isOff(), openUntil: isOff() ? null : openUntil });
  }

  if (isOff() && (p === '/api/events' || p === '/api/watch')) {
    if (p === '/api/watch' && !pinOk()) return json(res, 403, { error: 'pin' });
    res.writeHead(200, SSE_HEAD);
    sendTo(res, { type: 'off' });
    return res.end();
  }
  if (isOff() && (p === '/api/result' || p === '/api/progress')) return json(res, 503, { error: 'off' });

  // flusso di uno studente
  if (p === '/api/events') {
    const pid = (q.get('p') || '').toLowerCase();
    if (!PID_RE.test(pid)) return json(res, 400, { error: 'p' });
    let pl = players.get(pid);
    if (!pl) {
      if (players.size >= MAX_PLAYERS) return json(res, 503, { error: 'full' });
      pl = { pid, name: '', team: '', results: {}, conns: new Set(), seen: Date.now() };
      players.set(pid, pl);
    }
    pl.name = clean(q.get('name'), 24) || pl.name || 'Anonimo';
    pl.team = clean(q.get('team'), 24);
    pl.seen = Date.now();
    dirty = true;
    res.writeHead(200, SSE_HEAD);
    res.write('retry: 2000\n\n');
    pl.conns.add(res);
    sendTo(res, { type: 'init', session, now: Date.now(), me: { name: pl.name, team: pl.team, results: pl.results } });
    notifyWatchers();
    req.on('close', () => { pl.conns.delete(res); pl.seen = Date.now(); notifyWatchers(); });
    return;
  }

  // flusso unico della regia: tutti gli studenti e i risultati, a ogni cambiamento
  if (p === '/api/watch') {
    if (!pinOk()) return json(res, 403, { error: 'pin' });
    res.writeHead(200, SSE_HEAD);
    res.write('retry: 2000\n\n');
    watchers.add(res);
    sendTo(res, snapshot());
    req.on('close', () => watchers.delete(res));
    return;
  }

  // avanzamento durante il gioco (numero raggiunto, strumenti trovati): solo per la classifica dal vivo della regia
  if (p === '/api/progress' && req.method === 'POST') {
    const pl = players.get((q.get('p') || '').toLowerCase());
    if (!pl) return json(res, 404, { error: 'p' });
    return readBody(req, 500, b => {
      const s = session, n = v => { v = +v; return Number.isFinite(v) && v >= 0 && v <= 999 ? Math.round(v) : 0; };
      if (!b || s.status !== 'live' || s.game !== b.game || s.step !== b.step || s.run !== b.run) return json(res, 409, { error: 'stale' });
      pl.live = { game: s.game, step: s.step, run: s.run, a: n(b.a), b: n(b.b), at: Date.now() };
      notifyWatchers();
      json(res, 200, { ok: true });
    });
  }

  // risultato di un passo, inviato dallo studente
  if (p === '/api/result' && req.method === 'POST') {
    const pl = players.get((q.get('p') || '').toLowerCase());
    if (!pl) return json(res, 404, { error: 'p' });
    return readBody(req, 4000, b => {
      if (!b) return json(res, 400, { error: 'json' });
      const r = cleanResult(b.game, b.r);
      if (!r || !STEPS[b.game]) return json(res, 400, { error: 'r' });
      const s = session;
      if (s.game !== b.game || s.step !== b.step || s.run !== b.run || (s.status !== 'live' && s.status !== 'closed')) return json(res, 409, { error: 'stale' });
      pl.results[b.game] = pl.results[b.game] || {};
      pl.results[b.game][b.step] = Object.assign(r, { mode: s.mode, run: s.run, at: Date.now() });
      pl.seen = Date.now();
      dirty = true;
      notifyWatchers();
      json(res, 200, { ok: true });
    });
  }

  // comandi della regia
  if (p === '/api/ctl' && req.method === 'POST') {
    if (!pinOk()) return json(res, 403, { error: 'pin' });
    const a = q.get('a'), s = session;
    if (a === 'game') {
      const g = q.get('game');
      if (!STEPS[g]) return json(res, 400, { error: 'game' });
      s.game = g; s.mode = g === 'bench' ? 'free' : (q.get('mode') === 'timed' ? 'timed' : 'free');
      s.step = -1; s.status = 'idle';
    } else if (a === 'intro') {
      const k = parseInt(q.get('step'), 10);
      if (!s.game || !(k >= 0 && k < STEPS[s.game])) return json(res, 400, { error: 'step' });
      s.step = k; s.status = 'intro';
    } else if (a === 'go') {
      if (!s.game || s.step < 0) return json(res, 409, { error: 'step' });
      s.run++; s.startAt = Date.now() + COUNTDOWN; s.status = 'live';
      for (const pl of players.values()) if (pl.results[s.game]) delete pl.results[s.game][s.step];  // si rigioca il passo
    } else if (a === 'close') {
      if (s.status !== 'live') return json(res, 409, { error: 'status' });
      s.status = 'closed';
    } else if (a === 'final') {
      if (!s.game) return json(res, 409, { error: 'game' });
      s.status = 'final';
    } else if (a === 'lobby') {
      s.game = null; s.step = -1; s.status = 'idle';
    } else if (a === 'months') {
      const v = parseInt(q.get('v'), 10);
      if (!(v >= 0 && v <= 6)) return json(res, 400, { error: 'v' });
      s.months = v;
    } else if (a === 'remove') {
      const pl = players.get((q.get('pid') || '').toLowerCase());
      if (!pl) return json(res, 404, { error: 'pid' });
      for (const r of pl.conns) { sendTo(r, { type: 'removed' }); r.end(); }
      players.delete(pl.pid);
      dirty = true;
      notifyWatchers();
      return json(res, 200, { ok: true });
    } else return json(res, 400, { error: 'a' });
    pushSession();
    return json(res, 200, { ok: true, session });
  }

  // nuova lezione: via studenti e risultati
  if (p === '/api/reset' && req.method === 'POST') {
    if (!pinOk()) return json(res, 403, { error: 'pin' });
    closeAll({ type: 'reset' });
    players.clear();
    const rev = session.rev;
    session = freshSession();
    session.rev = rev + 1;
    dirty = true;
    notifyWatchers();
    return json(res, 200, { ok: true });
  }

  // file statici (solo quelli dell'elenco)
  const file = STATIC[p];
  if (!file) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Non trovato'); }
  fs.readFile(path.join(ROOT, file), (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Non trovato'); }
    if (file === 'index.html') data = data.toString('utf8').replace('<!--FIVES-TEAM-->', INJECT);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)], 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

server.listen(PORT, () => console.log('5S Live in ascolto su http://localhost:' + PORT + '  (regia: ?docente=' + PIN + ')' +
  (isOff() ? ' — gioco spento: lo accende il docente dalla regia' : ' — gioco acceso (prova in locale)')));
module.exports = server;
