import { z } from "zod";

/**
 * The assessor's draft for one run of the final project's rubric (PRD §Regole dell'esame, #164): for each criterion
 * of the rubric, whether the project meets it, the line (and the function, if any) it is about, and one short note.
 * The model judges the criteria; the code checks the draft (@pylab/exam `checkRubricDraft`) and decides the run.
 *
 * The criteria come from the rubric's version, so the schema is built for one list of criterion ids: it is the
 * `outputSchema` the assessor answers in, and the first check of its draft.
 */
export const RUBRIC_NOTE_MAX = 280;

export function rubricDraftSchema<const T extends readonly [string, ...string[]]>(criteria: T) {
  return z.object({
    criteria: z
      .array(
        z.object({
          criterion: z.enum(criteria).describe("The criterion this entry judges, by its id."),
          met: z.boolean().describe("Whether the project meets the criterion."),
          line: z.number().int().min(1).describe("The line of the project this entry is about (1-based)."),
          function: z
            .string()
            .max(120)
            .nullable()
            .describe("The function this entry is about, by its name, or null when it is about no function."),
          note: z
            .string()
            .min(1)
            .max(RUBRIC_NOTE_MAX)
            .describe(
              "One or two plain sentences: what to improve when the criterion is not met, what is done well when it is.",
            ),
        }),
      )
      .describe("One entry per criterion, each criterion exactly once."),
  });
}

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type JsonSchemaObject = { [key: string]: JsonValue };

/** The same schema as JSON Schema: what a serializable step hands the agent as the turn's `outputSchema`. */
export function rubricDraftJsonSchema(criteria: readonly [string, ...string[]]): JsonSchemaObject {
  return z.toJSONSchema(rubricDraftSchema(criteria)) as JsonSchemaObject;
}

export type RubricDraft = z.infer<ReturnType<typeof rubricDraftSchema<readonly [string, ...string[]]>>>;
