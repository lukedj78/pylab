import type { Construct, Localized } from "./types.ts";

/** The Python version the docs links point to: the one the sandbox runs. Bump it here, in one place. */
export const DOCS_VERSION = "3.13";

/** One official reference: a page of docs.python.org (with an optional anchor) and how to call it. */
export interface DocRef {
  /** Path under the version, e.g. `tutorial/controlflow.html`. */
  readonly page: string;
  readonly anchor?: string;
  readonly label: Localized;
}

/** A reference with its URL for one interface language. */
export interface DocLink {
  readonly url: string;
  readonly label: string;
}

const ref = (page: string, en: string, it: string, anchor?: string): DocRef => ({
  page,
  ...(anchor ? { anchor } : {}),
  label: { en, it },
});

const CONTROL = "tutorial/controlflow.html";
const DATA = "tutorial/datastructures.html";
const CLASSES = "tutorial/classes.html";
const ERRORS = "tutorial/errors.html";
const INPUT_OUTPUT = "tutorial/inputoutput.html";
const STDTYPES = "library/stdtypes.html";
const THREADING = "library/threading.html";

/**
 * Official documentation per construct. A lesson shows the references of the constructs it introduces, an exercise the
 * ones of its lesson, and the tutor draws on the same list, so there is one place to keep them right.
 * The Italian translation of docs.python.org serves the same pages under `/it/`.
 */
export const DOC_REFS: Readonly<Record<Construct, readonly DocRef[]>> = {
  arithmetic: [
    ref(
      "tutorial/introduction.html",
      "Python as a calculator",
      "Python come calcolatrice",
      "using-python-as-a-calculator",
    ),
  ],
  f_string: [
    ref(INPUT_OUTPUT, "Formatted string literals", "Letterali stringa formattati", "formatted-string-literals"),
  ],
  len: [ref("library/functions.html", "len()", "len()", "len")],
  input: [ref("library/functions.html", "input()", "input()", "input")],
  conversion: [ref("library/functions.html", "int(), float(), str()", "int(), float(), str()", "int")],
  comparison: [ref("reference/expressions.html", "Comparisons", "Confronti", "comparisons")],
  if: [ref(CONTROL, "if statements", "L'istruzione if", "if-statements")],
  elif: [ref(CONTROL, "if statements", "L'istruzione if", "if-statements")],
  bool_op: [ref("reference/expressions.html", "Boolean operations", "Operazioni booleane", "boolean-operations")],
  for: [ref(CONTROL, "for statements", "L'istruzione for", "for-statements")],
  range: [ref(CONTROL, "The range() function", "La funzione range()", "the-range-function")],
  while: [ref("reference/compound_stmts.html", "The while statement", "L'istruzione while", "the-while-statement")],
  augmented_assignment: [
    ref(
      "reference/simple_stmts.html",
      "Augmented assignment",
      "Assegnazioni aumentate",
      "augmented-assignment-statements",
    ),
  ],
  membership: [
    ref("reference/expressions.html", "Membership tests", "Test di appartenenza", "membership-test-operations"),
  ],
  break: [
    ref(CONTROL, "break and continue", "break e continue", "break-and-continue-statements-and-else-clauses-on-loops"),
  ],
  continue: [
    ref(CONTROL, "break and continue", "break e continue", "break-and-continue-statements-and-else-clauses-on-loops"),
  ],
  def: [ref(CONTROL, "Defining functions", "Definire funzioni", "defining-functions")],
  return: [ref(CONTROL, "Defining functions", "Definire funzioni", "defining-functions")],
  default_arg: [
    ref(CONTROL, "Default argument values", "Valori predefiniti degli argomenti", "default-argument-values"),
  ],
  keyword_arg: [ref(CONTROL, "Keyword arguments", "Argomenti con parola chiave", "keyword-arguments")],
  list: [ref(DATA, "More on lists", "Approfondimento sulle liste", "more-on-lists")],
  index: [ref(STDTYPES, "Sequence types", "Tipi sequenza", "sequence-types-list-tuple-range")],
  append: [ref(DATA, "More on lists", "Approfondimento sulle liste", "more-on-lists")],
  slice: [ref("tutorial/introduction.html", "Lists and slicing", "Liste e slicing", "lists")],
  list_method: [ref(DATA, "More on lists", "Approfondimento sulle liste", "more-on-lists")],
  dict: [ref(DATA, "Dictionaries", "Dizionari", "dictionaries")],
  dict_method: [ref(STDTYPES, "Mapping types: dict", "Tipi mappatura: dict", "mapping-types-dict")],
  str_method: [ref(STDTYPES, "String methods", "Metodi delle stringhe", "string-methods")],
  split_join: [ref(STDTYPES, "String methods", "Metodi delle stringhe", "string-methods")],
  format_spec: [
    ref("library/string.html", "Format specification", "Specifica di formato", "format-specification-mini-language"),
  ],
  open: [ref(INPUT_OUTPUT, "Reading and writing files", "Lettura e scrittura di file", "reading-and-writing-files")],
  append_mode: [
    ref(INPUT_OUTPUT, "Reading and writing files", "Lettura e scrittura di file", "reading-and-writing-files"),
  ],
  with: [ref(INPUT_OUTPUT, "Methods of file objects", "Metodi degli oggetti file", "methods-of-file-objects")],
  try: [ref(ERRORS, "Handling exceptions", "Gestire le eccezioni", "handling-exceptions")],
  list_comp: [ref(DATA, "List comprehensions", "Comprensioni di lista", "list-comprehensions")],
  comp_filter: [ref(DATA, "List comprehensions", "Comprensioni di lista", "list-comprehensions")],
  dict_comp: [ref(DATA, "Dictionaries", "Dizionari", "dictionaries")],
  set_comp: [ref(DATA, "Sets", "Insiemi", "sets")],
  lambda: [ref(CONTROL, "Lambda expressions", "Espressioni lambda", "lambda-expressions")],
  except_as: [ref(ERRORS, "Handling exceptions", "Gestire le eccezioni", "handling-exceptions")],
  except_tuple: [ref(ERRORS, "Handling exceptions", "Gestire le eccezioni", "handling-exceptions")],
  try_else: [ref(ERRORS, "Handling exceptions", "Gestire le eccezioni", "handling-exceptions")],
  finally: [ref(ERRORS, "Defining clean-up actions", "Definire azioni di pulizia", "defining-clean-up-actions")],
  raise: [ref(ERRORS, "Raising exceptions", "Sollevare eccezioni", "raising-exceptions")],
  import: [ref("tutorial/modules.html", "Modules", "Moduli")],
  from_import: [ref("tutorial/modules.html", "More on modules", "Approfondimento sui moduli", "more-on-modules")],
  main_guard: [ref("library/__main__.html", "__main__", "__main__")],
  class: [ref(CLASSES, "A first look at classes", "Un primo sguardo alle classi", "a-first-look-at-classes")],
  init: [ref(CLASSES, "Class objects", "Oggetti classe", "class-objects")],
  method: [ref(CLASSES, "Method objects", "Oggetti metodo", "method-objects")],
  dunder: [ref("reference/datamodel.html", "Special method names", "Nomi di metodi speciali", "special-method-names")],
  inherit: [ref(CLASSES, "Inheritance", "Ereditarietà", "inheritance")],
  assert: [ref("reference/simple_stmts.html", "The assert statement", "L'istruzione assert", "the-assert-statement")],
  yield: [ref(CLASSES, "Generators", "Generatori", "generators")],
  genexp: [ref(CLASSES, "Generator expressions", "Espressioni generatrici", "generator-expressions")],
  yield_from: [ref("reference/expressions.html", "Yield expressions", "Espressioni yield", "yield-expressions")],
  decorator: [ref("glossary.html", "Decorator", "Decoratore", "term-decorator")],
  star_args: [ref(CONTROL, "Arbitrary argument lists", "Liste di argomenti arbitrarie", "arbitrary-argument-lists")],
  annotation: [ref("library/typing.html", "Type hints", "Suggerimenti di tipo")],
  async: [ref("library/asyncio-task.html", "Coroutines and tasks", "Coroutine e task")],
  await: [ref("library/asyncio-task.html", "Coroutines and tasks", "Coroutine e task")],
  thread: [ref(THREADING, "threading", "threading")],
  lock: [ref(THREADING, "Lock objects", "Oggetti Lock", "lock-objects")],
  queue: [ref("library/queue.html", "queue", "queue")],
  executor: [ref("library/concurrent.futures.html", "ThreadPoolExecutor", "ThreadPoolExecutor", "threadpoolexecutor")],
  semaphore: [ref(THREADING, "Semaphore objects", "Oggetti Semaphore", "semaphore-objects")],
  all_list: [
    ref("tutorial/modules.html", "Importing * from a package", "Importare * da un package", "importing-from-a-package"),
  ],
  cache_decorator: [ref("library/functools.html", "functools.cache", "functools.cache", "functools.cache")],
  property: [ref("library/functions.html", "property()", "property()", "property")],
  class_decorator: [
    ref("reference/compound_stmts.html", "Class definitions", "Definizioni di classe", "class-definitions"),
  ],
  attr_hook: [
    ref(
      "reference/datamodel.html",
      "Customizing attribute access",
      "Personalizzare l'accesso agli attributi",
      "customizing-attribute-access",
    ),
  ],
  descriptor: [ref("howto/descriptor.html", "Descriptor guide", "Guida ai descrittori")],
  dynamic_class: [ref("library/functions.html", "type()", "type()", "type")],
  init_subclass: [
    ref(
      "reference/datamodel.html",
      "Customizing class creation",
      "Personalizzare la creazione delle classi",
      "customizing-class-creation",
    ),
  ],
  metaclass: [ref("reference/datamodel.html", "Metaclasses", "Metaclassi", "metaclasses")],
};

/** The URL of a reference in the learner's language (the Italian translation lives under `/it/`). */
export function docUrl(docRef: DocRef, lang: keyof Localized): string {
  const base = lang === "it" ? `https://docs.python.org/it/${DOCS_VERSION}` : `https://docs.python.org/${DOCS_VERSION}`;
  return `${base}/${docRef.page}${docRef.anchor ? `#${docRef.anchor}` : ""}`;
}

/** References as links in the learner's language, in order, each page once, at most `limit` of them. */
export function docLinksOf(refs: readonly DocRef[], lang: keyof Localized, limit = 3): readonly DocLink[] {
  const links = new Map<string, DocLink>();
  for (const docRef of refs) {
    if (links.size >= limit) break;
    const url = docUrl(docRef, lang);
    if (!links.has(url)) links.set(url, { url, label: docRef.label[lang] });
  }
  return [...links.values()];
}

/** The references for a set of constructs, in order, each page once, at most `limit` of them. */
export function docLinksFor(constructs: readonly Construct[], lang: keyof Localized, limit = 3): readonly DocLink[] {
  return docLinksOf(
    constructs.flatMap((construct) => DOC_REFS[construct] ?? []),
    lang,
    limit,
  );
}

let registry: ReadonlyMap<string, string> | undefined;

/** Every URL of the registry, in both languages, with its label in that language. */
function registryLabels(): ReadonlyMap<string, string> {
  registry ??= new Map(
    Object.values(DOC_REFS).flatMap((refs) =>
      refs.flatMap((docRef) => (["en", "it"] as const).map((lang) => [docUrl(docRef, lang), docRef.label[lang]])),
    ),
  );
  return registry;
}

/** Whether a URL is one of the registry's, in either language: the only links the tutor may give. */
export function isDocUrl(url: string): boolean {
  return registryLabels().has(url);
}

/** A Markdown link: its label and URL. */
const MARKDOWN_LINK = /\[([^\]\n]*)\]\((https?:\/\/[^\s)]+)\)/g;
/** A URL in a text, without the punctuation or emphasis around it (`**url**`, “url”, `url…`, `url.`). */
const URL_IN_TEXT = /https?:\/\/[^\s<>()[\]"'`“”‘’«»]+[^\s<>()[\]"'`“”‘’«».,;:!?*_…]/g;

/**
 * A model's text with every link that is not in the registry taken out (a Markdown link keeps its label), so a hint
 * can cite the official docs it was given and nothing it made up. Hints carry no code, so no code is touched.
 */
export function keepDocLinks(text: string): string {
  return text
    .replace(MARKDOWN_LINK, (link, label: string, url: string) => (isDocUrl(url) ? link : label))
    .replace(URL_IN_TEXT, (url) => (isDocUrl(url) ? url : ""));
}

/**
 * A text cut into plain runs and registry links (Markdown or bare), so a page can show the tutor's citations as links.
 * Any other URL stays plain text.
 */
export function splitDocLinks(text: string): readonly (string | DocLink)[] {
  const parts: (string | DocLink)[] = [];
  const pattern = new RegExp(`${MARKDOWN_LINK.source}|${URL_IN_TEXT.source}`, "g");
  let at = 0;
  for (const match of text.matchAll(pattern)) {
    const url = match[2] ?? match[0];
    const label = registryLabels().get(url);
    if (label === undefined) continue;
    if (match.index > at) parts.push(text.slice(at, match.index));
    parts.push({ url, label: match[1] || label });
    at = match.index + match[0].length;
  }
  if (at < text.length) parts.push(text.slice(at));
  return parts;
}
