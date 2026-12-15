import { type ItemKind, itemKinds, type Skill } from "@pylab/contracts";
import { z } from "zod";

export {
  type Band,
  bandSchema,
  type ItemKind,
  itemKindSchema,
  type Skill,
  skillSchema,
} from "@pylab/contracts";

/** The skill each kind of item gives evidence for (from @pylab/contracts). */
export const ITEM_KIND_SKILL: Readonly<Record<ItemKind, Skill>> = Object.fromEntries(
  Object.entries(itemKinds).map(([kind, { skill }]) => [kind, skill]),
) as Record<ItemKind, Skill>;

/**
 * The id prefix of each kind of item: `<prefix>-<band>-<nn>`, e.g. `out-p1-07`; an item of the "Python for AI" track
 * names its module instead of a band, `ex-a1-03`.
 */
export const ITEM_KIND_PREFIX: Readonly<Record<ItemKind, string>> = {
  multiple_choice: "mc",
  predict_output: "out",
  complete_line: "fill",
  code_exercise: "ex",
  fix_bug: "bug",
};

/**
 * An item id. Ids are permanent: the app stores which ids a learner has seen and solved, so a rewritten item takes a
 * new id and the old one is removed, never reused.
 */
export const itemIdSchema = z.string().regex(/^(mc|out|fill|ex|bug)-(p|a)[1-5]-\d{2,3}$/);

/**
 * An objective id, `<band>.<area>.<n>` (e.g. `P1.LOP.3`), or `<module>.<area>.<n>` on the AI track (`A1.DAT.2`).
 * Stable, like item ids.
 */
export const objectiveIdSchema = z.string().regex(/^(P|A)[1-5]\.[A-Z]{3}\.[1-9]\d*$/);

/**
 * A lesson id, `<band>-m<module>-l<lesson>`, or a module project, `<band>-m<module>-project`. On the AI track the
 * module is the prefix: `a1-l2`, `a1-project`.
 */
export const lessonIdSchema = z.string().regex(/^(p[1-5]-m\d+|a[1-5])-(l\d+|project)$/);

/** A Python module id, `p3-m2`. */
export const pythonModuleIdSchema = z.string().regex(/^p[1-5]-m\d+$/);
