# Contenuti nel database

Da #207 il curriculum (obiettivi, errori, lezioni, esercizi, soluzioni, esami, test di posizionamento) si legge dal
database, non dal repository. Le pagine, il server e gli agenti leggono la **release pubblicata più recente**; la parte
segreta (soluzioni, test nascosti, risposta giusta e motivazione) sta in `content_keys` e non esce mai dal server.

Dal passo 6 (#210) **nessun contenuto vero sta nel repository**: niente lezioni, soluzioni, test nascosti, esami o test
d'ingresso, nemmeno in un test o in un commento. Il repository tiene tipi, schemi, loader e il curriculum finto di
`@pylab/curriculum/testing`. Il contenuto vero passa da un **file di export** (JSON), che resta fuori dal repository
(nella cartella condivisa del progetto, mai in git) finché non arriva la console degli autori.

## Come funziona

- `content_entries` (parte pubblica, versioni, stato bozza/pubblicata/ritirata), `content_keys` (parte segreta, la
  legge solo il ruolo `content_reader`, mai l'app), `content_releases` (un numero per ogni pubblicazione).
- Una versione pubblicata non cambia mai (lo impongono i trigger). Una correzione è una versione nuova.
- Il server tiene il curriculum in memoria e controlla ogni 30 secondi se c'è una release nuova
  (`createContentLoader`, `loadCurriculum` in `@pylab/services`). Un deploy non serve per cambiare un contenuto.
- Esami e invii di codice salvano la versione dell'esercizio e della prova che hanno usato (`item_version`,
  `form_content_version`): la correzione di un tentativo in corso su una release vecchia è il lavoro di #208.

## Comandi (sviluppo, poi produzione)

Serve la connessione **del proprietario** del database (`DATABASE_URL`, la stessa delle migrazioni): chi scrive
contenuti non è il ruolo dell'app. Le migrazioni devono essere già applicate (tabelle `content_*`, migrazione 0012).

```sh
export DATABASE_URL=postgres://…            # proprietario; prima lo sviluppo, poi la produzione
pnpm --filter @pylab/services content:export /percorso/contenuti.json              # la release pubblicata, in un file
pnpm --filter @pylab/services content:import /percorso/contenuti.json --dry-run    # controlla e dice cosa scriverebbe
pnpm --filter @pylab/services content:import /percorso/contenuti.json --republish  # pubblica ciò che è cambiato
pnpm --filter @pylab/services content:compare /percorso/contenuti.json             # exit 0: database identico al file
```

- `import` valida tutto con gli stessi controlli dell'app (schemi e riferimenti) **prima** di scrivere, anche sull'insieme
  che risulterebbe da una `--republish`. Poi lancia i **controlli dei contenuti** (#7, `checkContent`) sulla release che
  scriverebbe: soluzioni di riferimento contro i test, codice di partenza che fallisce, output previsti, esempi delle
  lezioni, percorso lineare. Girano con il `python3` della macchina, senza sandbox (è codice nostro). Un solo problema e
  l'import si ferma (`refused`, exit 1) senza scrivere niente, con id e controllo di ogni problema.
- Su un database vuoto `import` scrive la release 1, tutto o niente, in una sola transazione.
- Ripetuto con lo stesso contenuto non fa niente (`up_to_date`). Con contenuto diverso si ferma (`differs`, exit 1):
  si procede solo con `--republish`, che pubblica una release nuova con la versione successiva di ciò che è cambiato.
- `compare` stampa i conteggi per tipo e ogni differenza; esce con 1 se il database non è identico al file.
- Il confronto riordina i test di un esercizio (visibili prima, poi nascosti), come fa il database.

## Cambiare un contenuto (finché non c'è la console degli autori)

1. `content:export` della produzione in un file fuori dal repository.
2. Modifica del file (un id riscritto prende un id nuovo; una versione pubblicata non cambia mai).
3. I controlli sui contenuti veri, sul file (quelli sui programmi li rifà anche `import`, al passo 4):
   `PYLAB_CONTENT_FILE=/percorso/contenuti.json pnpm --filter @pylab/curriculum test` e
   `PYLAB_CONTENT_FILE=/percorso/contenuti.json pnpm items:eval` (soluzioni contro i test su entrambi i runner, percorso
   lineare, forma di esami e test d'ingresso). Senza la variabile girano sul curriculum finto, come in CI.
4. `content:import … --dry-run`, poi `--republish`, poi `content:compare`.

## Controllare la release pubblicata

Nell'admin, **Esercizi → Controlla tutto** (autori e admin) lancia gli stessi controlli sulla release pubblicata, esami e
test d'ingresso compresi, e mostra ogni problema per id e controllo. Su Vercel le esecuzioni vanno alla funzione Python
del deploy (`apps/web/api/trusted_python.py`): l'app Node non ha Python. La funzione accetta solo richieste firmate dal
server dello stesso deploy (chiave derivata da `BETTER_AUTH_SECRET`, che non esce mai dal server, e legata a
`VERCEL_DEPLOYMENT_ID`: una preview o un deploy vecchio non possono firmare). Esegue soltanto gli script del runner
fidato (`harness.py`, `scan.py`, `example.py`) in una cartella temporanea, con l'ambiente svuotato e l'audit hook
dell'harness. Una preview chiama la funzione sul proprio URL (serve il «Protection Bypass for Automation» di Vercel, se
la Deployment Protection è attiva); durante il passaggio a un deploy nuovo un controllo lungo può fallire: si rilancia.
Senza microVM a proteggere il deploy è la firma, non la cartella: per questo ci passa solo codice scritto
da noi. Nessuna sandbox, nessun costo, nessuna quota di chi studia toccata. Il codice di chi studia va sempre nella
sandbox.

## Il binario «Python per l'AI»

I moduli A1–A5 (#12) sono entry `module` di banda P3 con `track: "ai"`; nell'export stanno in `aiModules`, accanto a
`modules` (un export senza `aiModules` vale come nessun modulo AI). Ogni modulo AI ha il suo piano (lezioni previste,
progetto e obiettivi coperti) e le lezioni pubblicate finora: un modulo senza lezioni è «in preparazione». Le lezioni
e gli item AI sono entry `lesson` e `item` come quelle Python (`a1-l1`, `ex-a1-01`) e non entrano mai in un percorso
Python.

## Test ed e2e

I test unitari e gli e2e **non** usano il curriculum vero: usano quello finto di `@pylab/curriculum/testing`
(`fakeCurriculum()`), caricato nel database di prova come se fosse un import (`seedFakeContent` nei test dei servizi,
`E2E_CONTENT_SEED` per il server e2e). Così un contenuto che cambia non rompe i test, e i test non dipendono dai testi
veri. I controlli sui contenuti (`packages/curriculum/test`, `pnpm items:eval`) leggono il contenuto vero solo quando
`PYLAB_CONTENT_FILE` nomina un export; le regole sulla forma esatta del curriculum vero (moduli di 4–6 lezioni, tre
versioni per esame…) girano solo in quel caso.

## Regola per chi scrive codice

Un servizio o una pagina non importano più `MODULES`, `ITEMS`, `getItem`, `examForm`… da `@pylab/curriculum`: chiedono
il curriculum a `loadCurriculum()` e lo passano ai pacchetti di dominio come primo parametro. Quelle costanti non
esistono più: il contenuto vero non è nel codice.
