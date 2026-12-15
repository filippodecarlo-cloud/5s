/* 5S Live — regia del docente e vista «lavagna» da proiettare.
   Si apre con ?docente=PIN (aggiungendo &lavagna parte direttamente in modalità lavagna).
   Il docente accende il gioco, sceglie gioco e modalità, mostra ogni passo, dà il via, lo chiude
   e vede arrivare i risultati: andamento della classe, squadre, studenti, file CSV.
   © 2026 Filippo De Carlo. Tutti i diritti riservati. */
(function () {
'use strict';
if (!window.FIVES_TEAM) return;
const qs = new URLSearchParams(location.search);
if (!qs.has('docente')) return;
const pin = qs.get('docente') || '';
const L = (it, en) => (lang === 'en' ? en : it);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STUDENT_URL = location.origin + location.pathname;
const NSTEP = 6;
const RG = { snap: null, offset: 0, es: null, board: qs.has('lavagna'), off: false, ctlRev: -1, tries: 0, ask: null };
const now = () => Date.now() + RG.offset;

/* ---------- aspetto ---------- */
const css = document.createElement('style');
css.textContent = `
.rg-top{display:flex;gap:10px 18px;flex-wrap:wrap;align-items:center;justify-content:space-between}
.rg-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.rg-pill{display:inline-flex;align-items:center;gap:6px;background:#eef3fb;color:var(--blue);border-radius:14px;padding:4px 12px;font-family:sans-serif;font-size:14px}
.rg-pill.ok{background:#e3f5ea;color:#17703f}
.rg-link code{font-size:15px;background:#f4f6f9;padding:3px 8px;border-radius:4px;user-select:all}
.btn.sm{padding:6px 14px;font-size:14px}
.btn.ghost{background:#fff;color:var(--blue);border:1px solid var(--blue)}
.btn.go{background:var(--ok)}
.btn.stop{background:var(--bad)}
.btn.big{padding:12px 30px;font-size:19px}
.rg-games{display:flex;gap:12px;flex-wrap:wrap}
.rg-game{flex:1;min-width:220px;border:2px solid #d8dee8;border-radius:10px;padding:12px}
.rg-game.cur{border-color:var(--blue);background:#f5f8fd}
.rg-game h3{margin:0 0 4px;color:var(--blue)}
.rg-game p{font-size:13px;color:#5d6a7a;margin:0 0 10px}
.rg-chips{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 14px}
.rg-chip{border:1px solid #c5cedb;background:#fff;border-radius:16px;padding:6px 12px;font-family:sans-serif;font-size:13px;cursor:pointer}
.rg-chip.done{background:#e3f5ea;border-color:#9fd5b5}
.rg-chip.cur{background:var(--blue);border-color:var(--blue);color:#fff}
.rg-st{font-family:sans-serif;font-size:12px;font-weight:bold;text-transform:uppercase;letter-spacing:.04em;border-radius:4px;padding:2px 8px;background:#eef3fb;color:var(--blue);margin-left:8px;vertical-align:middle}
.rg-st.live{background:var(--ok);color:#fff}
.rg-prog{height:14px;background:#e6eaf1;border-radius:7px;overflow:hidden;margin:6px 0}
.rg-prog div{height:100%;background:var(--ok);transition:width .3s}
.rg-small{font-family:sans-serif;font-size:13px;color:#5d6a7a}
table.rg-t{border-collapse:collapse;width:100%;font-family:sans-serif;font-size:13px}
table.rg-t th,table.rg-t td{border-bottom:1px solid #e4e8ef;padding:5px 7px;text-align:center;white-space:nowrap}
table.rg-t th{color:var(--blue);font-weight:bold}
table.rg-t .l{text-align:left}
table.rg-t .curc{background:#eef3fb}
table.rg-t .best{color:#17703f;font-weight:bold}
.rg-x{border:none;background:none;color:#a0aab8;cursor:pointer;font-size:15px;padding:0 4px}
.rg-x:hover{color:var(--bad)}
.rg-on{display:inline-block;width:9px;height:9px;border-radius:50%;background:#c5cedb}
.rg-on.y{background:var(--ok)}
.rg-scroll{overflow-x:auto}
.rg-modal{position:fixed;inset:0;background:rgba(20,30,45,.45);display:flex;align-items:center;justify-content:center;z-index:100;padding:16px}
.rg-modal .card{max-width:460px;margin:0}
.rg-toast{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);background:#1e2a38;color:#fff;padding:8px 16px;border-radius:6px;font-family:sans-serif;font-size:14px;z-index:101}
.bars .row.cur .lbl{font-weight:bold;color:var(--blue)}
.bars .fill.empty{background:transparent;color:#93a0af}
body.board header{display:none}
body.board main{max-width:none;padding:22px 34px 90px}
.bd-title{font-size:46px;color:var(--blue);margin:0 0 10px;line-height:1.15}
.bd-sub{font-size:25px;color:#3b4859;line-height:1.45;margin:0 0 12px}
.bd-big{font-size:96px;font-weight:bold;color:var(--blue);font-family:sans-serif;line-height:1.1}
.bd-url{font-size:44px;font-family:sans-serif;font-weight:bold;color:var(--ink);word-break:break-all}
.bd-names span{display:inline-block;background:#eef3fb;color:var(--blue);border-radius:14px;padding:4px 14px;margin:4px;font-family:sans-serif;font-size:19px}
body.board .bars .lbl{width:290px;font-size:19px}
body.board .bars .track{height:40px}
body.board .bars .fill{font-size:18px}
body.board .lesson{font-size:23px;line-height:1.45}
body.board table.deb{font-size:19px}
body.board table.rg-t{font-size:18px}
body.board .rg-prog{height:26px;border-radius:13px}
body.board .card h2{font-size:28px}
.rc{margin-top:14px;font-family:sans-serif}
.rc-h{font-size:13px;font-weight:bold;color:var(--blue);margin-bottom:6px}
.rc-r{display:flex;align-items:center;gap:8px;padding:3px 0;font-size:14px}
.rc-n{width:22px;text-align:right;color:#93a0af}
.rc-name{width:170px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rc-name small{color:#93a0af}
.rc-t{flex:1;height:14px;background:#e6eaf1;border-radius:7px;overflow:hidden}
.rc-t span{display:block;height:100%;background:var(--blue);transition:width .4s}
.rc-r.fin .rc-t span{background:var(--ok)}
.rc-r.stop .rc-t span{background:#93a0af}
.rc-v{min-width:74px;text-align:right;font-size:17px;color:var(--blue)}
.rc-r.fin .rc-v{color:#17703f}
.rc.big .rc-h{font-size:20px}
.rc.big .rc-r{font-size:22px;padding:5px 0}
.rc.big .rc-n{width:34px}
.rc.big .rc-name{width:300px}
.rc.big .rc-t{height:26px;border-radius:13px}
.rc.big .rc-v{min-width:130px;font-size:30px}
body.board .rg-small{font-size:16px}
.bd-ctl{position:fixed;right:16px;bottom:16px;display:flex;gap:8px;z-index:50;flex-wrap:wrap;justify-content:flex-end}
`;
document.head.appendChild(css);
['bmenu', 'bsnd'].forEach(id => { const b = document.getElementById(id); if (b) b.style.display = 'none'; });
const setTitle = () => { const h = document.getElementById('htitle'); if (h) h.textContent = L('5S in aula · Regia', '5S in class · Teacher'); };
const _setLang = window.setLang;
window.setLang = function (l) { _setLang(l); setTitle(); };
setTitle();

/* ---------- dati dei giochi ---------- */
const GAME = { num: 'numbersGame', tools: 'toolsGame', bench: 'benchGame' };
const GDESC = { num: 'numbersDesc', tools: 'toolsDesc', bench: 'benchDesc' };
const GICON = { num: '🔢', tools: '🧰', bench: '🛠️' };
function stepInfo(game, k) {
  if (game === 'num') return t('nr')[k];
  if (game === 'tools') return t('ts')[k];
  if (k === 0) return {
    t: t('wbBaseTitle'),
    d: L('Il banco di partenza è nel caos: attrezzi sparsi, doppioni, rifiuti e sporco. Ognuno trova i 3 strumenti indicati, uno dopo l\'altro, il più in fretta possibile: è il tempo da battere.',
      'The starting bench is chaos: scattered tools, duplicates, waste and dirt. Everyone finds the 3 requested tools, one after the other, as fast as they can: this is the time to beat.'),
    l: L('Questo è il punto di partenza. Dopo ogni S si rifà la stessa prova di prelievo: confrontate i tempi.',
      'This is the baseline. After each S the same retrieval test is repeated: compare the times.')
  };
  return t('wbPhase')[k - 1];
}
function shortLabel(game, k) {
  if (game === 'num') return 'R' + (k + 1) + ' · ' + (k === 0 ? L('Partenza', 'Start') : t('nDebrief')[k][1].split(' / ')[0]);
  if (game === 'tools') return (lang === 'en' ? 'S' : 'F') + (k + 1) + ' · ' + [L('Partenza', 'Start'), 'Seiri', L('Doppioni', 'Duplicates'), L('Colore', 'Colour'), 'Shadow board', 'Shitsuke'][k];
  return k === 0 ? t('wbBaseLbl') : t('wbDeb')[k - 1][0];
}
const chartNote = g => (g === 'num' ? t('chartNote') : g === 'tools' ? t('toolsChartNote') : t('wbChartNote'));
const debrief = g => (g === 'num' ? t('nDebrief') : g === 'tools' ? t('tDebrief') : t('wbDeb'));
const lowerBetter = (g, m) => g === 'bench' || m === 'free';
function metric(g, r) {
  if (!r) return null;
  if (g === 'bench') return r.bench != null ? r.bench : null;
  if (r.mode === 'timed') return g === 'num' ? r.score : r.found;
  return r.complete && r.time != null ? r.time : null;
}
function fmt(v, g, m) {
  if (v == null) return '—';
  if (lowerBetter(g, m)) return v.toFixed(1) + ' ' + t('secs');
  return (Math.round(v * 10) / 10) + ' ' + (g === 'num' ? L('numeri', 'numbers') : L('strumenti', 'tools'));
}
const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
// risultato di un giocatore per il gioco/modalità correnti
function resOf(p, g, m, k) {
  const r = p.results && p.results[g] && p.results[g][k];
  return r && (g === 'bench' || r.mode === m) ? r : null;
}
function classStats() {
  const s = RG.snap.session, g = s.game, out = [];
  for (let k = 0; k < NSTEP; k++) {
    const vals = RG.snap.players.map(p => metric(g, resOf(p, g, s.mode, k))).filter(v => v != null);
    out.push({ k, mean: mean(vals), n: vals.length });
  }
  return out;
}
function teamStats() {
  const s = RG.snap.session, g = s.game, lb = lowerBetter(g, s.mode), teams = new Map();
  for (const p of RG.snap.players) {
    const name = p.team || p.name;
    if (!teams.has(name)) teams.set(name, { name, members: [], steps: Array.from({ length: NSTEP }, () => []) });
    const tm = teams.get(name);
    tm.members.push(p.name);
    for (let k = 0; k < NSTEP; k++) { const v = metric(g, resOf(p, g, s.mode, k)); if (v != null) tm.steps[k].push(v); }
  }
  const list = [...teams.values()].map(tm => {
    const m = tm.steps.map(mean);
    const have = m.map((v, k) => (v != null ? k : -1)).filter(k => k >= 0);
    let impr = null;
    if (have.length >= 2 && m[have[0]] > 0) {
      const rest = have.slice(1).map(k => m[k]);
      const best = lb ? Math.min.apply(null, rest) : Math.max.apply(null, rest);
      impr = lb ? (m[have[0]] - best) / m[have[0]] : (best - m[have[0]]) / m[have[0]];
    }
    return { name: tm.name, members: tm.members, m, impr };
  });
  list.sort((a, b) => (b.impr == null ? -1e9 : b.impr) - (a.impr == null ? -1e9 : a.impr) || a.name.localeCompare(b.name));
  return list;
}
function progress() {
  const s = RG.snap.session, on = RG.snap.players.filter(p => p.online);
  const done = [], waiting = [];
  for (const p of RG.snap.players) {
    const r = p.results && p.results[s.game] && p.results[s.game][s.step];
    if (r && r.run === s.run) done.push(p); else if (p.online) waiting.push(p);
  }
  return { online: on.length, done, waiting };
}

/* ---------- comandi ---------- */
function toast(msg) {
  const d = document.createElement('div');
  d.className = 'rg-toast'; d.textContent = msg;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 2600);
}
function ctl(a, extra) {
  let u = 'api/ctl?pin=' + encodeURIComponent(pin) + '&a=' + a;
  for (const k in extra || {}) u += '&' + k + '=' + encodeURIComponent(extra[k]);
  return fetch(u, { method: 'POST' }).then(r => {
    if (r.status === 403) toast(L('PIN docente errato', 'Wrong teacher PIN'));
    return r.json().catch(() => ({}));
  }).catch(() => toast(L('Server non raggiungibile', 'Server unreachable')));
}
function power(mode) {
  const q = mode === 'on' ? '&on=1' : mode === 'extend' ? '&extend=1' : '&on=0';
  return fetch('api/power?pin=' + encodeURIComponent(pin) + q, { method: 'POST' }).then(r => r.json()).then(j => {
    if (j.error === 'pin') return toast(L('PIN docente errato', 'Wrong teacher PIN'));
    if (j.off) { RG.off = true; closeES(); go(rgOff); } else if (mode === 'on') { RG.off = false; connect(); }
  }).catch(() => toast(L('Server non raggiungibile', 'Server unreachable')));
}
function ask(text, yes, fn) {
  RG.ask = fn;
  const d = document.createElement('div');
  d.className = 'rg-modal'; d.id = 'rgAsk';
  d.innerHTML = `<div class="card"><p style="margin-top:0">${text}</p><div class="rg-row"><button class="btn stop" data-act="yes">${yes}</button><button class="btn ghost" data-act="no">${L('Annulla', 'Cancel')}</button></div></div>`;
  document.body.appendChild(d);
}
function closeAsk() { const d = document.getElementById('rgAsk'); if (d) d.remove(); RG.ask = null; }
function csv() {
  const it = lang !== 'en', num = v => (v == null ? '' : it ? String(v).replace('.', ',') : String(v));
  const rows = [[L('Studente', 'Student'), L('Squadra', 'Team'), L('Gioco', 'Game'), L('Modalità', 'Mode'), L('Passo', 'Step'), L('Titolo', 'Title'),
    L('Tempo (s)', 'Time (s)'), L('Punteggio', 'Score'), L('Errori', 'Errors'), L('Completato', 'Completed')]];
  for (const p of RG.snap.players) for (const g of ['num', 'tools', 'bench']) {
    const res = (p.results && p.results[g]) || {};
    for (const k of Object.keys(res).sort((a, b) => a - b)) {
      const r = res[k];
      const time = g === 'bench' ? r.bench : r.time;
      const score = g === 'num' ? r.score : g === 'tools' ? (r.found != null ? r.found + '/' + r.total : '') : '';
      const err = g === 'bench' ? r.mistakes : g === 'tools' ? r.errors : '';
      rows.push([p.name, p.team, t(GAME[g]), g === 'bench' ? t('modeFree') : r.mode === 'timed' ? t('modeTimed') : t('modeFree'),
        +k + 1, stepInfo(g, +k).t, num(time), score, num(err), r.complete || (g === 'bench' && r.bench != null) ? L('sì', 'yes') : L('no', 'no')]);
    }
  }
  const sep = it ? ';' : ',';
  const text = '﻿' + rows.map(r => r.map(c => { c = String(c == null ? '' : c); return /[";,\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(sep)).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = '5S-risultati-' + new Date().toISOString().slice(0, 10) + '.csv';
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function setBoard(on) {
  RG.board = on;
  const u = new URL(location.href);
  if (on) u.searchParams.set('lavagna', '1'); else u.searchParams.delete('lavagna');
  history.replaceState(null, '', u);
  go(on ? bdShell : rgShell);
}
function onClick(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const a = b.dataset.act, s = RG.snap && RG.snap.session;
  const live = s && s.status === 'live';
  if (a === 'yes') { const fn = RG.ask; closeAsk(); if (fn) fn(); return; }
  if (a === 'no') return closeAsk();
  if (a === 'on') return power('on');
  if (a === 'extend') return power('extend');
  if (a === 'off') return ask(L('Spegnere il gioco? Gli studenti vengono scollegati e, quando il server si addormenta, i risultati vanno persi: scaricate prima il CSV.',
    'Switch the game off? Students are disconnected and, once the server sleeps, results are lost: download the CSV first.'), L('Spegni', 'Switch off'), () => power('off'));
  if (a === 'reset') return ask(L('Nuova lezione: cancellare tutti gli studenti e i risultati? Gli studenti dovranno rientrare.',
    'New lesson: delete all students and results? Students will have to join again.'), L('Cancella tutto', 'Delete all'),
    () => fetch('api/reset?pin=' + encodeURIComponent(pin), { method: 'POST' }));
  if (a === 'copy') { (navigator.clipboard ? navigator.clipboard.writeText(STUDENT_URL) : Promise.reject()).then(() => toast(L('Link copiato', 'Link copied')), () => toast(STUDENT_URL)); return; }
  if (a === 'csv') return csv();
  if (a === 'board') return setBoard(true);
  if (a === 'regia') return setBoard(false);
  if (a === 'remove') return ask(L('Togliere dall\'elenco', 'Remove from the list') + ' <b>' + esc(b.dataset.name) + '</b>?', L('Togli', 'Remove'), () => ctl('remove', { pid: b.dataset.pid }));
  if (a === 'game') {
    const doIt = () => ctl('game', { game: b.dataset.g, mode: b.dataset.m || 'free' });
    return live ? ask(L('C\'è un passo in corso: cambiare gioco lo interrompe.', 'A step is running: changing game stops it.'), L('Cambia gioco', 'Change game'), doIt) : doIt();
  }
  if (a === 'intro') {
    const k = +b.dataset.k, doIt = () => ctl('intro', { step: k });
    return live && k !== s.step ? ask(L('Il passo in corso verrà chiuso.', 'The running step will be closed.'), L('Vai', 'Go'), doIt) : doIt();
  }
  if (a === 'go') return ctl('go');
  if (a === 'repeat') return ask(L('Ripetere il passo? I risultati di questo passo vengono cancellati e si rigioca.', 'Repeat the step? This step\'s results are deleted and it is played again.'), L('Ripeti', 'Repeat'), () => ctl('go'));
  if (a === 'close') return ctl('close');
  if (a === 'final') return ctl('final');
  if (a === 'lobby') return ctl('lobby');
}
function onChange(e) {
  const el = e.target;
  if (el.dataset && el.dataset.act === 'months') ctl('months', { v: el.value });
}
function onInput(e) {
  const el = e.target;
  if (el.dataset && el.dataset.act === 'months') { const o = document.getElementById('rgMv'); if (o) o.textContent = monthsText(+el.value); }
}
const monthsText = m => `${m} ${L('mesi senza audit', 'months without audit')} · ${Math.round(m / 6 * 42)} ${L('numeri su 49 fuori posto', 'of 49 numbers out of place')}`;
app.addEventListener('click', onClick);
document.body.addEventListener('click', e => { if (e.target.closest('#rgAsk')) onClick(e); });
app.addEventListener('change', onChange);
app.addEventListener('input', onInput);

/* ---------- pezzi comuni ---------- */
function setHTML(id, html) { const el = document.getElementById(id); if (el && el._h !== html) { el._h = html; el.innerHTML = html; } }
function chartHTML() {
  const s = RG.snap.session, g = s.game, st = classStats();
  const max = Math.max.apply(null, st.map(x => x.mean || 0)) || 1;
  return st.map(x => `<div class="row${x.k === s.step ? ' cur' : ''}"><div class="lbl">${esc(shortLabel(g, x.k))}</div><div class="track">${x.mean == null
    ? `<div class="fill empty">—</div>` : `<div class="fill" style="width:${Math.max(12, x.mean / max * 100)}%">${fmt(x.mean, g, s.mode)} · n=${x.n}</div>`}</div></div>`).join('');
}
function chartTitle() {
  const s = RG.snap.session;
  return `${L('Andamento della classe', 'Class trend')} — ${t(GAME[s.game])}${s.game !== 'bench' ? ' · ' + (s.mode === 'timed' ? t('modeTimed') : t('modeFree')) : ''}`;
}
function chartLegend() {
  const s = RG.snap.session;
  return lowerBetter(s.game, s.mode) ? L('Tempo medio di chi ha completato il passo (barre più corte = meglio).', 'Mean time of those who completed the step (shorter bars = better).')
    : L('Quanti ne trovano in media nel tempo limite (barre più lunghe = meglio).', 'How many found on average within the time limit (longer bars = better).');
}
function teamsHTML(compact) {
  const s = RG.snap.session, g = s.game, lb = lowerBetter(g, s.mode), list = teamStats();
  if (!list.length) return `<p class="rg-small">${L('Ancora nessuno studente.', 'No students yet.')}</p>`;
  const best = [];
  for (let k = 0; k < NSTEP; k++) {
    const vals = list.map(x => x.m[k]).filter(v => v != null);
    best[k] = vals.length > 1 ? (lb ? Math.min.apply(null, vals) : Math.max.apply(null, vals)) : null;
  }
  const head = `<tr><th class="l">${L('Squadra', 'Team')}</th>${compact ? '' : `<th>${L('Membri', 'Members')}</th>`}${Array.from({ length: NSTEP }, (_, k) =>
    `<th class="${k === s.step ? 'curc' : ''}">${esc(shortLabel(g, k))}</th>`).join('')}<th>${L('Miglioramento', 'Improvement')}</th></tr>`;
  const rows = list.map(x => `<tr><td class="l"><b>${esc(x.name)}</b></td>${compact ? '' : `<td>${x.members.length}</td>`}${x.m.map((v, k) =>
    `<td class="${k === s.step ? 'curc' : ''}${v != null && v === best[k] ? ' best' : ''}">${v == null ? '—' : fmt(v, g, s.mode)}</td>`).join('')}<td><b>${x.impr == null ? '—' : (x.impr >= 0 ? '+' : '') + Math.round(x.impr * 100) + '%'}</b></td></tr>`).join('');
  return `<div class="rg-scroll"><table class="rg-t">${head}${rows}</table></div>`;
}

/* ---------- regia ---------- */
function rgShell() {
  document.body.classList.remove('board');
  app.innerHTML = `<div class="card"><div class="rg-top">
    <div class="rg-row"><span class="rg-pill ok" id="rgOpen"></span><button class="btn sm ghost" data-act="extend">+1 h</button><button class="btn sm ghost" data-act="off">${L('Spegni', 'Switch off')}</button></div>
    <div class="rg-row rg-link"><span class="rg-small">${L('Link per gli studenti', 'Link for students')}:</span><code>${esc(STUDENT_URL)}</code><button class="btn sm ghost" data-act="copy">${L('Copia', 'Copy')}</button></div>
    <div class="rg-row"><span class="rg-pill" id="rgOnline"></span><button class="btn sm" data-act="board">🖥 ${L('Lavagna', 'Board')}</button><button class="btn sm ghost" data-act="csv">⬇ CSV</button><button class="btn sm ghost" data-act="reset">${L('Nuova lezione', 'New lesson')}</button></div>
  </div></div>
  <div class="card" id="rgGames"></div>
  <div class="card" id="rgCtl"></div>
  <div class="card"><h2 id="rgChartT"></h2><div class="bars" id="rgChart"></div><p class="rg-small" id="rgChartN"></p></div>
  <div class="card"><h2>${L('Squadre', 'Teams')}</h2><div id="rgTeams"></div><p class="rg-small">${L('Media dei membri per passo; in verde la squadra migliore del passo. Miglioramento = risultato migliore rispetto al primo passo giocato.',
    'Members\' mean per step; best team of each step in green. Improvement = best result compared with the first step played.')}</p></div>
  <div class="card"><h2>${L('Studenti', 'Students')}</h2><div id="rgPlayers"></div></div>`;
  RG.ctlRev = -1;
  fill();
}
function renderGames() {
  const s = RG.snap.session;
  const card = g => {
    const cur = s.game === g;
    const btns = g === 'bench' ? `<button class="btn sm${cur ? '' : ' ghost'}" data-act="game" data-g="bench">${cur ? '✓ ' : ''}${L('Scegli', 'Choose')}</button>`
      : ['free', 'timed'].map(m => `<button class="btn sm${cur && s.mode === m ? '' : ' ghost'}" data-act="game" data-g="${g}" data-m="${m}">${cur && s.mode === m ? '✓ ' : ''}${m === 'free' ? t('modeFree') : t('modeTimed')}</button>`).join(' ');
    return `<div class="rg-game${cur ? ' cur' : ''}"><h3>${GICON[g]} ${t(GAME[g])}</h3><p>${t(GDESC[g])}</p><div class="rg-row">${btns}</div></div>`;
  };
  setHTML('rgGames', `<h2>1 · ${L('Scegli il gioco', 'Choose the game')}</h2><div class="rg-games">${card('num')}${card('tools')}${card('bench')}</div>`);
}
function renderCtl() {
  const s = RG.snap.session;
  if (!s.game) { setHTML('rgCtl', `<h2>2 · ${L('Passi', 'Steps')}</h2><p class="rg-small">${L('Scegli un gioco qui sopra: gli studenti collegati lo vedranno subito.', 'Pick a game above: connected students will see it at once.')}</p>`); return; }
  const g = s.game, st = classStats();
  const chips = Array.from({ length: NSTEP }, (_, k) => `<button class="rg-chip${k === s.step && s.status !== 'final' ? ' cur' : st[k].n ? ' done' : ''}" data-act="intro" data-k="${k}">${esc(shortLabel(g, k))}</button>`).join('')
    + `<button class="rg-chip${s.status === 'final' ? ' cur' : ''}" data-act="final">🏁 ${L('Risultati finali', 'Final results')}</button>`;
  const stLabel = { idle: L('pronto', 'ready'), intro: L('introduzione', 'introduction'), live: L('in corso', 'running'), closed: L('chiuso', 'closed'), final: L('risultati finali', 'final results') }[s.status];
  let body = '';
  if (s.status === 'idle') {
    body = `<p>${L('Gli studenti vedono il gioco scelto. Mostra il primo passo quando la classe è pronta.', 'Students see the chosen game. Show the first step when the class is ready.')}</p>
      <button class="btn big" data-act="intro" data-k="0">▶ ${L('Mostra il primo passo', 'Show the first step')}</button>`;
  } else if (s.status === 'final') {
    body = `<p>${L('Gli studenti vedono il loro grafico finale e il debriefing. Proietta la lavagna per discutere i risultati della classe.', 'Students see their final chart and debriefing. Project the board to discuss the class results.')}</p>
      <div class="rg-row"><button class="btn" data-act="board">🖥 ${L('Lavagna', 'Board')}</button><button class="btn ghost" data-act="lobby">${L('Scegli un altro gioco', 'Choose another game')}</button></div>`;
  } else {
    const info = stepInfo(g, s.step), last = s.step === NSTEP - 1;
    let btns = '';
    if (s.status === 'intro') btns = `<button class="btn big go" data-act="go">▶ ${L('Via!', 'Go!')}</button>`;
    else if (s.status === 'live') btns = `<button class="btn big stop" data-act="close">■ ${L('Chiudi il passo', 'Close the step')}</button>`;
    else btns = (last ? `<button class="btn big" data-act="final">🏁 ${L('Risultati finali', 'Final results')}</button>`
      : `<button class="btn big" data-act="intro" data-k="${s.step + 1}">▶ ${L('Passo successivo', 'Next step')}: ${esc(shortLabel(g, s.step + 1))}</button>`)
      + ` <button class="btn ghost" data-act="repeat">↻ ${L('Ripeti il passo', 'Repeat the step')}</button>`;
    const decay = g === 'num' && s.step === 5 && s.status !== 'live'
      ? `<p class="rg-row"><label class="rg-small" for="rgMonths">${L('Mesi senza audit', 'Months without audit')}</label><input type="range" min="0" max="6" step="1" value="${s.months}" id="rgMonths" data-act="months" style="width:220px"><b class="rg-small" id="rgMv">${monthsText(s.months)}</b></p>` : '';
    body = `<h3 style="margin:4px 0">${esc(info.t)}<span class="rg-st${s.status === 'live' ? ' live' : ''}">${stLabel}</span> <span class="rg-small rg-clock"></span></h3>
      <p class="rg-small">${s.status === 'closed' ? info.l : info.d}</p>${decay}<div class="rg-row">${btns}</div><div id="rgProg" style="margin-top:12px"></div>`;
  }
  setHTML('rgCtl', `<h2>2 · ${L('Passi', 'Steps')} — ${t(GAME[g])}</h2><div class="rg-chips">${chips}</div>${body}`);
}
function renderProg() {
  const s = RG.snap.session;
  if (!document.getElementById('rgProg')) return;
  if (s.status !== 'live' && s.status !== 'closed') return setHTML('rgProg', '');
  const pr = progress(), tot = Math.max(pr.online, pr.done.length) || 1;
  setHTML('rgProg', `<div class="rg-small">${L('Hanno finito', 'Finished')}: <b>${pr.done.length}</b> / ${tot}${pr.waiting.length && s.status === 'live'
    ? ' · ' + L('in gioco', 'playing') + ': ' + pr.waiting.map(p => esc(p.name)).join(', ') : ''}</div><div class="rg-prog"><div style="width:${pr.done.length / tot * 100}%"></div></div>${raceHTML(false)}`);
}
// Classifica dal vivo del passo in corso (numeri e strumenti): chi è arrivato dove, chi ha finito.
function raceHTML(big) {
  const s = RG.snap.session, g = s.game;
  if (g === 'bench' || (s.status !== 'live' && s.status !== 'closed')) return '';
  const started = now() >= s.startAt;
  const rows = [];
  for (const p of RG.snap.players) {
    const r = p.results && p.results[g] && p.results[g][s.step];
    const done = r && r.run === s.run ? r : null;
    const lv = p.live && p.live.game === g && p.live.step === s.step && p.live.run === s.run ? p.live : null;
    if (!done && !p.online) continue;
    let val, frac, label, cls = '';
    if (g === 'num') {
      val = done ? done.score : lv ? lv.b : 0;
      frac = val / 49;
      label = done ? (done.complete ? '✓ ' + done.time.toFixed(1) + ' s' : (s.mode === 'timed' ? '⏱ ' : '■ ') + done.reached) : String(lv ? lv.a : 0);
    } else {
      const tot = (done && done.total) || (lv && lv.b) || 0;
      val = done ? done.found : lv ? lv.a : 0;
      frac = tot ? val / tot : 0;
      label = done ? (done.complete ? '✓ ' + done.time.toFixed(1) + ' s' : (s.mode === 'timed' ? '⏱ ' : '■ ') + done.found + '/' + done.total) : val + (tot ? '/' + tot : '');
    }
    if (done) cls = done.complete ? ' fin' : ' stop';
    rows.push({ p, val, frac, label, cls, t: done && done.complete ? done.time : 1e9 });
  }
  if (!rows.length) return '';
  rows.sort((x, y) => y.val - x.val || x.t - y.t || x.p.name.localeCompare(y.p.name));
  const head = g === 'num' ? L('Classifica dal vivo · numero raggiunto', 'Live ranking · number reached') : L('Classifica dal vivo · strumenti trovati', 'Live ranking · tools found');
  return `<div class="rc${big ? ' big' : ''}"><div class="rc-h">${head}${started ? '' : ' · ' + L('in partenza…', 'starting…')}</div>${rows.map((x, i) =>
    `<div class="rc-r${x.cls}"><span class="rc-n">${i + 1}</span><span class="rc-name">${esc(x.p.name)}${x.p.team ? ` <small>${esc(x.p.team)}</small>` : ''}</span><span class="rc-t"><span style="width:${Math.min(100, x.frac * 100)}%"></span></span><b class="rc-v">${x.label}</b></div>`).join('')}</div>`;
}
function renderPlayers() {
  const s = RG.snap.session, g = s.game, ps = RG.snap.players.slice().sort((a, b) => (a.team || a.name).localeCompare(b.team || b.name) || a.name.localeCompare(b.name));
  if (!ps.length) return setHTML('rgPlayers', `<p class="rg-small">${L('Ancora nessuno studente: fai aprire il link qui sopra.', 'No students yet: have them open the link above.')}</p>`);
  const cell = (p, k) => {
    const r = g && p.results && p.results[g] && p.results[g][k];
    if (r && (g === 'bench' || r.mode === s.mode)) { const v = metric(g, r); return v == null ? '✗' : fmt(v, g, s.mode); }
    if (g && k === s.step && s.status === 'live' && p.online) return '⏳';
    return '—';
  };
  const head = `<tr><th class="l">${L('Studente', 'Student')}</th><th class="l">${L('Squadra', 'Team')}</th><th></th>${g ? Array.from({ length: NSTEP }, (_, k) =>
    `<th class="${k === s.step ? 'curc' : ''}">${esc(shortLabel(g, k))}</th>`).join('') : ''}<th></th></tr>`;
  const rows = ps.map(p => `<tr><td class="l">${esc(p.name)}</td><td class="l">${esc(p.team || '—')}</td><td><span class="rg-on${p.online ? ' y' : ''}" title="${p.online ? L('collegato', 'online') : L('non collegato', 'offline')}"></span></td>${g
    ? Array.from({ length: NSTEP }, (_, k) => `<td class="${k === s.step ? 'curc' : ''}">${cell(p, k)}</td>`).join('') : ''}<td><button class="rg-x" data-act="remove" data-pid="${p.pid}" data-name="${esc(p.name)}" title="${L('Togli', 'Remove')}">✕</button></td></tr>`).join('');
  setHTML('rgPlayers', `<div class="rg-scroll"><table class="rg-t">${head}${rows}</table></div><p class="rg-small">⏳ ${L('sta giocando', 'playing')} · ✗ ${L('non completato', 'not completed')} · — ${L('non giocato', 'not played')}</p>`);
}
function fillRegia() {
  const s = RG.snap.session, on = RG.snap.players.filter(p => p.online).length;
  const o = document.getElementById('rgOnline');
  if (o) o.textContent = '👥 ' + on + ' ' + L('collegati', 'online') + ' / ' + RG.snap.players.length;
  if (s.rev !== RG.ctlRev) { RG.ctlRev = s.rev; renderGames(); renderCtl(); }
  else renderCtl();   // la tabella dei passi fatti cambia con i risultati (setHTML evita ridisegni inutili)
  renderProg();
  if (s.game) {
    setHTML('rgChartT', esc(chartTitle()));
    setHTML('rgChart', chartHTML());
    setHTML('rgChartN', esc(chartLegend()) + ' ' + chartNote(s.game));
    setHTML('rgTeams', teamsHTML(false));
  } else {
    setHTML('rgChartT', L('Andamento della classe', 'Class trend'));
    setHTML('rgChart', `<p class="rg-small">${L('Compare quando scegli un gioco.', 'Appears once you pick a game.')}</p>`);
    setHTML('rgChartN', ''); setHTML('rgTeams', '');
  }
  renderPlayers();
}

/* ---------- lavagna ---------- */
function bdShell() {
  document.body.classList.add('board');
  app.innerHTML = `<div id="bdMain"></div><div class="card" id="bdChartC"><h2 id="bdChartT"></h2><div class="bars" id="bdChart"></div><p class="rg-small" id="bdChartN"></p></div>
    <div class="card" id="bdTeamsC"><h2>${L('Squadre', 'Teams')}</h2><div id="bdTeams"></div></div><div class="bd-ctl" id="bdCtl"></div>`;
  fill();
}
function fillBoard() {
  const s = RG.snap.session, g = s.game, on = RG.snap.players.filter(p => p.online);
  let main;
  if (!g) {
    main = `<div class="card"><h1 class="bd-title">${L('5S in aula', '5S in class')}</h1><p class="bd-sub">${L('Aprite questo indirizzo dal telefono o dal PC, scrivete il nome e la squadra:', 'Open this address on your phone or PC, type your name and team:')}</p>
      <p class="bd-url">${esc(STUDENT_URL)}</p><p class="bd-sub">👥 ${on.length} ${L('collegati', 'online')}</p><div class="bd-names">${on.map(p => `<span>${esc(p.name)}${p.team ? ' · ' + esc(p.team) : ''}</span>`).join('')}</div></div>`;
  } else if (s.status === 'idle') {
    main = `<div class="card"><h1 class="bd-title">${GICON[g]} ${t(GAME[g])}</h1><p class="bd-sub">${t(GDESC[g])}</p>${g !== 'bench' ? `<p class="bd-sub"><b>${s.mode === 'timed' ? '⏱️ ' + t('modeTimed') : '🧘 ' + t('modeFree')}</b> — ${s.mode === 'timed' ? (g === 'num' ? t('modeTimedDescN') : t('modeTimedDescT')) : t('modeFreeDesc')}</p>` : ''}
      <p class="bd-sub">👥 ${on.length} ${L('collegati', 'online')} · ${L('indirizzo', 'address')}: <b>${esc(STUDENT_URL)}</b></p></div>`;
  } else if (s.status === 'final') {
    const deb = debrief(g).map(d => `<tr><td>${d[0]}</td><td>${d[1]}</td><td>${d[2]}</td></tr>`).join('');
    main = `<div class="card"><h1 class="bd-title">🏁 ${L('Risultati della classe', 'Class results')} — ${t(GAME[g])}</h1><table class="deb">${deb}</table></div>`;
  } else {
    const info = stepInfo(g, s.step);
    if (s.status === 'intro') {
      const d = g === 'num' && s.step === 5 ? L('È passato un po\' di tempo senza audit 5S: un po\' alla volta alcuni numeri sono tornati fuori posto, storti, scoloriti.', 'Some time has passed without a 5S audit: little by little some numbers drifted out of place, rotated, faded.') + ' <b>' + monthsText(s.months) + '</b>.' : info.d;
      main = `<div class="card"><h1 class="bd-title">${esc(info.t)}</h1><p class="bd-sub">${d}</p></div>`;
    } else if (s.status === 'live') {
      const pr = progress(), tot = Math.max(pr.online, pr.done.length) || 1;
      main = `<div class="card"><h1 class="bd-title">${esc(info.t)}</h1><div class="bd-big rg-clock bd-cd"></div>
        <p class="bd-sub">${L('Hanno finito', 'Finished')}: <b>${pr.done.length}</b> / ${tot}</p><div class="rg-prog"><div style="width:${pr.done.length / tot * 100}%"></div></div>${raceHTML(true)}</div>`;
    } else {
      const x = classStats()[s.step];
      main = `<div class="card"><h1 class="bd-title">${esc(info.t)}</h1><p class="bd-sub">${lowerBetter(g, s.mode) ? L('Tempo medio della classe', 'Class mean time') : L('Media della classe', 'Class mean')}:
        <b style="font-size:40px;color:var(--blue)">${fmt(x.mean, g, s.mode)}</b> <span class="rg-small">(n=${x.n})</span></p><div class="lesson">${info.l}</div></div>`;
    }
  }
  setHTML('bdMain', main);
  const showChart = !!g && s.status !== 'idle';
  document.getElementById('bdChartC').style.display = showChart ? '' : 'none';
  document.getElementById('bdTeamsC').style.display = showChart && (s.status === 'closed' || s.status === 'final') ? '' : 'none';
  if (showChart) {
    setHTML('bdChartT', esc(chartTitle()));
    setHTML('bdChart', chartHTML());
    setHTML('bdChartN', esc(chartLegend()) + (s.status === 'final' ? ' ' + chartNote(g) : ''));
    setHTML('bdTeams', teamsHTML(true));
  }
  // comandi essenziali, per guidare il gioco anche dalla lavagna
  let c = `<button class="btn sm ghost" data-act="regia">⚙ ${L('Regia', 'Console')}</button>`;
  if (g) {
    if (s.status === 'idle') c += `<button class="btn" data-act="intro" data-k="0">▶ ${L('Primo passo', 'First step')}</button>`;
    else if (s.status === 'intro') c += `<button class="btn go" data-act="go">▶ ${L('Via!', 'Go!')}</button>`;
    else if (s.status === 'live') c += `<button class="btn stop" data-act="close">■ ${L('Chiudi', 'Close')}</button>`;
    else if (s.status === 'closed') c += s.step < NSTEP - 1 ? `<button class="btn" data-act="intro" data-k="${s.step + 1}">▶ ${esc(shortLabel(g, s.step + 1))}</button>`
      : `<button class="btn" data-act="final">🏁 ${L('Risultati', 'Results')}</button>`;
  }
  setHTML('bdCtl', c);
}

/* ---------- orologi (conto alla rovescia, apertura) ---------- */
setInterval(() => {
  if (!RG.snap || RG.off) return;
  const s = RG.snap.session;
  const o = document.getElementById('rgOpen');
  if (o && RG.snap.openUntil) {
    const left = Math.max(0, RG.snap.openUntil - now()), h = Math.floor(left / 3600e3), m = Math.floor(left % 3600e3 / 60e3);
    o.textContent = '🟢 ' + L('Aperto', 'Open') + ' · ' + L('si spegne tra', 'switches off in') + ' ' + (h ? h + ' h ' : '') + m + ' min';
  }
  let txt = '';
  if (s.status === 'live') {
    const d = s.startAt - now();
    if (d > 0) txt = L('parte tra', 'starts in') + ' ' + Math.ceil(d / 1000);
    else { const e = Math.floor(-d / 1000); txt = Math.floor(e / 60) + ':' + String(e % 60).padStart(2, '0'); }
  }
  document.querySelectorAll('.rg-clock').forEach(el => {
    if (el.classList.contains('bd-cd')) { const d = s.startAt - now(); el.textContent = d > 0 ? Math.ceil(d / 1000) : '⏱ ' + txt; }
    else el.textContent = txt;
  });
}, 250);

/* ---------- collegamento ---------- */
function fill() {
  if (!RG.snap || RG.off) return;
  if (RG.board) { if (document.getElementById('bdMain')) fillBoard(); }
  else if (document.getElementById('rgCtl')) fillRegia();
}
function render() {
  if (RG.board ? !document.getElementById('bdMain') : !document.getElementById('rgCtl')) go(RG.board ? bdShell : rgShell);
  else fill();
}
function rgOff(net) {
  document.body.classList.remove('board');
  app.innerHTML = `<div class="card"><h2>${net ? L('Il server non risponde', 'The server does not answer') : '🔒 ' + L('Il gioco è spento', 'The game is off')}</h2>
  <p>${net ? L('Forse si sta svegliando (sul piano gratuito di Render serve circa un minuto). Riprova tra poco.', 'It may be waking up (on Render\'s free plan it takes about a minute). Try again shortly.')
    : L('Gli studenti vedono «Il gioco è chiuso». Accendilo all\'inizio della lezione: resta aperto 4 ore e poi si spegne da solo.', 'Students see «The game is closed». Switch it on at the start of the lesson: it stays open for 4 hours, then switches off by itself.')}</p>
  <p class="rg-small">${L('Link per gli studenti', 'Link for students')}: <b>${esc(STUDENT_URL)}</b></p>
  <button class="btn big" ${net ? 'id="rgRetry"' : 'data-act="on"'}>${net ? L('Riprova', 'Retry') : '⏻ ' + L('Accendi il gioco', 'Switch the game on')}</button></div>`;
  const r = document.getElementById('rgRetry');
  if (r) r.onclick = boot;
}
function rgBadPin() {
  app.innerHTML = `<div class="card"><h2>${L('PIN del docente errato', 'Wrong teacher PIN')}</h2><p>${L('Controlla l\'indirizzo: deve finire con ?docente= seguito dal PIN.', 'Check the address: it must end with ?docente= followed by the PIN.')}</p></div>`;
}
function closeES() { if (RG.es) { RG.es.close(); RG.es = null; } }
function connect() {
  closeES();
  const es = new EventSource('api/watch?pin=' + encodeURIComponent(pin));
  RG.es = es;
  es.onmessage = ev => {
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (m.type === 'snap') { RG.snap = m; RG.offset = m.now - Date.now(); RG.off = false; RG.tries = 0; render(); }
    else if (m.type === 'off') { closeES(); RG.off = true; go(rgOff); }
  };
  es.onerror = () => {
    if (RG.es !== es || es.readyState !== 2) return;
    closeES();
    if (++RG.tries <= 5) setTimeout(boot, 2000); else go(rgOff, true);
  };
}
function boot() {
  fetch('api/pin?pin=' + encodeURIComponent(pin), { cache: 'no-store' }).then(r => r.json()).then(j => {
    if (!j.ok) return go(rgBadPin);
    return fetch('api/ping', { cache: 'no-store' }).then(r => r.json()).then(p => {
      if (p.off) { RG.off = true; go(rgOff); } else connect();
    });
  }).catch(() => go(rgOff, true));
}
if (qs.get('lang') === 'en') setLang('en');
app.innerHTML = `<div class="card"><p class="rg-small">${L('Collegamento al server…', 'Connecting…')}</p></div>`;
boot();
})();
