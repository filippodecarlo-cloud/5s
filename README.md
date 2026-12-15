# 5S – serious game

Serious game sulle 5S per il corso OMLP (capitolo 11), in italiano e inglese. Aggiornato il 15/12/2026 (versione in aula «5S Live»).

## Cos'è
Tre giochi:
1. **Gioco dei Numeri** — 6 round (il 6° è il «degrado» senza audit, con i mesi scelti da uno slider), modalità libera o a tempo.
2. **Gioco di Azione Rapida** — trovare gli strumenti nei cassetti, 6 fasi, modalità libera o a tempo.
3. **Officina 5S** — banco di lavoro: prova di prelievo sul banco in caos, poi le 5 fasi (Seiri con zona «Metti a lato», Seiton con shadow board, Seisō con anomalie, Seiketsu con scelta del formato etichetta, Shitsuke con audit e checklist); dopo ogni fase una prova di prelievo cronometrata: 3 strumenti da prelevare uno dopo l'altro (dal 15/12/2026). Shadow board con sagome scure ben visibili; in Shitsuke restano sagome ed etichette standard, così le anomalie si riconoscono (sagoma vuota, attrezzo girato di 90°, attrezzo ed etichetta scoloriti). Bandierine 🇮🇹/🇬🇧 (in SVG) sui pulsanti della lingua.
Suoni in tutti i giochi, con pulsante 🔊/🔇 (ricordato in `localStorage` `snd5s`).

Due modi di usarlo, **con lo stesso `index.html`**:
- **Gioco singolo** su GitHub Pages (https://filippodecarlo-cloud.github.io/5s/): ognuno gioca da solo.
- **5S Live (in aula)**: https://fives-live.onrender.com (regia `?docente=lean`, lavagna `?docente=lean&lavagna=1`). Il docente guida la classe da una regia, gli studenti giocano dal proprio telefono o PC. Serve `server.js` (Node, nessuna dipendenza), pubblicato su Render come gli altri giochi a squadre (Spaghetti Zero, Factory Challenge, KanbanGame).

## File
- `index.html` — tutto il gioco. Per la versione in aula contiene solo pochi agganci:
  - il commento `<!--FIVES-TEAM-->` in `<head>`: `server.js` lo sostituisce con `window.FIVES_TEAM=1` + `team.js` + `regia.js`. Su GitHub Pages resta un commento e non succede nulla;
  - all'avvio `if(!window.FIVES_TEAM)go(showHome);`;
  - alla fine di ogni passo (`endNumRound`, `endToolStage`, `wbBaseline`, `showWbBench`) la chiamata `TEAM.done(gioco, passo, risultato)`: in aula il risultato va al server invece che alla schermata successiva;
  - i grafici finali ignorano i passi mancanti (`.filter(Boolean)`).
- `team.js` — app dello studente (ingresso con nome e squadra, attesa, conto alla rovescia sincronizzato, invio risultati, risultati finali).
- `regia.js` — regia del docente e vista **lavagna** da proiettare.
- `server.js` — server Node senza dipendenze: file statici (solo `index.html`, `team.js`, `regia.js`), Server-Sent Events, stato in memoria (salvato ogni 15 s in un file temporaneo).
- `test-server.js` — prova automatica del server (`node test-server.js`, 44 controlli).
- `render.yaml`, `package.json` — per Render.

## Versione in aula
- **Regia**: `indirizzo/?docente=lean` (PIN nella variabile `DOCENTE_PIN`, predefinito `lean`). Lavagna: pulsante «🖥 Lavagna» oppure `?docente=lean&lavagna=1`.
- **Studenti**: `indirizzo/` → nome + squadra (facoltativa, va scritta uguale da tutti i membri). `?team=Rossi` precompila la squadra, `?lang=en` mette l'inglese.
- Flusso deciso dal docente: sceglie il gioco (e la modalità libera/a tempo; l'Officina è sempre libera) → «Mostra il primo passo» (gli studenti leggono l'introduzione) → «Via!» (conto alla rovescia di 3,5 s uguale per tutti) → gli studenti giocano e il risultato arriva in regia → «Chiudi il passo» (chi non ha finito viene fermato: «non completato») → passo successivo … → «Risultati finali» (ogni studente vede il proprio grafico e il debriefing; la lavagna mostra quelli della classe).
- Il docente può saltare a qualsiasi passo e **ripetere** un passo (i risultati di quel passo si cancellano). Per il round 6 dei numeri sceglie lui i mesi senza audit.
- Regia: andamento della classe (media per passo), squadre (media dei membri, miglioramento rispetto al primo passo), studenti (⏳ sta giocando, ✗ non completato), collegati, link da copiare, CSV dei risultati, «Nuova lezione», ✕ per togliere uno studente.
- **Classifica dal vivo** (Numeri e Azione Rapida), in regia e sulla lavagna durante il passo: per ogni studente il numero raggiunto (o gli strumenti trovati), ordinati da chi è più avanti; chi finisce diventa verde con il tempo (✓ 24,5 s). Ogni studente invia la sua posizione al server circa 3 volte al secondo (`/api/progress`). Nell'Officina non c'è (le fasi non hanno un contatore unico).
- Metrica: Officina → tempo di prelievo; modalità libera → tempo (solo chi completa); modalità a tempo → numeri/strumenti trovati.
- **Il gioco non resta aperto agli studenti**: il server parte SPENTO a ogni avvio; lo accende il docente («Accendi il gioco»), si spegne da solo dopo 4 ore (`FS_OPEN_HOURS`), «+1 h» per prolungare, «Spegni» chiude tutte le connessioni così Render può addormentarsi.

## Prove in locale
- `node server.js 3100 --open` (oppure `FS_OPEN=1`), poi `http://localhost:3100/?docente=lean` e, da un altro browser o dal telefono sulla stessa rete, `http://localhost:3100/`.
- Due schede dello stesso browser sono lo stesso studente (stesso `localStorage`): per più studenti usare browser diversi o una finestra anonima.
- `node test-server.js` prova il server su una porta casuale.

## Pubblicazione
- Gioco singolo: push sul ramo `main` → GitHub Pages in 1-2 minuti.
- 5S Live: Render (workspace `labarena`, piano free, Frankfurt), servizio `5s-live` creato il 15/12/2026 dal Blueprint `render.yaml` usando l'indirizzo pubblico del repository. **Dopo un push non si ripubblica da solo**: nel pannello di Render, servizio 5s-live → «Manual Deploy» → «Deploy latest commit» (oppure autorizzare il repository `5s` nell'app GitHub di Render, così i push si pubblicano da soli). Sul piano gratuito il server si addormenta dopo 15 minuti senza connessioni (primo accesso ~1 minuto) e all'avvio la memoria è vuota: scaricare il CSV prima di spegnere.

© 2026 Filippo De Carlo. Tutti i diritti riservati.
