# PyLab — curriculum

Fonte dei dati: il database (release pubblicate, `docs/content.md`); `packages/curriculum` (`@pylab/curriculum`) tiene
solo tipi, schemi, loader e un curriculum finto per i test (#210). Questo file riassume la struttura e le bande P1, P3,
P4 e P5; i testi degli item non compaiono qui né in messaggi, commit o PR (regola dell'item bank, vedi in fondo).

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

## Banda P4 · Avanzato (59–75)

Generatori, decoratori, typing, context manager, async di base. Gli id degli obiettivi seguono le aree del test d'ingresso (GEN, DEC, TYP, CTX, ASY). «Typing» vuol dire annotazioni, `list[int]`, `X | None`, `dataclass`, `TypedDict` e `Protocol`, senza mypy: l'esercizio chiede le annotazioni con `requires` sul codice del learner e i test controllano il comportamento. «Context manager» vuol dire file e oggetti propri (`__enter__`/`__exit__`, `contextlib.contextmanager`, `suppress`), niente rete. «Async di base» vuol dire `async`/`await`, `asyncio.run`, `gather`, `create_task`, `wait_for`: ogni item e ogni esempio del modulo 5 dichiara `runner: "server"` (vedi sopra) e le attese durano frazioni di secondo, con ritardi ben distanziati, così l'output non dipende dal carico della macchina.

| Id | So fare | Evidenza |
|---|---|---|
| P4.GEN.1 | Scrivere una funzione generatore con yield, leggerne i valori con for e next(), e spiegare che si ferma a ogni yield e ricorda a che punto era. | ≥ 70 % on closed items, 2 programs solved, 2 fixes solved |
| P4.GEN.2 | Usare una generator expression al posto di una lista quando basta un solo passaggio, con sum, any, max o un ciclo for, e sapere che un generatore si legge una volta sola. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P4.GEN.3 | Concatenare generatori in una catena, ognuno legge da quello precedente, e passare i valori di un altro generatore con yield from. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P4.DEC.1 | Passare una funzione a un'altra funzione, restituire una funzione da una funzione, e scrivere una closure che ricorda un valore della funzione che la contiene. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P4.DEC.2 | Scrivere un decoratore che avvolge una funzione con *args e **kwargs, restituisce il risultato della funzione e ne conserva il nome con functools.wraps, e applicarlo con @. | ≥ 70 % on closed items, 2 programs solved, 2 fixes solved |
| P4.DEC.3 | Scrivere un decoratore che prende argomenti, con una funzione in più attorno, e metterne due uno sopra l'altro sapendo quale gira per primo. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P4.TYP.1 | Annotare i parametri e il valore restituito di una funzione, e le variabili, con i tipi predefiniti, e dire che Python non controlla le annotazioni mentre gira. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P4.TYP.2 | Descrivere collezioni e valori mancanti con list[int], dict[str, int], tuple e X \| None, e gestire il caso None prima di usare il valore. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P4.TYP.3 | Definire una dataclass con campi tipizzati e valori predefiniti, e usare l'__init__, il __repr__ e l'== che scrive al posto tuo. | ≥ 70 % on closed items, 2 programs solved, 1 fix solved |
| P4.TYP.4 | Descrivere la forma di un dizionario con un TypedDict e quella di un oggetto con un Protocol, e spiegare che va bene qualsiasi oggetto con i metodi giusti. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P4.CTX.1 | Scrivere una classe con __enter__ e __exit__ in modo che with prepari qualcosa, ti dia un valore con as, e pulisca sempre alla fine del blocco. | ≥ 70 % on closed items, 2 programs solved, 2 fixes solved |
| P4.CTX.2 | Decidere in __exit__ cosa succede a un errore sollevato nel blocco: lasciarlo proseguire, oppure restituire True per assorbirlo, dopo che la pulizia è stata fatta. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P4.CTX.3 | Scrivere un context manager come generatore con @contextmanager, con try e finally attorno allo yield, e usare contextlib.suppress per ignorare un tipo di errore. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P4.ASY.1 | Scrivere una coroutine con async def, aspettarne il risultato con await, far partire il programma con asyncio.run, e spiegare che chiamare una coroutine senza await non la esegue. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P4.ASY.2 | Eseguire più coroutine nello stesso momento con asyncio.gather, avere i risultati nell'ordine in cui sono stati dati, e dire perché l'attesa totale è la più lunga, non la somma. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P4.ASY.3 | Far partire un lavoro in secondo piano con asyncio.create_task, smettere di aspettare con asyncio.wait_for, e raccogliere gli errori di più coroutine con gather(return_exceptions=True). | ≥ 70 % on closed items, 2 programs solved, 2 fixes solved |

**p4-m1 · I generatori** (Generators): Scrivere funzioni che danno i valori uno alla volta, leggerli solo quando servono, e concatenarli in catene.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p4-m1-l1 | Una funzione che si ferma | 10 | P4.GEN.1 | yield |
| p4-m1-l2 | next() e la memoria di un generatore | 10 | P4.GEN.1 | — |
| p4-m1-l3 | Le generator expression | 10 | P4.GEN.2 | genexp |
| p4-m1-l4 | Catene di generatori | 10 | P4.GEN.3 | yield_from |
| p4-m1-project | Progetto: la catena del registro | 15 | P4.GEN.1, P4.GEN.2, P4.GEN.3 | — |

**p4-m2 · I decoratori** (Decorators): Trattare le funzioni come valori, ricordare cose con le closure, e avvolgere una funzione con @ per aggiungere comportamento senza toccarla.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p4-m2-l1 | Le funzioni sono valori | 10 | P4.DEC.1 | — |
| p4-m2-l2 | Il tuo primo decoratore | 10 | P4.DEC.2 | decorator |
| p4-m2-l3 | Argomenti, risultati e wraps | 10 | P4.DEC.2 | star_args |
| p4-m2-l4 | Decoratori con argomenti | 10 | P4.DEC.3 | — |
| p4-m2-project | Progetto: il limite di chiamate | 15 | P4.DEC.1, P4.DEC.2, P4.DEC.3 | — |

**p4-m3 · Il typing** (Typing): Dire che tipo di valori una funzione prende e dà, descrivere collezioni, valori mancanti e forme, e lasciare che le dataclass scrivano il codice noioso.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p4-m3-l1 | Le annotazioni | 10 | P4.TYP.1 | annotation |
| p4-m3-l2 | Collezioni e None | 10 | P4.TYP.2 | — |
| p4-m3-l3 | Le dataclass | 10 | P4.TYP.3 | — |
| p4-m3-l4 | TypedDict e Protocol | 10 | P4.TYP.4 | — |
| p4-m3-project | Progetto: il controllo del magazzino | 15 | P4.TYP.1, P4.TYP.2, P4.TYP.3 | — |

**p4-m4 · I context manager** (Context managers): Far funzionare i tuoi oggetti con with: preparare qualcosa, consegnarlo, e pulire sempre, anche quando il blocco fallisce.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p4-m4-l1 | __enter__ e __exit__ | 10 | P4.CTX.1 | — |
| p4-m4-l2 | Più d'uno insieme | 10 | P4.CTX.1 | — |
| p4-m4-l3 | Quando il blocco fallisce | 10 | P4.CTX.2 | — |
| p4-m4-l4 | contextmanager e suppress | 10 | P4.CTX.3 | — |
| p4-m4-project | Progetto: la transazione sicura | 15 | P4.CTX.1, P4.CTX.2 | — |

**p4-m5 · Le basi di async** (Async basics): Scrivere coroutine, farle aspettare senza bloccarsi a vicenda, eseguirne più d'una insieme, e gestire timeout ed errori.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p4-m5-l1 | async def e await | 10 | P4.ASY.1 | async, await |
| p4-m5-l2 | Insieme con gather | 10 | P4.ASY.2 | — |
| p4-m5-l3 | Task e timeout | 10 | P4.ASY.3 | — |
| p4-m5-l4 | Quando una coroutine fallisce | 10 | P4.ASY.3 | — |
| p4-m5-project | Progetto: i download lenti | 15 | P4.ASY.1, P4.ASY.2, P4.ASY.3 | — |

## Banda P5 · Esperto (76–90)

Concorrenza, packaging, prestazioni e metaprogrammazione. Gli id degli obiettivi seguono le aree del test d'ingresso (CON, PKG, PRF, MET). «Concorrenza» vuol dire `threading` (`Thread`, `Lock`, `Queue`), `ThreadPoolExecutor` e `asyncio.Semaphore`: ogni item e ogni esempio del modulo 1 dichiara `runner: "server"` (vedi sopra) e gli esiti non dipendono dall'ordine di arrivo dei thread (si stampa dopo `join`, o in ordine fisso). «Packaging» vuol dire quello che si prova in un solo file, senza toccare il disco: `import` e `sys.modules`, `types.ModuleType`, `__all__`, `tomllib.loads` su un `pyproject.toml` scritto come testo, confronto di versioni e `importlib` per gli entry point. «Prestazioni» vuol dire contare il lavoro (non misurare il tempo), scegliere list, set e dict, `lru_cache` e fermarsi presto: gli item di questo modulo girano sul server, il codice lento di partenza supera i test visibili ma sfora i 5 secondi sul test nascosto grande, e nessun test dipende dal tempo misurato (`test/performance.test.ts` controlla che la soluzione di riferimento usi meno di 1 secondo di CPU e che il codice lento vada oltre il limite). «Metaprogrammazione» vuol dire decoratori di classe, `property`, `__getattr__`/`__setattr__`, descrittori, `type()` con `__init_subclass__` e metaclassi.

| Id | So fare | Evidenza |
|---|---|---|
| P5.CON.1 | Far partire dei thread con threading.Thread, aspettarli con join, e spiegare che i thread condividono le variabili del programma, finiscono in un ordine qualsiasi, e aiutano quando il programma aspetta ma non quando calcola. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.CON.2 | Proteggere i dati condivisi tra thread con threading.Lock e with, tenendo tutto il passo di lettura e modifica dentro un solo blocco con il lock, così che nessun aggiornamento vada perso. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.CON.3 | Passare il lavoro da un thread a un altro con queue.Queue, usando put e get, e fermare un thread lavoratore con un valore sentinella messo dopo l'ultimo lavoro. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.CON.4 | Eseguire tanti piccoli lavori con un ThreadPoolExecutor usando submit e map, leggere ogni risultato con Future.result(), e sapere che un errore sollevato in un lavoro esce da result(). | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.CON.5 | Limitare quante coroutine lavorano nello stesso momento con asyncio.Semaphore e async with, e scegliere tra thread, asyncio e i limiti del GIL per il lavoro che aspetta e per quello che calcola. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.PKG.1 | Spiegare cosa fa import (guarda in sys.modules, esegue il modulo una volta sola, e tiene l'oggetto modulo), e costruire un modulo in memoria con types.ModuleType e importarlo per nome con importlib. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.PKG.2 | Decidere cosa un modulo mostra all'esterno con __all__ e con il trattino basso iniziale, e prevedere cosa porta from modulo import *. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.PKG.3 | Leggere un pyproject.toml con tomllib.loads, prendere nome, versione e dipendenze dalla sua tabella [project], e gestire una chiave che può mancare. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.PKG.4 | Confrontare le versioni come tuple di numeri e non come testo, e controllare una versione contro una dipendenza come >=1.2,<2.0, dove ogni condizione deve valere. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.PKG.5 | Trasformare un entry point scritto come modulo:funzione nella funzione stessa con importlib.import_module e getattr, e segnalare un modulo o una funzione che manca. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.PRF.1 | Stimare come cresce il lavoro di un programma con l'input contando i passi dei suoi cicli, e distinguere un ciclo da un ciclo dentro un ciclo (n passi da n × n passi). | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.PRF.2 | Scegliere il contenitore adatto alla domanda: un set o un dict per «c'è dentro?», un deque per prendere dall'inizio, e una lista solo per l'ordine e la posizione. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.PRF.3 | Fare una volta sola il lavoro ripetuto: portare un calcolo fuori da un ciclo, costruire un totale parziale invece di risommare una fetta ogni volta, e ordinare una volta così che bisect possa cercare. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.PRF.4 | Ricordare i risultati di una funzione con functools.lru_cache o cache, in modo che un calcolo ricorsivo non ripeta lavoro, e sapere che gli argomenti devono essere hashable. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.PRF.5 | Fermarsi appena la risposta è nota, con any, all e next su una generator expression, e tenere solo ciò che serve con heapq.nsmallest e heapq.nlargest invece di ordinare tutto. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.MET.1 | Scrivere un decoratore di classe, con o senza argomenti, che cambia o registra la classe e la restituisce. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.MET.2 | Usare @property per calcolare un valore quando viene letto, e un setter per controllare un valore quando viene assegnato, tenendo il valore vero in un attributo con il trattino basso iniziale. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.MET.3 | Intercettare gli attributi con __getattr__ (solo quando la ricerca fallisce) e __setattr__ (ogni assegnazione, salvata con super().__setattr__), e usare getattr, setattr e hasattr con nomi tenuti in stringhe. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.MET.4 | Scrivere un descrittore con __get__, __set__ e __set_name__ che applica una regola a tanti attributi, tenendo il valore di ogni oggetto nel suo __dict__. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.MET.5 | Costruire una classe a run time con type(nome, basi, namespace), e usare __init_subclass__ per registrare o controllare ogni sottoclasse quando viene definita. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |
| P5.MET.6 | Scrivere una metaclasse semplice con __new__ o __init__ che controlla o cambia ogni classe costruita con essa, e dire quando un decoratore di classe o __init_subclass__ è la scelta migliore. | ≥ 70 % on closed items, 1 program solved, 1 fix solved |

**p5-m1 · La concorrenza** (Concurrency): Eseguire lavori nello stesso momento con i thread, condividere i dati in sicurezza con lock e code, usare un gruppo di lavoratori, e limitare le coroutine.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p5-m1-l1 | Thread e join | 10 | P5.CON.1 | thread |
| p5-m1-l2 | Dati condivisi e Lock | 10 | P5.CON.2 | lock |
| p5-m1-l3 | Code tra thread | 10 | P5.CON.3 | queue |
| p5-m1-l4 | Executor e future | 10 | P5.CON.4 | executor |
| p5-m1-l5 | Limitare le coroutine | 10 | P5.CON.5 | semaphore |
| p5-m1-project | Progetto: il conteggio parallelo | 15 | P5.CON.1, P5.CON.2, P5.CON.4 | — |

**p5-m2 · Il packaging** (Packaging): Capire come import trova e carica il codice, decidere cosa mostra un modulo, leggere pyproject.toml, confrontare le versioni, e trasformare un entry point in una funzione.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p5-m2-l1 | Come funziona import | 10 | P5.PKG.1 | — |
| p5-m2-l2 | Cosa mostra un modulo | 10 | P5.PKG.2 | all_list |
| p5-m2-l3 | pyproject.toml con tomllib | 10 | P5.PKG.3 | — |
| p5-m2-l4 | Versioni e dipendenze | 10 | P5.PKG.4 | — |
| p5-m2-l5 | Entry point con importlib | 10 | P5.PKG.5 | — |
| p5-m2-project | Progetto: il controllo del pacchetto | 15 | P5.PKG.3, P5.PKG.4 | — |

**p5-m3 · Le prestazioni** (Performance): Contare il lavoro che fa un programma, scegliere il contenitore adatto alla domanda, fare una volta sola il lavoro ripetuto, ricordare i risultati, e fermarsi appena la risposta è nota.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p5-m3-l1 | Contare il lavoro | 10 | P5.PRF.1 | — |
| p5-m3-l2 | Il contenitore giusto | 10 | P5.PRF.2 | — |
| p5-m3-l3 | Fare il lavoro una volta | 10 | P5.PRF.3 | — |
| p5-m3-l4 | Ricordare i risultati | 10 | P5.PRF.4 | cache_decorator |
| p5-m3-l5 | Fermarsi presto | 10 | P5.PRF.5 | — |
| p5-m3-project | Progetto: il rapporto lento | 15 | P5.PRF.2, P5.PRF.3, P5.PRF.5 | — |

**p5-m4 · La metaprogrammazione** (Metaprogramming): Scrivere codice che cambia classi e attributi: decoratori di classe, property, hook sugli attributi, descrittori, classi costruite a run time, e metaclassi.

| Lezione | Titolo | Minuti | Obiettivi | Introduce |
|---|---|---|---|---|
| p5-m4-l1 | Decoratori di classe | 10 | P5.MET.1 | class_decorator |
| p5-m4-l2 | Le property | 10 | P5.MET.2 | property |
| p5-m4-l3 | __getattr__ e __setattr__ | 10 | P5.MET.3 | attr_hook |
| p5-m4-l4 | I descrittori | 10 | P5.MET.4 | descriptor |
| p5-m4-l5 | type() e __init_subclass__ | 10 | P5.MET.5 | dynamic_class, init_subclass |
| p5-m4-l6 | Le metaclassi | 10 | P5.MET.6 | metaclass |
| p5-m4-project | Progetto: il registro delle figure | 15 | P5.MET.2, P5.MET.4, P5.MET.5 | — |

## Binario «Python per l'AI» (ramo da P3)

Un secondo binario che si stacca da P3 (PRD Decisions 8, #12): si apre dopo l'esame P3 e non dipende da P4 o P5. Moduli `a1`–`a5` (entry `module` con `track: "ai"` e banda P3), lezioni `a<n>-l<k>` e `a<n>-project`, item `<tipo>-a<n>-<nn>`, obiettivi `A<n>.<AREA>.<k>` con le aree DAT, LLM, TLS, AGT, TRN. Lezioni da 10 minuti come in Python; negli esercizi solo libreria standard (`csv`, `json`, `statistics`, `collections`, `math`, `random`) e, da A2, il modello simulato `pylab_ai` (docs/ai-recordings.md). A5 è facoltativo: l'esame AI richiede A1–A4. Un modulo senza lezioni pubblicate è «in preparazione». Il piano dei moduli (lezioni previste e obiettivi coperti) sta nel contenuto, fuori dal repository; qui la sintesi.

**a1 · Lavorare con i dati** (Working with data): Leggere un file, pulirlo, farci domande.

| Id | So fare | Evidenza |
|---|---|---|
| A1.DAT.1 | Leggere un file CSV in una lista di dizionari con csv.DictReader, e contarne e sceglierne le righe. | ≥ 70 % on closed items, 1 program solved |
| A1.DAT.2 | Leggere e scrivere JSON con json.loads e json.dumps, e raggiungere un valore dentro liste e dizionari annidati. | ≥ 70 % on closed items, 1 program solved |
| A1.DAT.3 | Pulire i dati: saltare o riempire i valori mancanti, trasformare il testo in numeri e togliere le righe doppie. | ≥ 70 % on closed items, 1 program solved |
| A1.DAT.4 | Fare domande ai dati: filtrare le righe, raggrupparle e contarle con un dizionario o Counter, e calcolare medie con statistics. | ≥ 70 % on closed items, 1 program solved |
| A1.DAT.5 | Presentare un risultato: ordinarlo, tenere le prime voci e stamparlo come tabella allineata o come JSON. | ≥ 70 % on closed items, 1 program solved |

| Lezione prevista | Titolo | Obiettivi |
|---|---|---|
| a1-l1 | Leggere un file CSV | A1.DAT.1 |
| a1-l2 | JSON in entrata e in uscita | A1.DAT.2 |
| a1-l3 | Pulire i dati | A1.DAT.3 |
| a1-l4 | Filtrare, raggruppare, contare | A1.DAT.4 |
| a1-l5 | Medie e un risultato chiaro | A1.DAT.4, A1.DAT.5 |
| a1-project | Progetto: Il rapporto delle vendite | A1.DAT.1, A1.DAT.3, A1.DAT.4, A1.DAT.5 |

**a2 · Parlare con un modello** (Talking to a model): Mandare una richiesta dal codice e capire quanto costa.

| Id | So fare | Evidenza |
|---|---|---|
| A2.LLM.1 | Mandare una richiesta a un modello dal codice con pylab_ai.complete e stampare il testo della risposta. | ≥ 70 % on closed items, 1 program solved |
| A2.LLM.2 | Costruire un prompt a partire dai dati con un compito chiaro, il contesto e un esempio, in una lista di messaggi. | ≥ 70 % on closed items, 1 program solved |
| A2.LLM.3 | Chiedere una risposta strutturata con uno schema e usarne i campi come un dizionario. | ≥ 70 % on closed items, 1 program solved |
| A2.LLM.4 | Calcolare quanto costa una chiamata dai suoi token, e fermarsi prima di superare un budget. | ≥ 70 % on closed items, 1 program solved |
| A2.LLM.5 | Gestire una risposta che fallisce o non segue lo schema: riprovare un numero fisso di volte, poi segnalare l'errore. | ≥ 70 % on closed items, 1 program solved |

| Lezione prevista | Titolo | Obiettivi |
|---|---|---|
| a2-l1 | La prima richiesta | A2.LLM.1 |
| a2-l2 | Un buon prompt | A2.LLM.2 |
| a2-l3 | Risposte strutturate | A2.LLM.3 |
| a2-l4 | Quanto costa una chiamata | A2.LLM.4 |
| a2-l5 | Quando la risposta va storta | A2.LLM.5 |
| a2-project | Progetto: Smistare le recensioni | A2.LLM.2, A2.LLM.3, A2.LLM.4, A2.LLM.5 |

**a3 · Strumenti e documenti** (Tools and documents): Fargli usare le tue funzioni e rispondere dai tuoi file.

| Id | So fare | Evidenza |
|---|---|---|
| A3.TLS.1 | Dare al modello una tua funzione come strumento, eseguire la chiamata che chiede e rimandargli il risultato. | ≥ 70 % on closed items, 1 program solved |
| A3.TLS.2 | Portare avanti una conversazione su più turni, con i turni del modello e i risultati degli strumenti in ordine. | ≥ 70 % on closed items, 1 program solved |
| A3.TLS.3 | Dividere dei documenti in brani e scegliere quelli più vicini a una domanda contando le parole in comune. | ≥ 70 % on closed items, 1 program solved |
| A3.TLS.4 | Rispondere a una domanda dai propri file: mettere i brani scelti nel prompt e citare da dove viene la risposta. | ≥ 70 % on closed items, 1 program solved |

| Lezione prevista | Titolo | Obiettivi |
|---|---|---|
| a3-l1 | Una funzione come strumento | A3.TLS.1 |
| a3-l2 | Una conversazione con strumenti | A3.TLS.2 |
| a3-l3 | Trovare i brani giusti | A3.TLS.3 |
| a3-l4 | Rispondere dai tuoi file | A3.TLS.4 |
| a3-project | Progetto: Lo sportello di un manuale | A3.TLS.1, A3.TLS.3, A3.TLS.4 |

**a4 · Un piccolo agente** (A small agent): Ragiona a passi, più il modo di verificarlo.

| Id | So fare | Evidenza |
|---|---|---|
| A4.AGT.1 | Scrivere il ciclo di un agente che chiede al modello il passo successivo, lo esegue e si ferma a una risposta o dopo un numero massimo di passi. | ≥ 70 % on closed items, 1 program solved |
| A4.AGT.2 | Limitare cosa può fare un agente: un elenco di strumenti permessi, un budget di passi e un controllo prima di ogni azione. | ≥ 70 % on closed items, 1 program solved |
| A4.AGT.3 | Verificare un agente con dei test: un insieme di casi con l'esito atteso e la quota di casi giusti. | ≥ 70 % on closed items, 1 program solved |
| A4.AGT.4 | Tenere un registro di ogni passo di un agente e usarlo per trovare dove un'esecuzione è andata storta. | ≥ 70 % on closed items, 1 program solved |

| Lezione prevista | Titolo | Obiettivi |
|---|---|---|
| a4-l1 | Il ciclo dell'agente | A4.AGT.1 |
| a4-l2 | Limiti e permessi | A4.AGT.2 |
| a4-l3 | Un registro di ogni passo | A4.AGT.4 |
| a4-l4 | Mettere alla prova un agente | A4.AGT.3 |
| a4-project | Progetto: Un agente che organizza un viaggio | A4.AGT.1, A4.AGT.2, A4.AGT.3, A4.AGT.4 |

**a5 · Addestrare un modello semplice** (facoltativo) (Training a simple model): Per capire cosa succede dentro.

| Id | So fare | Evidenza |
|---|---|---|
| A5.TRN.1 | Dividere gli esempi in un insieme di addestramento e uno di test, e spiegare perché quello di test resta da parte. | ≥ 70 % on closed items, 1 program solved |
| A5.TRN.2 | Addestrare un classificatore semplice contando le parole per classe, e usarlo per etichettare un testo nuovo. | ≥ 70 % on closed items, 1 program solved |
| A5.TRN.3 | Misurare un modello sull'insieme di test: accuratezza e tabella di confusione. | ≥ 70 % on closed items, 1 program solved |
| A5.TRN.4 | Adattare una retta a dei punti con i minimi quadrati e usarla per prevedere un valore. | ≥ 70 % on closed items, 1 program solved |

| Lezione prevista | Titolo | Obiettivi |
|---|---|---|
| a5-l1 | Esempi di addestramento e di test | A5.TRN.1 |
| a5-l2 | Un classificatore che conta le parole | A5.TRN.2 |
| a5-l3 | Quanto funziona? | A5.TRN.3 |
| a5-l4 | Una retta tra i punti | A5.TRN.4 |
| a5-project | Progetto: Un filtro antispam da zero | A5.TRN.1, A5.TRN.2, A5.TRN.3 |

**Esame AI con progetto**: richiede A1–A4 (A5 no); il progetto finale usa un modello vero entro il tetto per tentativo (Sprint 8, #20 e #24).

## Item bank

- Id permanenti `<tipo>-p<banda>-<nn>` (`mc`, `out`, `fill`, `ex`, `bug`; `-p1-` … `-p5-`, e `-a1-` … `-a5-` nel binario AI), numerati senza buchi per tipo. Un item riscritto
  prende un id nuovo e il vecchio si toglie; un id non si riusa mai.
- Ogni lotto inizia con `// Lot <n> (<yyyy-mm>)`.
- Soluzioni, test nascosti, risposte ed esami non entrano mai nel repository (#210): si lavora su un export del database
  (`content:export`), fuori dal repository, e si pubblica con `content:import --republish` (`docs/content.md`).
- Messaggi, commit e PR riportano solo numeri: `PYLAB_CONTENT_FILE=<export.json> pnpm --filter @pylab/curriculum items:report`.
- L'eval (`test/items-run.test.ts`, con `PYLAB_CONTENT_FILE=<export.json>`; in CI gira sul curriculum finto) esegue: soluzione di riferimento contro tutti i test, codice di partenza
  che fallisce almeno un test, output previsti confrontati con l'output reale, esempi delle lezioni, progressione
  lineare dei costrutti. Le correzioni dei `fix_bug` toccano al massimo quattro righe.
- Le risposte chiuse sono distribuite sulle quattro posizioni (al massimo il 40 % in una) e la risposta giusta non è
  quasi mai l'opzione più lunga.
