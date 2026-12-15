import type { AI_TRACK_BRANCHES_FROM, AiModuleId, AiRecording } from "@pylab/contracts";
import type { Band, ItemKind, Skill } from "./vocabulary.ts";

/** Text shown to the learner, in both interface languages. Code is never translated. */
export interface Localized {
  readonly en: string;
  readonly it: string;
}

/**
 * A language construct the runner can find in a program with Python's `ast` module. Each lesson names the constructs
 * it introduces, and no item may use one before its lesson: this is what keeps the path linear.
 */
export type Construct =
  | "arithmetic" // + - * / // % ** (on numbers or strings)
  | "f_string"
  | "len"
  | "input"
  | "conversion" // int(), float(), str()
  | "comparison" // == != < > <= >=
  | "if"
  | "elif"
  | "bool_op" // and, or, not
  | "for"
  | "range"
  | "while"
  | "augmented_assignment" // +=, -=, ...
  | "membership" // in, not in
  | "break"
  | "continue"
  // Band P2
  | "def"
  | "return"
  | "default_arg" // a default value in a def
  | "keyword_arg" // name=value in a call to your own function
  | "list" // a list written with [ ]
  | "index" // sequence[i], mapping[key]
  | "append"
  | "slice" // sequence[a:b]
  | "list_method" // insert, pop, remove, sort, reverse, extend, copy
  | "dict" // a dictionary written with { }
  | "dict_method" // get, items, keys, values
  | "str_method" // upper, lower, strip, replace, find, count, startswith, ...
  | "split_join"
  | "format_spec" // {value:.2f}
  | "open"
  | "append_mode" // open(..., "a"): writing after what the file already holds
  | "with"
  | "try"
  // Band P3
  | "list_comp" // [x for x in items]
  | "comp_filter" // a comprehension with an if: [x for x in items if x > 0]
  | "dict_comp" // {k: v for ...}
  | "set_comp" // {x for ...}
  | "lambda"
  | "except_as" // except ValueError as error
  | "except_tuple" // except (KeyError, IndexError)
  | "try_else"
  | "finally"
  | "raise"
  | "import" // import math
  | "from_import" // from collections import Counter
  | "main_guard" // if __name__ == "__main__":
  | "class"
  | "init" // def __init__
  | "method" // a def inside a class, other than a double-underscore one
  | "dunder" // __str__, __eq__, __len__ ...: a double-underscore method other than __init__
  | "inherit" // class Child(Parent):
  | "assert"
  // Band P4
  | "yield" // a generator function: yield value
  | "genexp" // a generator expression: (x for x in items)
  | "yield_from" // yield from other
  | "decorator" // @name above a def or a class
  | "star_args" // *args and **kwargs, in a def or in a call
  | "annotation" // def f(x: int) -> str, and name: type = value
  | "async" // async def (and async for, async with)
  | "await"
  // Band P5
  | "thread" // threading.Thread(...)
  | "lock" // threading.Lock() or RLock()
  | "queue" // queue.Queue(), LifoQueue, PriorityQueue, SimpleQueue (and asyncio.Queue)
  | "executor" // ThreadPoolExecutor(...)
  | "semaphore" // Semaphore(...) or BoundedSemaphore(...), threading or asyncio
  | "all_list" // __all__ = [...], or module.__all__ = [...]
  | "cache_decorator" // @lru_cache or @cache
  | "property" // @property, and @name.setter
  | "class_decorator" // a decorator above a class, other than @dataclass
  | "attr_hook" // __getattr__, __setattr__, __getattribute__, __delattr__
  | "descriptor" // a class with __get__, __set__, __delete__ or __set_name__
  | "dynamic_class" // type(name, bases, namespace)
  | "init_subclass" // __init_subclass__
  | "metaclass"; // class Name(metaclass=Meta)

/** A minimal piece of evidence an objective needs before it counts as mastered. */
export type EvidenceCheck =
  | {
      /** Closed items (multiple choice, predict the output): share of right answers over the last attempts. */
      readonly kind: "closed_accuracy";
      readonly skills: readonly Extract<Skill, "concepts" | "read_code">[];
      readonly minItems: number;
      readonly minAccuracy: number;
    }
  | {
      /** Code items: solved with every test green, without asking to see the solution. */
      readonly kind: "solved_with_tests";
      readonly skill: Extract<Skill, "write_code" | "debug">;
      readonly minSolved: number;
    };

/** A "so fare" objective: something the learner can do, checked by items, never by a model's opinion. */
export interface Objective {
  readonly id: string;
  readonly band: Band;
  readonly canDo: Localized;
  /** Short label for the path page and the session summary. */
  readonly focus: Localized;
  readonly evidence: {
    readonly summary: string;
    readonly checks: readonly EvidenceCheck[];
  };
}

/**
 * A recurring beginner mistake. `fix_bug` items name the one they plant; the session summary and the traceback
 * explainer group errors by it.
 */
export interface Mistake {
  readonly code: string;
  /** The exception Python raises, or null when the program runs and is simply wrong. */
  readonly exception: string | null;
  readonly explanation: Localized;
}

/** One test of a code item: the program runs with this stdin and its stdout must match. */
export interface ItemTest {
  /** Shown as the test name (English, monospace in the UI). */
  readonly name: string;
  readonly stdin?: string;
  readonly stdout: string;
  /** Hidden tests are not shown to the learner and never reach the browser. */
  readonly hidden?: boolean;
}

/**
 * Where practice runs an item or a lesson example. Practice runs in the browser (Pyodide) unless the code needs the
 * server: `asyncio`, `threading` and `concurrent.futures` do not run in Pyodide, so code that imports them declares
 * `"server"` (a test checks it with `ast`). Exams and the placement test always run on the server.
 */
export type Runner = "browser" | "server";

interface ItemBase {
  readonly id: string;
  readonly band: Band;
  readonly objective: string;
  /** `"server"`: "Check" and "Run" always go to the server sandbox, never to Pyodide. Default: the browser. */
  readonly runner?: Runner;
  /** A short name for the exercise (a few words), shown as the page heading; the prompt is the task itself. */
  readonly title: Localized;
  readonly prompt: Localized;
}

export interface MultipleChoiceItem extends ItemBase {
  readonly kind: "multiple_choice";
  /** Code the question is about, if any. */
  readonly code?: string;
  readonly options: readonly [Localized, Localized, Localized, Localized];
  readonly answer: 0 | 1 | 2 | 3;
  readonly rationale: Localized;
}

export interface PredictOutputItem extends ItemBase {
  readonly kind: "predict_output";
  readonly code: string;
  readonly stdin?: string;
  /** Four possible outputs; the key is checked by running the code. */
  readonly options: readonly [string, string, string, string];
  readonly answer: 0 | 1 | 2 | 3;
  readonly rationale: Localized;
}

/**
 * The recorded responses of the simulated model (`pylab_ai`, #231) for an exercise of the "Python for AI" track:
 * public, like the starter code, because the browser runs them; they must not reveal hidden tests or the solution
 * (`aiRecordingLeaks`). See docs/ai-recordings.md.
 */
export type AiRecordings = readonly AiRecording[];

export interface CompleteLineItem extends ItemBase {
  readonly kind: "complete_line";
  /** The program with one line written as `____`; the indentation before it is kept. */
  readonly template: string;
  /** The reference line, without indentation. */
  readonly solution: string;
  readonly tests: readonly ItemTest[];
  readonly ai?: AiRecordings;
}

export interface CodeExerciseItem extends ItemBase {
  readonly kind: "code_exercise";
  readonly starter: string;
  readonly solution: string;
  readonly tests: readonly ItemTest[];
  /** Constructs the solution must use (checked on the learner's code too), e.g. `for` in a loop exercise. */
  readonly requires?: readonly Construct[];
  readonly ai?: AiRecordings;
}

export interface FixBugItem extends ItemBase {
  readonly kind: "fix_bug";
  /** The buggy program the learner starts from. */
  readonly code: string;
  readonly solution: string;
  readonly tests: readonly ItemTest[];
  readonly mistake: string;
  readonly ai?: AiRecordings;
}

export type Item = MultipleChoiceItem | PredictOutputItem | CompleteLineItem | CodeExerciseItem | FixBugItem;

/** The runnable example of a lesson's "Scopri" step. */
export interface RunnableExample {
  readonly code: string;
  readonly stdin?: string;
  readonly stdout: string;
  /** The last line of the traceback, when the example is meant to fail. */
  readonly error?: string;
  /** `"server"`: "Run" sends the example to the server sandbox (see `Runner`). Default: the browser. */
  readonly runner?: Runner;
  /** The simulated model's recorded responses, when the example calls `pylab_ai`. */
  readonly ai?: AiRecordings;
}

/** A lesson of about ten minutes: Scopri → Prova → Verifica → Fatto. */
export interface Lesson {
  readonly id: string;
  readonly title: Localized;
  readonly minutes: number;
  readonly objectives: readonly string[];
  readonly introduces: readonly Construct[];
  /** Scopri: a short explanation and an example the learner can run. */
  readonly discover: {
    readonly text: Localized;
    readonly example: RunnableExample;
  };
  /** Prova: three items, easy to harder. */
  readonly practice: readonly string[];
  /** Verifica: one or two items, ideally of a kind not used in practice. */
  readonly check: readonly string[];
  /** Fatto: the one thing to remember; it also becomes the lesson's review card. */
  readonly remember: Localized;
}

/** The mini-project that closes a module: one larger exercise that uses the whole module. */
export interface ModuleProject {
  readonly id: string;
  readonly title: Localized;
  readonly minutes: number;
  readonly objectives: readonly string[];
  readonly brief: Localized;
  readonly item: string;
  readonly remember: Localized;
}

export interface Module {
  readonly id: string;
  readonly band: Band;
  readonly title: Localized;
  readonly summary: Localized;
  readonly lessons: readonly Lesson[];
  readonly project: ModuleProject;
}

/** A step of an AI module as planned before it is written: its title and the objectives it will cover. */
export interface PlannedStep {
  readonly title: Localized;
  readonly objectives: readonly string[];
}

/**
 * A module of the "Python for AI" track (PRD Decisions 8): A1 Data … A5 Training a simple model. It branches off the
 * Python ladder at P3, so `band` is always that band (the prerequisite), and it is never part of a Python path.
 * Its plan (lessons and mini-project, with the objectives each covers) is fixed before the lessons are written; the
 * lessons arrive module by module, so `lessons` holds those published so far and `project` is null until it is
 * written. A module with no lesson yet is "in preparation" and does not open.
 */
export interface AiModule {
  readonly id: AiModuleId;
  readonly track: "ai";
  readonly band: typeof AI_TRACK_BRANCHES_FROM;
  readonly title: Localized;
  readonly summary: Localized;
  /** A5: the track can be completed, and the AI exam taken, without it. */
  readonly optional: boolean;
  /** The module's "I can…" objectives, in order. */
  readonly objectives: readonly string[];
  readonly plan: { readonly lessons: readonly PlannedStep[]; readonly project: PlannedStep };
  readonly lessons: readonly Lesson[];
  readonly project: ModuleProject | null;
}

export type { ItemKind };
