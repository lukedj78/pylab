import { z } from "zod";
import type { Band } from "./levels.ts";

/**
 * The tracks of the curriculum (PRD Decisions 8): the Python ladder P1–P5 and the "Python for AI" track, a branch that
 * leaves the ladder at P3. Each track has its own progress; the week goal and the review count both.
 */
export const trackSchema = z.enum(["python", "ai"]);
export type Track = z.infer<typeof trackSchema>;

/** The modules of the "Python for AI" track, in order: A1 Data … A5 Training a simple model (optional). */
export const aiModuleIdSchema = z.enum(["a1", "a2", "a3", "a4", "a5"]);
export type AiModuleId = z.infer<typeof aiModuleIdSchema>;

/**
 * Where the AI track branches off: the band whose exam opens it. Its modules need nothing beyond this band (no P4 or
 * P5 construct, no module of a later band).
 */
export const AI_TRACK_BRANCHES_FROM = "P3" as const satisfies Band;
