import { py } from "./define.ts";
import type { CodeExerciseItem } from "./types.ts";

/**
 * A stand-in exercise of the "Python for AI" track for the tests of the simulated model (#231), until the A2 lessons
 * are written (#233): classify a review with a schema. Never part of a bank. It shows how an exercise records the
 * model's answers (docs/ai-recordings.md): they match on the words of the task and of the review, never on a whole
 * hidden input; the hidden test is answered by a recording a visible test already uses; each answer is the
 * structured data the learner's schema asks for.
 */
export const AI_FIXTURE_ITEM: CodeExerciseItem = {
  id: "ex-p3-991",
  kind: "code_exercise",
  band: "P3",
  objective: "P3.MOD.1",
  title: { en: "Classify a review", it: "Classifica una recensione" },
  prompt: {
    en: "Read a review, ask the model to classify it with SCHEMA, and print the label it gives.",
    it: "Leggi una recensione, chiedi al modello di classificarla con SCHEMA e stampa l'etichetta che ti dà.",
  },
  starter: py`
    import pylab_ai

    SCHEMA = {"type": "object", "properties": {"label": {"enum": ["positive", "negative"]}}, "required": ["label"]}

    review = input()
    # Ask the model to classify the review with SCHEMA, then print the label
  `,
  solution: py`
    import pylab_ai

    SCHEMA = {"type": "object", "properties": {"label": {"enum": ["positive", "negative"]}}, "required": ["label"]}

    review = input()
    response = pylab_ai.complete([{"role": "user", "content": f"Classify this review: {review}"}], schema=SCHEMA)
    print(response.data["label"])
  `,
  tests: [
    { name: "a happy customer", stdin: "I love this kettle\n", stdout: "positive\n" },
    { name: "an angry customer", stdin: "The lid broke\n", stdout: "negative\n" },
    { name: "an unhappy customer", stdin: "It broke after a week\n", stdout: "negative\n", hidden: true },
  ],
  requires: ["import"],
  ai: [
    { match: { contains: ["classify", "love"] }, response: { data: { label: "positive" } } },
    { match: { contains: ["classify", "broke"] }, response: { data: { label: "negative" } } },
  ],
};
