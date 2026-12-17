export * from "./client.ts";
export {
  type AccountExport,
  accountRepository,
  type PasskeySummary,
  USER_DATA_TABLES,
} from "./repositories/account.ts";
export {
  type AdminAuditAction,
  type AdminAuditEntry,
  adminAuditRepository,
  type NewAdminAuditRow,
} from "./repositories/admin-audit.ts";
export {
  ADMIN_USER_FILTERS,
  type AdminUserAccess,
  type AdminUserFilter,
  type AdminUserRow,
  adminUsersRepository,
} from "./repositories/admin-users.ts";
export {
  type AiUsageDay,
  type AiUsageGroup,
  type AiUsageMonth,
  type AiUsageRow,
  type AiUsageWeek,
  aiUsageRepository,
  monthBounds,
  type NewAiUsageRow,
} from "./repositories/ai-usage.ts";
export { type AuthorKeyRow, authorKeyRepository } from "./repositories/author-keys.ts";
export { billingRepository, type SubscriptionRow, type SubscriptionSync } from "./repositories/billing.ts";
export {
  type AuthorDraft,
  ContentPublishError,
  type ContentRow,
  contentRepository,
  type DraftRow,
  type NewContentDraft,
  type PublishedContent,
} from "./repositories/content.ts";
export {
  type ContentCheckRunRow,
  contentCheckRepository,
  type NewContentCheckRun,
} from "./repositories/content-checks.ts";
export {
  type AiProjectCallRow,
  type AiProjectReservation,
  type AiProjectRunSummary,
  aiProjectCallRepository,
  type ExamAttemptRow,
  ExamConflictError,
  type ExamGrade,
  type ExamResponseRow,
  type ExamRubricRunRow,
  examRepository,
  type NewExamAttempt,
  type NewExamResponse,
  type NewExamRubricRun,
} from "./repositories/exam.ts";
export { type IdentityPatch, type IdentityRow, identityRepository } from "./repositories/identity.ts";
export {
  type MetricsAccount,
  type MetricsFacts,
  type MetricsInvite,
  metricsRepository,
} from "./repositories/metrics.ts";
export { type LearnerMilestoneRow, milestoneRepository } from "./repositories/milestones.ts";
export {
  type NewPlacementResponse,
  type PlacementAttemptRow,
  PlacementConflictError,
  type PlacementResponseRow,
  type PlacementSkill,
  placementRepository,
} from "./repositories/placement.ts";
export {
  hintRepository,
  type ItemAnswerRow,
  type ItemOutcome,
  itemAnswerRepository,
  type LessonProgressRow,
  lessonProgressRepository,
  MAX_HINTS,
  practiceHistoryRepository,
} from "./repositories/practice.ts";
export { type ProfilePatch, type ProfileRow, profileRepository } from "./repositories/profiles.ts";
export { type PurgeResult, retentionRepository } from "./repositories/retention.ts";
export {
  type NewReviewCardRow,
  type NewReviewLogRow,
  type ReviewCardRow,
  type ReviewLogRow,
  type ReviewMemoryPatch,
  reviewRepository,
} from "./repositories/review.ts";
export { sandboxMonth, sandboxUsageRepository } from "./repositories/sandbox-usage.ts";
export { settingsRepository } from "./repositories/settings.ts";
export {
  type ClaimResult,
  INVITE_CODE_LENGTH,
  type InviteLookup,
  type InviteRow,
  type InviteStatus,
  normalizeEmail,
  normalizeInviteCode,
  signupRepository,
} from "./repositories/signup.ts";
export {
  type CodeSubmissionRow,
  codeSubmissionRepository,
  type NewCodeSubmission,
} from "./repositories/submissions.ts";
export { type TrackProgressRow, trackProgressRepository } from "./repositories/tracks.ts";
export { dailyUsageRepository, usageDay } from "./repositories/usage.ts";
export type { ContentStatus, ContentType } from "./schema/content.ts";
export type { SubmissionContext, SubmissionRunner } from "./schema/enums.ts";
export type { AiProjectCallStatus, ExamTrack } from "./schema/exam.ts";
export * as schema from "./schema/index.ts";
export type { SubmissionTestResult } from "./schema/submissions.ts";
export type { BranchTrack } from "./schema/tracks.ts";
