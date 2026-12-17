# PyLab — PRD

Fonte: `PROJECT.md` e l'handoff tecnico di Fluently del 14 dicembre 2026. Il codice, i nomi e i commenti sono in inglese; i testi visibili passano da next-intl in inglese e italiano.

## Problem

Chi impara Python da solo non sa a che livello è, non sa cosa studiare dopo e riceve correzioni o troppo tardi (corsi video) o senza spiegazione (judge online) o con la soluzione già pronta (chatbot). Manca un percorso che misuri, guidi e corregga in modo oggettivo, in italiano.

## Principio guida: semplice e lineare, con contesto

Decisioni di Luca (14 dicembre 2026): l'apprendimento deve essere semplice, lineare e mai tedioso, ma non scarno (scelta la "variante A", con il tutor a scomparsa).

- **Struttura**: livello (P1–P5) → moduli (4–6 lezioni più un mini-progetto) → lezione di circa 10 minuti → passi. Esame alla fine del livello.
- **Lezione sempre uguale**: il concetto (con un esempio da eseguire), poi 3 esercizi che salgono di difficoltà, poi una verifica. Ripasso di 2 minuti a inizio sessione.
- **Percorso lineare ma visibile**: Oggi mostra "Continua la lezione" in grande, la barra dei moduli del livello e la mappa del modulo corrente con le lezioni fatte, quella di oggi e le prossime. La pagina Percorso permette di tornare indietro.
- **Lezione in tre colonne su desktop**: a sinistra lo schema della lezione e il riassunto del concetto, al centro la consegna, a destra editor, feedback in una frase ed elenco compatto dei test. Su telefono è tutto in colonna.
- **Tutor a scomparsa**: un pulsante "Tutor" nell'intestazione apre un pannello laterale con aiuti graduali (al massimo 3) e domande libere, e lo richiude.
- **Feedback in una frase** in italiano semplice; il messaggio originale di Python è chiuso, a un clic.
- **Gamification sobria** (approvata il 14 dicembre 2026, vedi Decisions 6): obiettivo settimanale e settimane di fila, mappa del livello sempre visibile, dodici traguardi che premiano come si impara (non quanto tempo si passa), qualche micro-animazione e una chiusura di modulo che dice cosa si sa fare. Niente punti, classifiche, serie che si perdono, suoni, coriandoli o mascotte.

## Solution overview

Un'app web Next.js 16 in un monorepo (template di Fluently) con:

1. **Scala di competenza Python** a cinque bande sulla scala interna 10–90:
   - P1 Fondamenti (10–25): variabili, tipi, condizioni, cicli.
   - P2 Base (26–42): funzioni, liste, dizionari, stringhe, file.
   - P3 Intermedio (43–58): comprehension, eccezioni, moduli, classi, test.
   - P4 Avanzato (59–75): generatori, decoratori, typing, context manager, async di base.
   - P5 Esperto (76–90): concorrenza, packaging, prestazioni, metaprogrammazione.
   Ogni banda è scritta come obiettivi "so fare" verificabili nel pacchetto `curriculum`. I confini numerici sono una proposta da tarare.
2. **Quattro abilità misurate**: leggere codice (prevedere l'output), scrivere codice (esercizi con test), debug (trovare e correggere un bug), concetti (quiz).
3. **Test d'ingresso adattivo** gratuito e ripetibile (motore IRT di Fluently, 6–10 item per abilità, circa 20 minuti).
4. **Percorsi** P1→P2, P2→P3, … assegnati dal test, con sessione quotidiana di 10–15 minuti scelta da `progress-policy`, ripasso FSRS e gamification leggera (obiettivo settimanale, traguardi).
5. **Sandbox a due livelli** dietro una porta (`packages/sandbox`): Pyodide nel browser per la pratica, sandbox server a rete chiusa con limiti di tempo e memoria per test d'ingresso ed esami (i test nascosti non vanno mai nel browser).
6. **Agenti**: tutor (suggerimenti graduati, mai la soluzione), exercise (bozze di esercizi sempre verificate eseguendo la soluzione di riferimento), assessor (solo parti aperte: leggibilità e struttura nel progetto finale), progress (regole in codice, nessun modello).
7. **Esami di passaggio** con regole fisse scritte prima, funzioni pure, test nascosti.
8. **Abbonamenti** dietro la porta `billing`, nascosti in beta: ogni invitato è abbonato gratis (vedi Decisions).
9. **Admin**: utenti, inviti, item bank in sola lettura per `editor`, console dei test per `author`, spesa AI.
10. **Binario «Python per l'AI»** (Decisions 8): un secondo binario, che si stacca da P3 come un ramo, per imparare a usare Python con dati e modelli AI. Moduli A1–A5 ed esame con progetto finale.

## User stories

### Accesso
- **US-1** Come nuovo utente voglio registrarmi con un codice via email, senza password, così inizio in un minuto.
- **US-2** Come utente voglio accedere con una passkey, così non devo ricordare niente.
- **US-3** Come admin voglio invitare chi entra in beta, così controllo chi entra e quanto costa.

### Test d'ingresso
- **US-4** Come principiante voglio un test che si adatti alle mie risposte, così non perdo tempo su domande troppo facili o impossibili.
- **US-5** Come utente voglio vedere un livello complessivo e uno per abilità, presentati come stima, così so dove sono forte e dove no.
- **US-6** Come utente voglio poter ripetere il test, così misuro i progressi.

### Pratica quotidiana
- **US-7** Come studente voglio una sessione di 10–15 minuti già scelta per me, così so cosa fare oggi.
- **US-8** Come studente voglio scrivere codice in un editor e vedere subito quali test passano e quali no, così capisco cosa sbaglio.
- **US-9** Come studente voglio che un traceback mi venga spiegato nella mia lingua, così imparo dall'errore.
- **US-10** Come studente voglio suggerimenti graduati (prima un indizio, poi un indizio più forte), mai la soluzione intera, così il lavoro resta mio.
- **US-11** Come studente voglio ripassare concetti e snippet al momento giusto, così non li dimentico.
- **US-12** Come studente voglio un riepilogo degli errori a fine sessione, così vedo cosa migliorare.

### Esami
- **US-13** Come studente voglio sapere quando sono pronto per l'esame, così non lo tento troppo presto.
- **US-14** Come studente voglio un esame con regole chiare e fisse, così il livello che ottengo vale qualcosa.
- **US-15** Come studente non promosso voglio sapere cosa mi manca, così il percorso si aggiorna su quello.

### Contenuti e admin
- **US-16** Come author voglio scrivere esercizi con test nascosti e vedere la soluzione di riferimento eseguita contro i test, così pubblico solo item corretti. (Gli item vivono nel database, mai nel repository: Decisions 9.)
- **US-17** Come admin voglio vedere la spesa AI per giorno e per funzione, così resto nel budget.

### Account
- **US-18** Come utente voglio esportare i miei dati e cancellare l'account, così controllo cosa resta.
- **US-19** Come utente in beta voglio vedere che il mio accesso è gratuito e fino a quando, senza pagine di pagamento, così so cosa aspettarmi. (Dopo la beta: disdetta con un clic, accesso fino alla fine del periodo pagato.)

- **US-20** Come studente voglio vedere a colpo d'occhio dove sono nel livello e che cosa ho già ottenuto (traguardi, settimane di fila), così ho voglia di tornare domani. (Gamification sobria, Decisions 6.)
- **US-21** Come studente che ha finito P3 voglio un secondo binario per usare Python con l'intelligenza artificiale, accanto alla scala P1–P5, così posso arrivare all'obiettivo finale senza aspettare P4 e P5. (Decisions 8.)
- **US-22** Come admin voglio impostare il tetto di spesa del progetto finale AI, così controllo il costo di ogni tentativo. (Decisions 8.)

## Tipi di item

| Tipo | Abilità | Correzione |
|---|---|---|
| Scelta multipla | Concetti | Chiusa |
| "Cosa stampa questo codice" | Leggere codice | Chiusa |
| Completamento di una riga | Scrivere codice | Test |
| Esercizio con test nascosti | Scrivere codice | Test (giusto solo se tutti verdi) |
| Bug da trovare e correggere | Debug | Test |

Ogni item ha id permanente, livello, obiettivo, testo in inglese e italiano, codice unico, soluzione di riferimento e test. Un item riscritto prende un id nuovo. Chi fa il test non vede mai gli item: messaggi, commit e PR riportano solo numeri.

## Regole dell'esame

- Leggere codice e concetti: promosso con almeno il 65% giusto sugli item del livello.
- Scrivere codice: 3–4 esercizi del livello con test nascosti; promosso se passano tutti i test in almeno N esercizi su M (N/M da fissare per banda) entro i limiti di esecuzione.
- Debug: 2 bug da correggere, verificati dai test.
- P4 e P5: un piccolo progetto finale valutato dai test più una rubrica dell'assessor su leggibilità e struttura (due run, un terzo se discordano).
- Servono tutte le abilità. Una promozione parziale vale 30 giorni; il nuovo tentativo si apre dopo 7 giorni e 5 sessioni sugli obiettivi mancati, e ripete solo le abilità non superate.
- Tre versioni per esame, si sceglie una non ancora vista.
- Il codice dell'esame si scrive nell'editor dell'app, senza incolla dall'esterno.

## Tabella di autorità degli agenti

| Azione | Livello |
|---|---|
| Spiegare un concetto o un traceback in pratica | Da solo |
| Dare un suggerimento graduato in pratica | Da solo |
| Generare una bozza di esercizio (verificata dai test prima dell'uso) | Da solo |
| Pianificare la prossima sessione | Da solo (regole in codice) |
| Valutare leggibilità e struttura del progetto finale P4–P5 (la correttezza la decidono i test) | Da solo |
| Chiamare un modello per il progetto finale AI dello studente | Da solo, entro il tetto per tentativo |
| Mostrare la soluzione completa di un esercizio di pratica | Chiedi prima ("Vuoi vedere la soluzione? L'esercizio non conterà come risolto.") |
| Cambiare percorso | Chiedi prima |
| Attivare, cambiare o disdire un abbonamento | Chiedi prima |
| Rispondere a un item del test d'ingresso o dell'esame | Mai |
| Consegnare un esame | Mai |
| Leggere i test nascosti | Mai |
| Cancellare l'account | Mai |

Un tool per un'azione "mai" non si può registrare (contratto in `contracts`).

## Costi AI

- La correttezza del codice la decidono i test, mai un modello.
- `AI_CALLS` con sforzo esplicito per ogni funzione: `hint` e `traceback_explain` su Haiku basso, `exercise_draft` su Haiku medio, `code_review` (solo progetto finale) su Sonnet, `ai_project` (solo il progetto finale AI, entro il tetto per tentativo) su Haiku basso.
- Tetti giornalieri per persona: messaggi al tutor, esecuzioni in sandbox server; budget mensile con avviso all'80%.
- Una riga `[ai-spend]` per chiamata e pagina `/app/admin/spend`.
- Binario AI: gli esercizi usano un modello simulato (costo zero); solo il progetto finale chiama un modello vero, con un tetto per studente e per tentativo (1 € all'inizio, configurabile dall'admin come la soglia di costo AI, #153).

## Measurement

- Evento di attivazione: prima sessione completata dopo il test d'ingresso.
- Obiettivo D7: 40% degli attivati con almeno 3 sessioni; D30: 20% con almeno 10 sessioni.
- Eventi: `placement_completed`, `session_completed`, `exercise_submitted` (esito), `hint_requested`, `exam_started`, `exam_passed`.
- Eventi del binario «Python per l'AI» (Decisions 8, #21), solo id, conteggi ed esiti, con un contratto stretto in `packages/contracts/src/events.ts` che rifiuta ogni proprietà non prevista:
  - `track_opened`: una volta per studente, quando apre il ramo, cioè la prima lezione AI che apre (dalla schermata d'apertura, da Percorso o da Oggi).
  - `ai_lesson_completed`: alla prima conclusione di ogni lezione o progetto del ramo (modulo, posizione, durata).
  - `ai_project_started`, `ai_project_submitted` (esito, test, chiamate al modello, costo in centesimi) e `ai_exam_passed`: contratto pronto, li registra l'esame AI (#20).

## Non-goals

- Voce in tempo reale nell'MVP.
- Generazione di item a runtime per test ed esami.
- Certificazioni ufficiali: il livello è una stima.
- Classi, organizzazioni, linguaggi diversi da Python.
- Stripe live finché non si apre a utenti esterni.

## Technical constraints

- Monorepo turborepo + pnpm, una app `apps/web` (Next.js 16, React 19, App Router), Node 24, TypeScript, Biome, Vitest, Playwright; confini tra pacchetti imposti da `boundaries.json` in CI.
- Pacchetti di logica puri (niente database né modelli); `services` è l'unica porta del dominio.
- Neon in regione UE (Francoforte) con branch dev separato; Drizzle; RLS con `withUser`; migrazioni solo additive; test su PGlite. Tabelle nuove: `code_submissions`, eventualmente `learner_snippets`.
- Better Auth senza password, plugin admin, registrazione solo su invito, `ADMIN_EMAILS`; ruolo nuovo `author`.
- Agente eve dentro `apps/web/agent`, `defaultTools: false`, un file per tool.
- UI composta solo dal registry `@ui-agent` (ui-sdk); componenti nuovi nel kit: editor di codice (CodeMirror 6), pannello output e test, visualizzatore di traceback, diff con la soluzione.
- next-intl con inglese (default) e italiano dal primo giorno; lingua dell'interfaccia separata da quella dei contenuti (il codice resta in inglese).
- Sandbox: test di timeout, memoria, rete chiusa e codice malevolo (`while True`, `import os; os.system`); eval che esegue la soluzione di riferimento di ogni item contro i suoi test: in CI sul curriculum finto, sul contenuto vero alla pubblicazione (Decisions 9). Il progetto finale AI apre solo il varco verso l'endpoint di PyLab (Decisions 8), con un test che ogni altro host resta irraggiungibile.
- Coverage e CI con le stesse soglie di Fluently; deploy su Vercel in fra1 con runbook e smoke test.

## Decisions (14 dicembre 2026)

1. **Beta su invito.** La prima versione è per Luca e qualche collega invitato; registrazione solo su invito (`SIGNUP_MODE=invite`, `ADMIN_EMAILS`). Stripe live, piano Vercel Pro e rilettura legale restano fuori finché non si apre al pubblico.
2. **Sandbox server: sandbox di Vercel/eve** in fra1, rete deny-all, dietro la porta `packages/sandbox`. Limiti iniziali: 5 secondi e 128 MB per esecuzione, da tarare. Unica eccezione (approvata da Luca il 15 dicembre 2026): nel progetto finale del binario AI la sandbox raggiunge un solo host, l'endpoint di PyLab che inoltra le richieste al modello (Decisions 8); verso ogni altro host resta deny-all.
3. **Prezzi nascosti.** Nessuna pagina di prezzi, checkout o abbonamento visibile in beta. Chi si registra con un invito riceve subito un diritto gratuito ("beta") che sblocca tutto; il pacchetto `billing` resta nel codice con `PAYMENTS_PROVIDER=none` e la UI di abbonamento dietro un flag spento. I prezzi si decidono quando si apre al pubblico.
4. **Bande e soglie d'esame** come proposte sopra (P1 10–25, P2 26–42, P3 43–58, P4 59–75, P5 76–90; scrittura 3 esercizi su 4 in P1–P3, 2 su 3 più progetto finale in P4–P5), da tarare con i primi dati.
5. **Repository GitHub pubblico `lukedj78/pylab`**, con la cartella `~/projects/pylab` come clone locale. Serve per CI (GitHub Actions su runner ubuntu, gratuiti sui repository pubblici) e deploy. Dal 15 dicembre 2026 è un repository nuovo con la storia ripulita da soluzioni, test nascosti ed esami (scelta di Luca); il vecchio, con tutta la storia, le PR e le issue chiuse, resta privato come `lukedj78/pylab-private`.
6. **Chi decide l'esito della pratica (#50, scelta B; rivista il 15 dicembre 2026, #6).** Nella pratica il browser (Pyodide) fa solo un'anteprima istantanea dei test visibili. Un test visibile fallito decide da solo (falsificare un fallimento danneggia solo chi lo fa e non costa una sandbox). Quando tutti i test visibili passano, il server riesegue **sempre** tutti i test nella sandbox e solo quell'esecuzione registra l'esercizio come risolto: nessun esito del browser conta come "risolto", quindi nessun risultato si può truccare dagli strumenti del browser. Ogni consegna registra il runner (`browser` per i soli fallimenti, `server` per ogni "giusto"); il repository non salva mai come superata una consegna `browser`. Gli esiti `browser` con "superato" registrati prima di questa regola restano nello storico (riepiloghi della settimana) ma non risolvono più un esercizio e, come prima, non contano per l'esame; un vincolo del database vieta nuove righe del genere: la prontezza all'esame legge solo esiti verificati dal server (risposte chiuse, esecuzioni nella sandbox server, `getExamEvidence` in `services`), e l'esame stesso riesegue tutto sul server con test nascosti. Il costo è una sandbox per ogni "giusto": vale il tetto giornaliero `server_run` (200 per persona) e un contatore mensile delle sandbox create (pratica, test d'ingresso, esami) con avviso agli admin all'80% del limite di Vercel Hobby (5.000 al mese), sulla pagina Spesa AI.
7. **Pratica offline (#54; rivista il 15 dicembre 2026, #6).** Senza rete, "Verifica" gira lo stesso nel browser per gli esercizi senza test nascosti: l'anteprima si vede subito e la consegna resta in coda in questo browser. Quando torna la rete, un fallimento si registra com'è, mentre un'anteprima tutta verde viene riesaminata dal server (decisione 6) e solo allora l'esercizio risulta risolto. Gli esercizi con test nascosti, passare al passo successivo e il tutor aspettano la rete.

6. **Gamification sobria** (approvata da Luca il 14 dicembre 2026). Tavole G1–G5 nel canvas, issue #69–#73 nello Sprint 3.
   - *Mappa del livello*: su Oggi la barra dei moduli diventa un percorso a tappe (fatto, in corso, prossime, esame), con lo stesso schema nella pagina Percorso.
   - *Traguardi*: 12 nel pacchetto iniziale in tre gruppi (Imparare: Primo programma, Prima lezione, Primo modulo, Livello; Metodo: Al primo colpo, Errore corretto, Da solo, Memoria in forma; Costanza: Tre sessioni, Dieci sessioni, Settimana piena, 4 settimane di fila). Si calcolano con regole pure in `progress-policy`, si salvano in una tabella additiva `learner_milestones` (utente, chiave, data). Sono tutti sempre visibili, nessuno è bloccato; quelli non ancora ottenuti dicono come ottenerli. Tre e dieci sessioni coincidono con le soglie D7 e D30 della misura.
   - *Movimento*: spunte dei test che si disegnano una dopo l'altra, avanzamento che si riempie, toast del traguardo; da 120 a 300 ms, solo opacità, transform e tratto SVG, nessun movimento con `prefers-reduced-motion`.
   - *Fine modulo* (mini-progetto compreso): schermata con il modulo in un colpo d'occhio, «Ora sai fare» (gli obiettivi del curriculum), l'eventuale traguardo e il percorso aggiornato. Il passaggio di banda resta E3 (#30).
   - *Costi*: nessuna chiamata AI, nessuna dipendenza nuova, una tabella additiva.
   - *Non si fa*: punti esperienza, classifiche, serie giornaliere che si azzerano, sfide, suoni, coriandoli, mascotte, notifiche di richiamo.

8. **Binario «Python per l'AI»** (approvato da Luca il 15 dicembre 2026). Tavole N1–N4 nel canvas (pagina N), Oggi opzione B.
   - *Obiettivo*: imparare Python e poi usarlo per creare e gestire sistemi con intelligenza artificiale. Il binario non sostituisce P4 e P5: li affianca.
   - *Struttura*: un secondo binario che si stacca da P3 (grafo in stile GitHub: linea principale Python, ramo AI). Si apre solo dopo l'esame P3; prima è visibile ma chiuso, con scritto cosa manca. Si possono seguire tutti e due: l'obiettivo della settimana e il ripasso valgono per entrambi.
   - *Moduli*: A1 Lavorare con i dati; A2 Parlare con un modello dal codice (richieste, risposte strutturate, costo); A3 Strumenti e documenti (tool use, RAG semplice); A4 Un piccolo agente e come verificarlo; A5 Addestrare un modello semplice (facoltativo). Poi l'esame AI con progetto finale.
   - *Lezioni ed esercizi*: lezioni da 10 minuti come in Python; correzione sempre decisa dai test. Negli esercizi il modello AI è simulato (risposte fisse e registrate): costo zero, esito riproducibile.
   - *Progetto finale*: usa un modello vero, con tetto di spesa di 1 € per studente per tentativo, configurabile dall'admin. Se il servizio non risponde la pagina lo dice e si riprova, mai un esito inventato.
   - *Varco unico della sandbox* (approvato da Luca il 15 dicembre 2026, #235): il codice del progetto finale gira nella sandbox server, che può raggiungere solo un endpoint di PyLab. L'endpoint tiene la chiave del fornitore (che non entra mai nella sandbox), accetta un token valido per un solo tentativo, applica il tetto prenotando il costo massimo di ogni chiamata prima di inoltrarla e scrive una riga `[ai-spend]` per chiamata. Scartata l'alternativa di usare il modello simulato anche nel progetto finale: più sicura, ma lo studente non proverebbe mai un modello vero.
   - *Oggi*: identico a prima; dopo P3 compare sotto «Continua la lezione» una carta compatta «Continua AI». La mappa del ramo sta in Percorso (opzioni scartate: nuova Oggi a due carte, schede Python/AI).
   - *Costi*: una tabella additiva per il progresso del binario e una impostazione admin per il tetto; nessuna dipendenza nuova fino al progetto finale.

9. **Contenuti fuori dal repository** (piano «Contenuti nel database e correzione sul server», approvato da Luca il 15 dicembre 2026; #207, #210). Lezioni, esercizi, soluzioni, test nascosti, esami e test d'ingresso stanno solo nel database: `content_entries` per la parte mostrabile, `content_keys` per quella segreta, che le pagine non leggono mai. Il repository tiene tipi, schemi, loader e un piccolo curriculum finto, su cui girano test, eval ed e2e. Chi scrive contenuti lavora su un export (`content:export`) fuori dal repository e pubblica con `content:import --republish`, finché non c'è la console degli autori; i controlli sui contenuti veri girano su quell'export (`PYLAB_CONTENT_FILE`) e, con #208, alla pubblicazione e ogni notte sul server.

## Open questions

- Quale modello e quale fornitore per il progetto finale AI, e come tenere le risposte simulate allineate ai modelli veri.
- Limiti definitivi della sandbox (tempo, memoria, esecuzioni al giorno per persona).
- Taratura delle bande e delle soglie d'esame dopo i primi utenti.
- Prezzi e piani quando si apre al pubblico.
- Elenco e nomi dei traguardi dopo i primi utenti: cosa premiano davvero, cosa ignorano.
