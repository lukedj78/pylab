# PyLab — curriculum

Fonte dei dati: `packages/curriculum` (`@pylab/curriculum`). Questo file riassume la struttura e le bande P1 e P3; i testi
degli item non compaiono qui né in messaggi, commit o PR (regola dell'item bank, vedi in fondo).

## Struttura

Livello (banda P1–P5) → moduli di 4–6 lezioni chiusi da un mini-progetto → lezioni di circa 10 minuti → ripasso →
esame. Ogni lezione ha quattro passi:

1. **Scopri**: una spiegazione breve (al massimo 80 parole) e un esempio eseguibile.
2. **Prova**: tre item, dal più facile al più difficile.
3. **Verifica**: uno o due item, di un tipo diverso da quelli della prova quando possibile.
4. **Fatto**: una cosa da ricordare, che diventa anche la carta di ripasso della lezione.

Il percorso è lineare: ogni lezione dichiara i costrutti che introduce (`introduces`) e nessun item usa un costrutto
prima della sua lezione. Lo controlla un test che analizza il codice con `ast` di Python.

## Convenzioni di esecuzione (valgono anche per la sandbox)

- `input("domanda")` non scrive la domanda su stdout: lo studente può scrivere i prompt senza rompere i test.
- L'output si confronta ignorando solo gli spazi a fine riga e le righe vuote finali (`normalizeOutput`).
- Un test di un item di codice è `stdin` → `stdout` atteso; i test `hidden` non arrivano mai al browser.
- Limiti usati dall'eval: 5 secondi e 1 MB di output per esecuzione.
- **Dove gira la pratica (runner).** Di norma nel browser (Pyodide). Pyodide non esegue `asyncio.run` né i thread,
  quindi un item o l'esempio di una lezione che importa `asyncio`, `threading` o `concurrent.futures` dichiara
  `runner: "server"`: «Esegui» e «Verifica» vanno alla sandbox server (la consegna è registrata `server` e conta nel
  tetto giornaliero `server_run`), l'eval lo esegue solo sul runner server e senza rete la pagina aspetta (X4). Lo
  controlla un test con `ast` (`test/runner.test.ts`). Sul server il programma aspetta i thread non daemon come Python
  a fine programma (i thread daemon no: gli item non li usano) e un thread che non finisce si ferma al limite di 5
  secondi. Esami e test d'ingresso girano sempre sul server.

## Banda P1 · Fondamenti (10–25)

| Id | So fare | Evidenza |
|---|---|---|
| P1.BAS.1 | Scrivere un programma che stampa testo e numeri su righe diverse, e prevedere cosa mostra print quando riceve più valori. | ≥ 70 % on closed items, 1 program solved |
| P1.BAS.2 | Creare e aggiornare variabili con nomi validi, e dire il valore di ogni variabile dopo una serie di assegnazioni. | ≥ 70 % on closed items, 1 fix solved |
| P1.TYP.1 | Fare calcoli con numeri interi e decimali usando + - * / // % **, e prevedere quando il risultato è un float. | ≥ 70 % on closed items, 1 program solved |
| P1.TYP.2 | Comporre testo da stringhe e variabili con + e con le f-string, ripeterlo con * e contarne i caratteri con len. | ≥ 70 % on closed items, 1 program solved |
| P1.TYP.3 | Leggere i valori scritti dall'utente con input, convertirli con int, float o str, e spiegare perché "3" + "4" dà "34". | 1 program and 1 fix solved, ≥ 70 % on closed items |
| P1.CND.1 | Scrivere confronti con == != < > <= >=, distinguere = da ==, e prevedere se un confronto è True o False. | ≥ 70 % on closed items, 1 line completed |
| P1.CND.2 | Scegliere tra due o più casi con if, elif ed else, mettendo le condizioni nell'ordine giusto. | 2 programs and 1 fix solved, ≥ 70 % on closed items |
| P1.CND.3 | Combinare condizioni con and, or e not, e capire quale serve per una regola. | 1 program and 1 fix solved |
| P1.DBG.1 | Leggere un traceback partendo dal fondo (tipo di errore, messaggio, riga) e correggere gli errori più comuni dei principianti: SyntaxError, IndentationError, NameError, TypeError, ValueError. | 2 fixes solved, ≥ 70 % on closed items |
| P1.LOP.1 | Ripetere codice un numero preciso di volte con for e range (inizio, fine, passo), e dire quante volte gira un ciclo. | 2 code items solved, ≥ 70 % on closed items |
| P1.LOP.2 | Ripetere codice finché una condizione cambia con while, e fare in modo che il ciclo finisca. | 1 program and 1 fix solved |
| P1.LOP.3 | Contare, sommare o trovare il valore più grande in un ciclo con una variabile preparata prima. | 2 programs and 1 fix solved |
| P1.LOP.4 | Scorrere i caratteri di una stringa con for, e fermare o saltare un giro con break e continue. | 2 code items solved, ≥ 70 % on closed items |

**p1-m1 · Primi passi** (First steps): Stampare, salvare valori nelle variabili, fare calcoli con numeri e testo, leggere ciò che scrive l'utente.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p1-m1-l1 | Il tuo primo programma | 8 | P1.BAS.1 | arithmetic |
| p1-m1-l2 | Le variabili | 9 | P1.BAS.2 | — |
| p1-m1-l3 | I numeri | 10 | P1.TYP.1 | — |
| p1-m1-l4 | Il testo | 10 | P1.TYP.2 | f_string, len |
| p1-m1-l5 | Leggere ciò che scrive l'utente | 10 | P1.TYP.3 | input, conversion |
| p1-m1-project | Progetto: lo scontrino | 15 | P1.BAS.1, P1.BAS.2, P1.TYP.1, P1.TYP.2, P1.TYP.3 | — |

**p1-m2 · Decisioni** (Decisions): Confrontare valori, scegliere tra più casi con if, elif ed else, combinare condizioni, e leggere gli errori di Python.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p1-m2-l1 | Vero o falso | 9 | P1.CND.1 | comparison |
| p1-m2-l2 | if ed else | 10 | P1.CND.2 | if |
| p1-m2-l3 | Più di due casi | 10 | P1.CND.2 | elif |
| p1-m2-l4 | Combinare le condizioni | 10 | P1.CND.3 | bool_op |
| p1-m2-l5 | Leggere un messaggio d'errore | 9 | P1.DBG.1 | — |
| p1-m2-project | Progetto: il biglietto del cinema | 15 | P1.CND.1, P1.CND.2, P1.CND.3 | — |

**p1-m3 · Ripetere** (Loops): Ripetere con for e while, contare e sommare, scorrere il testo, fermarsi e saltare con break e continue.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p1-m3-l1 | for e range | 10 | P1.LOP.1 | for, range |
| p1-m3-l2 | Ripetere finché: while | 10 | P1.LOP.2 | while |
| p1-m3-l3 | Contare e sommare | 10 | P1.LOP.3 | augmented_assignment |
| p1-m3-l4 | Il testo, break e continue | 10 | P1.LOP.4 | membership, break, continue |
| p1-m3-project | Progetto: indovina il numero | 15 | P1.LOP.2, P1.CND.2, P1.TYP.2 | — |

## Banda P3 · Intermedio (43–58)

Comprehension, eccezioni, moduli e libreria standard, classi, test. Gli id degli obiettivi seguono le aree del test d'ingresso (CMP, EXC, MOD, CLS) più TST per i test. «Moduli» vuol dire importare dalla libreria standard (`math`, `random` con seme fisso, `collections`) e `if __name__ == "__main__"`: niente programmi su più file. «Test» vuol dire `assert` e piccole funzioni di test, corrette dai nostri test sul comportamento, senza pytest.

| Id | So fare | Evidenza |
|---|---|---|
| P3.CMP.1 | Costruire una nuova lista a partire da un'altra in una riga sola con una list comprehension, con e senza un if per tenere solo alcuni elementi. | ≥ 70 % on closed items, 2 programs solved, 1 fix solved |
| P3.CMP.2 | Costruire dizionari e insiemi con le comprehension, e usarli per contare, cercare e togliere i doppioni. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P3.CMP.3 | Ordinare, e scegliere il più piccolo o il più grande, con una regola tua usando key= e una lambda. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P3.EXC.1 | Catturare le eccezioni specifiche che un pezzo di codice può sollevare, nell'ordine giusto, e leggere l'errore con except … as. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P3.EXC.2 | Usare else per ciò che gira solo se niente è fallito e finally per ciò che deve girare sempre. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P3.EXC.3 | Sollevare un'eccezione con raise quando un valore non è accettabile, e catturarla, da sola o insieme ad altre in una tupla, dove il programma può decidere cosa fare. | ≥ 70 % on closed items, 2 programs solved, 1 fix solved |
| P3.MOD.1 | Usare il codice di un modulo della libreria standard con import e from … import, come math e random con un seme fisso. | ≥ 70 % on closed items, 2 programs solved, 2 fixes solved |
| P3.MOD.2 | Contare e raggruppare dati con Counter e defaultdict del modulo collections. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P3.MOD.3 | Organizzare un programma in funzioni e farlo partire da una funzione main dietro if __name__ == "__main__". | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P3.CLS.1 | Definire una classe con __init__ e creare oggetti che tengono ciascuno i propri attributi. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P3.CLS.2 | Scrivere metodi che leggono e cambiano gli attributi di un oggetto tramite self. | ≥ 70 % on closed items, 2 programs solved, 1 fix solved |
| P3.CLS.3 | Dare agli oggetti un testo leggibile con __str__ e un significato per == con __eq__. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P3.CLS.4 | Tenere oggetti in liste e dizionari, e far lavorare insieme gli oggetti facendo in modo che si contengano o si ricevano a vicenda. | ≥ 70 % on closed items, 2 programs solved, 1 fix solved |
| P3.CLS.5 | Costruire una classe sopra un'altra con l'ereditarietà, cambiare un metodo nella figlia, e definire una classe di eccezione tua. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P3.TST.1 | Controllare un risultato con assert, e leggere un AssertionError e il suo messaggio. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P3.TST.2 | Scrivere piccole funzioni di test che controllano una funzione su valori normali, su valori limite e sugli errori che deve sollevare. | ≥ 70 % on closed items, 2 programs solved, 1 fix solved |
| P3.TST.3 | Trovare un bug con un test che fallisce, correggere il codice e rieseguire i test. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |

**p3-m1 · Le comprehension** (Comprehensions): Costruire liste, dizionari e insiemi in una riga leggibile, e ordinare con una regola tua.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p3-m1-l1 | Una lista in una riga | 10 | P3.CMP.1 | list_comp |
| p3-m1-l2 | Tenere solo alcuni elementi | 10 | P3.CMP.1 | comp_filter |
| p3-m1-l3 | Dizionari e insiemi in una riga | 10 | P3.CMP.2 | dict_comp, set_comp |
| p3-m1-l4 | Ordinare con una chiave | 10 | P3.CMP.3 | lambda |
| p3-m1-project | Progetto: il rapporto sulle parole | 15 | P3.CMP.1, P3.CMP.2, P3.CMP.3 | — |

**p3-m2 · Le eccezioni** (Exceptions): Catturare gli errori giusti nell'ordine giusto, fare sempre la pulizia, e sollevare errori tuoi.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p3-m2-l1 | Leggere un'eccezione | 10 | P3.EXC.1 | except_as |
| p3-m2-l2 | else e finally | 10 | P3.EXC.2 | try_else, finally |
| p3-m2-l3 | Sollevare errori tuoi | 10 | P3.EXC.3 | raise |
| p3-m2-l4 | Lasciar viaggiare gli errori | 10 | P3.EXC.3 | except_tuple |
| p3-m2-project | Progetto: la calcolatrice sicura | 15 | P3.EXC.1, P3.EXC.2, P3.EXC.3 | — |

**p3-m3 · Moduli e libreria standard** (Modules and the standard library): Usare il codice che Python ha già, e dare a un programma una forma con un solo punto di partenza.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p3-m3-l1 | import e math | 10 | P3.MOD.1 | import |
| p3-m3-l2 | from … import, e random con un seme | 10 | P3.MOD.1 | from_import |
| p3-m3-l3 | Counter e defaultdict | 10 | P3.MOD.2 | — |
| p3-m3-l4 | Un programma con una funzione main | 10 | P3.MOD.3 | main_guard |
| p3-m3-project | Progetto: il conteggio dei voti | 15 | P3.MOD.1, P3.MOD.2, P3.MOD.3 | — |

**p3-m4 · Le classi** (Classes): Raccogliere i dati e il codice che li usa in oggetti, e costruire una classe sopra un'altra.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p3-m4-l1 | La tua prima classe | 10 | P3.CLS.1 | class, init |
| p3-m4-l2 | I metodi | 10 | P3.CLS.2 | method |
| p3-m4-l3 | Stampare e confrontare gli oggetti | 10 | P3.CLS.3 | dunder |
| p3-m4-l4 | Oggetti che lavorano insieme | 10 | P3.CLS.4 | — |
| p3-m4-l5 | L'ereditarietà | 10 | P3.CLS.5 | inherit |
| p3-m4-project | Progetto: il registro di classe | 15 | P3.CLS.1, P3.CLS.2, P3.CLS.3, P3.CLS.4, P3.CLS.5 | — |

**p3-m5 · I test** (Tests): Controllare che il codice faccia ciò che pensi con assert, e scrivere piccoli test che scoprono i bug.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p3-m5-l1 | Controllare con assert | 10 | P3.TST.1 | assert |
| p3-m5-l2 | Funzioni di test | 10 | P3.TST.2 | — |
| p3-m5-l3 | Casi limite ed errori attesi | 10 | P3.TST.2 | — |
| p3-m5-l4 | Test che trovano bug | 10 | P3.TST.3 | — |
| p3-m5-project | Progetto: una funzione e i suoi test | 15 | P3.TST.1, P3.TST.2, P3.TST.3 | — |

## Item bank

- Id permanenti `<tipo>-p<banda>-<nn>` (`mc`, `out`, `fill`, `ex`, `bug`; `-p1-`, `-p2-`, `-p3-`), numerati senza buchi per tipo. Un item riscritto
  prende un id nuovo e il vecchio si toglie; un id non si riusa mai.
- Ogni lotto inizia con `// Lot <n> (<yyyy-mm>)`.
- Messaggi, commit e PR riportano solo numeri: `pnpm --filter @pylab/curriculum items:report`.
- L'eval (`test/items-run.test.ts`) esegue a ogni PR: soluzione di riferimento contro tutti i test, codice di partenza
  che fallisce almeno un test, output previsti confrontati con l'output reale, esempi delle lezioni, progressione
  lineare dei costrutti. Le correzioni dei `fix_bug` toccano al massimo quattro righe.
- Le risposte chiuse sono distribuite sulle quattro posizioni (al massimo il 40 % in una) e la risposta giusta non è
  quasi mai l'opzione più lunga.
