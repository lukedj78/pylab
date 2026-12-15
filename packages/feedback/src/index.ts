/**
 * @pylab/feedback — a run's outcome in plain words (PRD US-9: "a traceback explained in my language"). The most common
 * beginner errors are explained from this static map, with no model call (tasks.md: "works without the model for the
 * 11 common mistakes"); only the rest goes to the tutor's `traceback_explain`. Pure: no database, no model.
 */

export interface Localized {
  readonly en: string;
  readonly it: string;
}

/** A Python error as the sandbox reports it. */
export interface PythonErrorInfo {
  readonly type: string;
  readonly message: string;
}

export interface CommonError {
  readonly code: string;
  readonly type: string;
  /** Matched against the message; absent: any message of the type. */
  readonly match?: RegExp;
  /** `{name}` is filled from the first group of `match`, when there is one. */
  readonly explanation: Localized;
}

/** The eleven most common beginner errors, most specific first (an entry without `match` closes its type). */
export const COMMON_ERRORS: readonly CommonError[] = [
  {
    code: "missing_colon",
    type: "SyntaxError",
    match: /expected ':'/,
    explanation: {
      en: "A line that opens a block (if, elif, else, for, while, def) must end with a colon.",
      it: "Una riga che apre un blocco (if, elif, else, for, while, def) deve finire con i due punti.",
    },
  },
  {
    code: "unclosed_string",
    type: "SyntaxError",
    match: /unterminated string|EOL while scanning/,
    explanation: {
      en: "A string is opened but never closed: put the same quote at its end, on the same line.",
      it: "Una stringa è aperta ma mai chiusa: metti le stesse virgolette alla fine, sulla stessa riga.",
    },
  },
  {
    code: "unclosed_bracket",
    type: "SyntaxError",
    match: /was never closed|unexpected EOF/,
    explanation: {
      en: "A bracket is opened but never closed: count the ( and the ) on the line.",
      it: "Una parentesi è aperta ma mai chiusa: conta le ( e le ) sulla riga.",
    },
  },
  {
    code: "syntax",
    type: "SyntaxError",
    explanation: {
      en: "Python cannot read this line as written: look for a missing symbol or a typo just before the marked spot.",
      it: "Python non riesce a leggere la riga così com'è: cerca un simbolo mancante o un errore di battitura poco prima del punto segnato.",
    },
  },
  {
    code: "indentation",
    type: "IndentationError",
    explanation: {
      en: "The spaces at the start of the line are wrong: the lines of a block must all start at the same column, inside the line that opens it.",
      it: "Gli spazi a inizio riga non vanno: le righe di un blocco devono iniziare tutte alla stessa colonna, più a destra della riga che lo apre.",
    },
  },
  {
    code: "name_typo",
    type: "NameError",
    match: /name '([^']+)' is not defined/,
    explanation: {
      en: "Python does not know the name {name}: create it before using it, or check how it is spelled, capitals included.",
      it: "Python non conosce il nome {name}: crealo prima di usarlo, o controlla come è scritto, maiuscole comprese.",
    },
  },
  {
    code: "str_int_concat",
    type: "TypeError",
    match:
      /can only concatenate str|unsupported operand type\(s\) for [+-]: '(?:int|float)' and 'str'|'str' and '(?:int|float)'/,
    explanation: {
      en: "You are mixing text and numbers with + or -: convert the number with str(), or the text with int().",
      it: "Stai mescolando testo e numeri con + o -: converti il numero con str(), o il testo con int().",
    },
  },
  {
    code: "wrong_conversion",
    type: "ValueError",
    match: /invalid literal for int\(\)|could not convert string to float/,
    explanation: {
      en: "int() or float() received text that is not a number: check what is being converted.",
      it: "int() o float() hanno ricevuto un testo che non è un numero: controlla cosa stai convertendo.",
    },
  },
  {
    code: "zero_division",
    type: "ZeroDivisionError",
    explanation: {
      en: "The program divides by zero: check the value of the number you divide by before dividing.",
      it: "Il programma divide per zero: controlla il valore del divisore prima di dividere.",
    },
  },
  {
    code: "index_out_of_range",
    type: "IndexError",
    explanation: {
      en: "The position asked for is past the end: positions start at 0 and stop at the length minus one.",
      it: "La posizione chiesta è oltre la fine: le posizioni partono da 0 e arrivano alla lunghezza meno uno.",
    },
  },
  {
    code: "input_without_data",
    type: "EOFError",
    explanation: {
      en: "input() found nothing to read: the program asks for more input than it is given.",
      it: "input() non ha trovato niente da leggere: il programma chiede più dati di quelli che riceve.",
    },
  },
];

/**
 * The errors of `pylab_ai`, the simulated model of the "Python for AI" exercises (#231): explained like the common
 * errors, without a model.
 */
export const AI_ERRORS: readonly CommonError[] = [
  {
    code: "ai_no_recorded_response",
    type: "NoRecordedResponse",
    explanation: {
      en: "The exercise's model has no answer for this request: it only answers what the exercise asks. Read the task again and check your prompt (and the tools you pass).",
      it: "Il modello dell'esercizio non ha una risposta per questa richiesta: risponde solo a quello che chiede l'esercizio. Rileggi la consegna e controlla il prompt (e gli strumenti che passi).",
    },
  },
  {
    code: "ai_schema_mismatch",
    type: "SchemaMismatchError",
    explanation: {
      en: "The model's answer does not follow your schema: compare the fields, types and allowed values you ask for with what the task describes.",
      it: "La risposta del modello non segue il tuo schema: confronta campi, tipi e valori ammessi che chiedi con quello che descrive la consegna.",
    },
  },
];

/** The static explanation of an error, or null when it is not one of the common ones (the tutor explains it). */
export function explainCommonError(error: PythonErrorInfo): { code: string; explanation: Localized } | null {
  for (const entry of [...COMMON_ERRORS, ...AI_ERRORS]) {
    if (entry.type !== error.type) continue;
    const found = entry.match ? entry.match.exec(error.message) : null;
    if (entry.match && !found) continue;
    const name = found?.[1] ?? "";
    return {
      code: entry.code,
      explanation: {
        en: entry.explanation.en.replace("{name}", name),
        it: entry.explanation.it.replace("{name}", name),
      },
    };
  }
  return null;
}

export type Verdict = "passed" | "missing" | "almost" | "not_yet" | "error";

/**
 * The one-sentence verdict of a check (PRD §Principio guida, "feedback in one sentence"): right only when every test
 * passed and the code uses every construct the exercise requires; "missing" when the tests pass without one of them
 * (printing the answer instead of writing the file); "almost" when some tests passed; "not yet" when none did; "error"
 * when Python stopped.
 */
export function verdictOf(outcome: { passedCount: number; total: number; error: boolean; missing?: number }): Verdict {
  if (outcome.error) return "error";
  if (outcome.total > 0 && outcome.passedCount === outcome.total)
    return (outcome.missing ?? 0) > 0 ? "missing" : "passed";
  return outcome.passedCount > 0 ? "almost" : "not_yet";
}
