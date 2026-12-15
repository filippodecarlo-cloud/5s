/* 5S Live — app degli studenti nella versione in aula.
   Caricato solo dal server (server.js lo aggiunge a index.html): su GitHub Pages il gioco resta quello singolo.
   Lo studente entra con nome e squadra; il docente sceglie il gioco, mostra ogni passo e dà il via;
   alla fine di ogni passo il risultato va al server e lo studente aspetta il passo successivo.
   © 2026 Filippo De Carlo. Tutti i diritti riservati. */
(function () {
'use strict';
if (!window.FIVES_TEAM) return;
const qs = new URLSearchParams(location.search);
if (qs.has('docente')) return;   // regia: ci pensa regia.js

const L = (it, en) => (lang === 'en' ? en : it);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* navigazione privata */ } }
};
function post(u, body) {
  return fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(r => r.json().catch(() => ({ ok: false }))).catch(() => ({ ok: false, error: 'net' }));
}

const TM = { pid: '', name: '', team: '', es: null, session: null, offset: 0, playing: null, sent: {}, key: '', cd: null, results: {}, tries: 0 };

/* ---------- aspetto ---------- */
const css = document.createElement('style');
css.textContent = `
.fs-me{font-family:sans-serif;font-size:13px;color:#5d6a7a;display:flex;gap:8px;align-items:center;margin-left:auto;margin-right:8px}
.fs-me button{border:none;background:none;color:var(--blue);cursor:pointer;text-decoration:underline;font:inherit;padding:0}
.fs-wait{display:flex;align-items:center;gap:10px;margin-top:16px;padding:12px 14px;background:#f6f3e7;border-radius:8px;font-family:sans-serif;font-size:15px}
.fs-dot{width:12px;height:12px;border-radius:50%;background:var(--blue);animation:fsP 1.2s infinite;flex:none}
@keyframes fsP{0%,100%{opacity:.25;transform:scale(.8)}50%{opacity:1;transform:scale(1.15)}}
.fs-join label{display:block;margin:12px 0;font-family:sans-serif;font-size:14px;color:#5d6a7a}
.fs-join input{display:block;width:100%;max-width:360px;margin-top:4px;padding:10px 12px;font-size:17px;border:1px solid #c5cedb;border-radius:6px;font-family:inherit}
.fs-err{color:var(--bad);font-family:sans-serif}
.fs-cd{font-size:120px;font-weight:bold;color:var(--blue);text-align:center;line-height:1.1;font-family:sans-serif;margin:10px 0}
.fs-offbar{position:fixed;top:0;left:0;right:0;background:var(--bad);color:#fff;text-align:center;font-family:sans-serif;font-size:14px;padding:6px;z-index:99}
.fs-tag{display:inline-block;background:#eef3fb;color:var(--blue);border-radius:12px;padding:2px 10px;font-family:sans-serif;font-size:13px;margin:0 6px 6px 0}
.fs-games{display:flex;gap:10px;flex-wrap:wrap;margin-top:10px}
.fs-games div{flex:1;min-width:180px;border:1px solid #d8dee8;border-radius:8px;padding:10px;font-size:14px}
.fs-games b{display:block;color:var(--blue);margin-bottom:4px}
`;
document.head.appendChild(css);
const bmenu = document.getElementById('bmenu');
if (bmenu) bmenu.style.display = 'none';           // in aula non si torna al menu dei giochi
const me = document.createElement('span');
me.className = 'fs-me'; me.id = 'fsMe';
const hb = document.querySelector('header .hbtns');
if (hb) hb.parentNode.insertBefore(me, hb);
const offbar = document.createElement('div');
offbar.className = 'fs-offbar'; offbar.hidden = true;
document.body.appendChild(offbar);
function setOffbar(on) { offbar.hidden = !on; offbar.textContent = L('Connessione persa · riconnessione…', 'Connection lost · reconnecting…'); }
function renderMe() {
  me.innerHTML = TM.es ? `👤 ${esc(TM.name)}${TM.team ? ' · ' + esc(TM.team) : ''} <button id="fsOut">${L('cambia', 'change')}</button>` : '';
  const b = document.getElementById('fsOut');
  if (b) b.onclick = () => { closeES(); TM.key = ''; go(scrJoin); };
}
const _setLang = window.setLang;
window.setLang = function (l) {
  if (TM.playing && TM.playing.started) return;   // cambiare lingua ridisegna la schermata: a metà passo farebbe ripartire il tempo
  _setLang(l); renderMe(); if (!offbar.hidden) setOffbar(true);
};

/* ---------- dati dei giochi ---------- */
const GAME = { num: 'numbersGame', tools: 'toolsGame', bench: 'benchGame' };
const GDESC = { num: 'numbersDesc', tools: 'toolsDesc', bench: 'benchDesc' };
function stepInfo(game, k) {
  if (game === 'num') return t('nr')[k];
  if (game === 'tools') return t('ts')[k];
  if (k === 0) return {
    t: t('wbBaseTitle'),
    d: L('Il banco di partenza è nel caos: attrezzi sparsi, doppioni, rifiuti e sporco. Trova i 3 strumenti indicati, uno dopo l\'altro, il più in fretta possibile: è il tempo da battere.',
      'The starting bench is chaos: scattered tools, duplicates, waste and dirt. Find the 3 requested tools, one after the other, as fast as you can: this is the time to beat.'),
    l: L('Questo è il punto di partenza. Dopo ogni S rifarai la stessa prova di prelievo: confronta i tempi.',
      'This is the baseline. After each S you will repeat the same retrieval test: compare the times.')
  };
  return t('wbPhase')[k - 1];
}
function modeLine(s) {
  if (s.game === 'bench') return '';
  const d = s.mode === 'timed' ? (s.game === 'num' ? t('modeTimedDescN') : t('modeTimedDescT')) : t('modeFreeDesc');
  return `<span class="fs-tag">${s.mode === 'timed' ? '⏱️ ' + t('modeTimed') : '🧘 ' + t('modeFree')}</span> <span class="muted">${d}</span>`;
}
const waitNote = txt => `<p class="fs-wait"><span class="fs-dot"></span><span>${txt}</span></p>`;

/* ---------- schermate ---------- */
function scrJoin(msg) {
  app.innerHTML = `<div class="card fs-join"><h2>${L('5S in aula', '5S in class')}</h2>
  <p class="muted">${L('Scrivi il tuo nome e la tua squadra. Poi il docente sceglie il gioco e dà il via a ogni passo: tu giochi dal tuo dispositivo.',
    'Type your name and your team. The teacher then picks the game and starts each step: you play on your own device.')}</p>
  ${msg ? `<p class="fs-err">${esc(msg)}</p>` : ''}
  <label>${L('Il tuo nome', 'Your name')}<input id="fsName" maxlength="24" autocomplete="off" value="${esc(TM.name)}"></label>
  <label>${L('Squadra (facoltativa: scrivetela tutti uguale)', 'Team (optional: type it the same way)')}<input id="fsTeam" maxlength="24" autocomplete="off" value="${esc(TM.team)}"></label>
  <button class="btn" id="fsGo">${L('Entra', 'Join')}</button></div>`;
  const go_ = () => {
    const n = document.getElementById('fsName').value.trim(), tm = document.getElementById('fsTeam').value.trim();
    if (!n) { document.getElementById('fsName').focus(); return; }
    TM.name = n.slice(0, 24); TM.team = tm.slice(0, 24);
    store.set('fs_name', TM.name); store.set('fs_team', TM.team);
    TM.key = ''; TM.tries = 0; connect();
  };
  document.getElementById('fsGo').onclick = go_;
  app.querySelectorAll('input').forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') go_(); }));
}
function scrOff(net) {
  app.innerHTML = `<div class="card"><h2>🔒 ${L('Il gioco è chiuso', 'The game is closed')}</h2>
  <p>${net ? L('Il server non risponde: forse si sta svegliando (può volerci un minuto).', 'The server does not answer: it may be waking up (it can take a minute).')
    : L('Il docente non ha ancora aperto il gioco, oppure l\'ha chiuso.', 'The teacher has not opened the game yet, or has closed it.')}
  ${L('Quando il docente ti dice che è aperto, premi «Riprova».', 'When the teacher says it is open, press «Retry».')}</p>
  <button class="btn" id="fsRetry">${L('Riprova', 'Retry')}</button></div>`;
  document.getElementById('fsRetry').onclick = () => { TM.tries = 0; boot(); };
}
function scrLobby() {
  app.innerHTML = `<div class="card"><h2>${L('Ciao', 'Hi')} ${esc(TM.name)}!</h2>
  <p>${L('Sei dentro', 'You are in')}${TM.team ? ' — ' + L('squadra', 'team') + ' <b>' + esc(TM.team) + '</b>' : ''}.</p>
  ${waitNote(L('Attendi che il docente scelga il gioco.', 'Wait for the teacher to pick the game.'))}
  <div class="fs-games">${['num', 'tools', 'bench'].map(g => `<div><b>${t(GAME[g])}</b>${t(GDESC[g])}</div>`).join('')}</div></div>`;
}
function scrIdle() {
  const s = TM.session;
  app.innerHTML = `<div class="card"><h2>${t(GAME[s.game])}</h2><p>${t(GDESC[s.game])}</p><p>${modeLine(s)}</p>
  ${waitNote(L('Il docente sta per mostrare il primo passo.', 'The teacher is about to show the first step.'))}</div>`;
}
function scrIntro() {
  const s = TM.session, info = stepInfo(s.game, s.step);
  const decay = s.game === 'num' && s.step === 5;
  if (decay) prepDecay(s.months);
  app.innerHTML = `<div class="card"><h2>${info.t}</h2><p>${decay ? L('È passato un po\' di tempo senza audit 5S: un po\' alla volta alcuni numeri sono tornati fuori posto, storti, scoloriti. Trova 1→49.',
    'Some time has passed without a 5S audit: little by little some numbers drifted out of place, rotated, faded. Find 1→49.') : info.d}</p>
  ${s.game !== 'bench' ? `<p>${modeLine(s)}</p>` : ''}
  ${decay ? `<p><b>${L('Mesi senza audit scelti dal docente', 'Months without audit chosen by the teacher')}: ${s.months}</b> · ${NG.driftN} ${L('numeri su 49 fuori posto', 'of 49 numbers out of place')}</p><div id="dprev" class="field" style="height:240px"></div>` : ''}
  ${waitNote(L('Leggi bene: il docente sta per dare il via.', 'Read carefully: the teacher is about to give the start.'))}</div>`;
  if (decay) renderDecayField(document.getElementById('dprev'), NG.driftN, false);
}
function scrCountdown() {
  const s = TM.session, info = stepInfo(s.game, s.step);
  app.innerHTML = `<div class="card" style="text-align:center"><h2>${info.t}</h2><p class="muted">${L('Preparati…', 'Get ready…')}</p>
  <div class="fs-cd" id="fsCd">3</div></div>`;
  cdTick();
}
function resultHead(game, r) {
  const big = (v, u) => `<div class="bigscore">${v} <span style="font-size:18px;color:#5d6a7a">${u}</span></div>`;
  if (game === 'bench') return r.bench != null ? `<p class="muted">${t('wbRetrieval')}</p>${big(r.bench.toFixed(1), t('secs'))}<p class="muted">${t('errors')}: ${r.mistakes || 0}</p>`
    : `<p>${L('Passo non completato.', 'Step not completed.')}</p>`;
  if (game === 'num') {
    if (r.mode === 'timed') return `${r.complete ? '🎉 ' + t('done') : '⏱ ' + t('timeup')}${big(r.score, '/ 49')}<p class="muted">${t('reached')} ${r.reached}.</p>`;
    return r.complete ? `🎉 ${t('done')}${big(r.time.toFixed(1), t('secs'))}<p class="muted">${t('timeResult')}.</p>`
      : `<p>${L('Non hai finito in tempo: arrivato al numero', 'You did not finish in time: reached number')} ${r.reached}.</p>`;
  }
  const errs = `<p class="muted">${t('errors')}: ${r.errors || 0}</p>`;
  return (r.complete ? `🎉 ${t('done')}${big(r.time.toFixed(1), t('secs'))}` : `⏱ ${r.mode === 'timed' ? t('timeup') : L('Passo chiuso dal docente', 'Step closed by the teacher')}${big(r.found + ' / ' + r.total, '')}`) + errs;
}
function scrMyResult() {
  const s = TM.session, info = stepInfo(s.game, s.step);
  const r = (TM.results[s.game] || {})[s.step];
  app.innerHTML = `<div class="card"><h2>${info.t}</h2>${r ? resultHead(s.game, r) : ''}
  ${r && r.err ? `<p class="fs-err">${L('Il risultato non è stato registrato (il docente ha già cambiato passo).', 'The result was not recorded (the teacher has already moved on).')}</p>` : ''}
  <div class="lesson">${info.l}</div>
  ${waitNote(r && (r.complete || r.bench != null || r.mode === 'timed') ? L('Risultato inviato ✓ · attendi il docente per il passo successivo.', 'Result sent ✓ · wait for the teacher for the next step.')
    : L('Attendi il docente per il passo successivo.', 'Wait for the teacher for the next step.'))}</div>`;
}
function scrClosedStep() {
  const s = TM.session, info = stepInfo(s.game, s.step);
  app.innerHTML = `<div class="card"><h2>${info.t}</h2><p>${L('Il docente ha chiuso questo passo prima che tu potessi giocarlo: nessun risultato registrato.',
    'The teacher closed this step before you could play it: no result recorded.')}</p>
  <div class="lesson">${info.l}</div>${waitNote(L('Attendi il passo successivo.', 'Wait for the next step.'))}</div>`;
}
function rebuild(game) {
  const res = TM.results[game] || {}, arr = [];
  for (const k of Object.keys(res)) {
    const r = res[k];
    if (!r) continue;
    if (game === 'bench') { if (r.bench != null) arr[+k] = { bench: r.bench, mistakes: r.mistakes || 0 }; }
    else if (r.mode === 'timed' || r.complete) {
      arr[+k] = game === 'num' ? { score: r.score, reached: r.reached, time: r.time, complete: r.complete }
        : { found: r.found, total: r.total, time: r.time, complete: r.complete, errors: r.errors || 0 };
    }
  }
  return arr;
}
function scrFinal() {
  const s = TM.session;
  if (s.game === 'num') { NG.mode = s.mode; NG.results = rebuild('num'); showNumFinal(); }
  else if (s.game === 'tools') { TG.mode = s.mode; TG.results = rebuild('tools'); showToolFinal(); }
  else { WB.results = rebuild('bench'); showWbFinal(); }
  app.querySelectorAll('.card .btn').forEach(b => { const p = b.parentElement; (p && p.tagName === 'P' ? p : b).remove(); });
  const cards = app.querySelectorAll('.card');
  if (cards.length) cards[cards.length - 1].insertAdjacentHTML('beforeend',
    waitNote(L('Questi sono i tuoi tempi: ora il docente mostra quelli della classe.', 'These are your results: now the teacher shows the class results.')));
}

/* ---------- partita ---------- */
function prepDecay(m) { NG.months = m; NG.driftN = Math.round(m / 6 * 42); if (!NG.decayPlan) buildDecayPlan(); }
function wbPrepare(k) {
  const isGrid = WB.layout.length === 8 && WB.layout.every((o, i) => { const g = wbGrid(i); return o.k === WTOOLS[i].k && o.x === g.x && o.y === g.y; });
  // passi 0-2: banco ancora in disordine; dal passo 3 (dopo Seiton) attrezzi sulla shadow board
  if (k <= 2) { if (k === 0 || !WB.layout.length || isGrid) wbInitLayout(); }
  else WB.layout = WTOOLS.map((o, i) => { const g = wbGrid(i); return { k: o.k, e: o.e, x: g.x, y: g.y, rot: 0 }; });
  WB.colored = k >= 5;   // il codice colore arriva con Seiketsu (passo 4)
}
// Avanzamento dal vivo per la regia (numero raggiunto / strumenti trovati), al massimo ~3 volte al secondo.
const PROG = { last: '', busy: false };
setInterval(() => {
  const p = TM.playing;
  if (!p || !p.started || p.game === 'bench' || PROG.busy) return;
  const a = p.game === 'num' ? NG.next - 1 : TG.found, b = p.game === 'num' ? NG.next - NG.seekLo : TG.total;
  const k = p.run + ':' + p.step + ':' + a + ':' + b;
  if (k === PROG.last) return;
  PROG.last = k; PROG.busy = true;
  post('api/progress?p=' + TM.pid, { game: p.game, step: p.step, run: p.run, a, b }).then(() => { PROG.busy = false; });
}, 300);
function clearCountdown() { if (TM.cd) { clearInterval(TM.cd); TM.cd = null; } }
function startCountdown() {
  const s = TM.session;
  TM.playing = { game: s.game, step: s.step, run: s.run, mode: s.mode, started: false };
  clearCountdown();
  go(scrCountdown);
  TM.cd = setInterval(cdTick, 100);
}
function cdTick() {
  if (!TM.playing || TM.playing.started) { clearCountdown(); return; }
  const left = TM.session.startAt - (Date.now() + TM.offset);
  if (left <= 0) { clearCountdown(); startStep(); return; }
  const el = document.getElementById('fsCd');
  if (el) el.textContent = Math.ceil(left / 1000);
}
function startStep() {
  const p = TM.playing;
  if (!p) return;
  p.started = true;
  if (p.game === 'num') {
    NG.mode = p.mode; NG.round = p.step;
    if (p.step === 5) prepDecay(TM.session.months);
    go(playNumRound);
  } else if (p.game === 'tools') {
    TG.mode = p.mode; TG.stage = p.step;
    go(playToolStage);
  } else {
    wbPrepare(p.step);
    if (p.step === 0) go(wbBaseline);
    else { WB.i = p.step - 1; go(playWb); }
  }
}
function finish(p, r) {
  TM.playing = null;
  clearCountdown();
  const sk = p.game + ':' + p.step + ':' + p.run;
  TM.sent[sk] = true;
  const rec = Object.assign({}, r, { mode: p.mode, run: p.run });
  (TM.results[p.game] = TM.results[p.game] || {})[p.step] = rec;
  TM.key = 'result:' + sk;
  go(scrMyResult);
  post('api/result?p=' + TM.pid, { game: p.game, step: p.step, run: p.run, r }).then(j => {
    if (j && j.ok) return;
    rec.err = true;
    if (TM.key === 'result:' + sk) go(scrMyResult);
  });
}
// Il docente ha chiuso il passo (o cambiato passo/gioco) mentre lo studente giocava.
function forceEnd() {
  const p = TM.playing;
  if (!p) return;
  if (!p.started) { TM.playing = null; clearCountdown(); return; }   // ancora nel conto alla rovescia: nessun risultato
  stopTimers();
  const el = (Date.now() - (p.game === 'num' ? NG.t0 : p.game === 'tools' ? TG.t0 : WB.t0)) / 1000;
  let r;
  if (p.game === 'num') r = { score: NG.next - NG.seekLo, reached: NG.next - 1, time: el, complete: false };
  else if (p.game === 'tools') r = { found: TG.found, total: TG.total, time: el, complete: false, errors: TG.errors };
  else r = { bench: null, mistakes: WB.mistakes, complete: false };
  finish(p, r);
}
// Chiamato da index.html alla fine di un passo: in aula il risultato va al server invece che alla schermata successiva.
window.TEAM = {
  done(game, step, r) {
    const p = TM.playing;
    if (p && p.started && p.game === game && p.step === step) finish(p, r);
    return true;   // in aula la navigazione del gioco singolo non si usa mai
  }
};
// Un passo dell'officina finisce con un timer (setTimeout(wbAfterPhase)): se nel frattempo il docente
// ha chiuso il passo, la prova di prelievo non deve ripartire.
const _wbAfterPhase = window.wbAfterPhase;
window.wbAfterPhase = function () { if (TM.playing && TM.playing.started && TM.playing.game === 'bench') _wbAfterPhase(); };

/* ---------- sincronizzazione con il server ---------- */
function keyOf() {
  const s = TM.session;
  if (!s || !s.game) return 'lobby';
  const sk = s.game + ':' + s.step + ':' + s.run;
  if (s.status === 'idle') return 'idle:' + s.game + ':' + s.mode;
  if (s.status === 'intro') return 'intro:' + s.game + ':' + s.step + ':' + s.months + ':' + s.mode;
  if (s.status === 'live') return (TM.sent[sk] ? 'result:' : 'play:') + sk;
  if (s.status === 'closed') return (TM.sent[sk] ? 'result:' : 'closed:') + sk;
  if (s.status === 'final') return 'final:' + s.game + ':' + s.mode;
  return 'lobby';
}
function update() {
  let k = keyOf();
  if (TM.playing) {
    const p = TM.playing;
    if (k === 'play:' + p.game + ':' + p.step + ':' + p.run) return;   // si continua a giocare
    forceEnd();
    k = keyOf();
  }
  if (k === TM.key) return;
  TM.key = k;
  if (k === 'lobby') go(scrLobby);
  else if (k.startsWith('idle:')) go(scrIdle);
  else if (k.startsWith('intro:')) go(scrIntro);
  else if (k.startsWith('play:')) startCountdown();
  else if (k.startsWith('result:')) go(scrMyResult);
  else if (k.startsWith('closed:')) go(scrClosedStep);
  else if (k.startsWith('final:')) go(scrFinal);
}
function restore(m) {
  if (TM.playing) return;          // riconnessione a metà partita: non toccare nulla
  TM.results = (m && m.results) || {};
  TM.sent = {};
  for (const g of Object.keys(TM.results)) for (const k of Object.keys(TM.results[g])) {
    const r = TM.results[g][k];
    if (r) TM.sent[g + ':' + k + ':' + r.run] = true;
  }
}
function closeES() { if (TM.es) { TM.es.close(); TM.es = null; } setOffbar(false); renderMe(); }
function onMsg(m) {
  if (m.type === 'init') {
    TM.offset = m.now - Date.now(); TM.session = m.session; TM.tries = 0;
    restore(m.me); setOffbar(false); update();
  } else if (m.type === 'session') {
    TM.offset = m.now - Date.now(); TM.session = m.session; update();
  } else if (m.type === 'off') {
    if (TM.playing) forceEnd();
    closeES(); TM.key = ''; go(scrOff);
  } else if (m.type === 'reset' || m.type === 'removed') {
    TM.playing = null; clearCountdown(); stopTimers();
    closeES(); TM.key = ''; TM.results = {}; TM.sent = {};
    go(scrJoin, m.type === 'reset' ? L('Il docente ha iniziato una nuova sessione: rientra.', 'The teacher started a new session: join again.')
      : L('Il docente ti ha tolto dall\'elenco: rientra se serve.', 'The teacher removed you from the list: join again if needed.'));
  }
}
function connect() {
  closeES();
  const u = 'api/events?p=' + TM.pid + '&name=' + encodeURIComponent(TM.name) + '&team=' + encodeURIComponent(TM.team);
  const es = new EventSource(u);
  TM.es = es;
  renderMe();
  es.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } onMsg(m); };
  es.onopen = () => setOffbar(false);
  es.onerror = () => {
    if (TM.es !== es) return;
    if (es.readyState === 2) { closeES(); checkOff(); }   // errore HTTP: il browser non riprova da solo
    else setOffbar(true);
  };
}
function checkOff() {
  fetch('api/ping', { cache: 'no-store' }).then(r => r.json()).then(j => {
    if (j.off) go(scrOff);
    else if (++TM.tries <= 5) setTimeout(connect, 2500);
    else go(scrOff, true);
  }).catch(() => go(scrOff, true));
}
function boot() {
  fetch('api/ping', { cache: 'no-store' }).then(r => r.json()).then(j => {
    if (j.off) return go(scrOff);
    if (TM.name) connect(); else go(scrJoin);
  }).catch(() => go(scrOff, true));
}

TM.pid = store.get('fs_pid');
if (!/^[a-z0-9]{6,24}$/.test(TM.pid)) { TM.pid = (Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^a-z0-9]/g, '').slice(0, 16); store.set('fs_pid', TM.pid); }
TM.name = store.get('fs_name'); TM.team = store.get('fs_team');
if (qs.get('team')) TM.team = qs.get('team').slice(0, 24);
if (qs.get('lang') === 'en') setLang('en');
boot();
})();
