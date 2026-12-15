-- The lease of the grading that is asking the assessor for an attempt's rubric (#166). Additive and nullable;
-- exam_attempts keeps its grants and its row-level security (0004): the application role already updates its own
-- attempts.
ALTER TABLE "exam_attempts" ADD COLUMN "assessing_until" timestamp with time zone;
