import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth.ts";
import { BANDS, oneOf } from "./enums.ts";

/**
 * What a content entry is. `item` is the practice bank, `exam_item` and `placement_item` the exam and placement banks
 * (items never shown in a lesson), `exam_form` one fixed version of a band's exam.
 */
export const CONTENT_TYPES = [
  "module",
  "lesson",
  "item",
  "exam_item",
  "exam_form",
  "placement_item",
  "objective",
  "mistake",
] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

/** A draft can change and be deleted; published and retired versions never change (migration 0012). */
export const CONTENT_STATUSES = ["draft", "published", "retired"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

/**
 * One publication: a number that grows by one each time, so a server instance knows whether its copy in memory is
 * current. Not user-owned, no row-level security (migration 0012).
 */
export const contentReleases = pgTable("content_releases", {
  number: integer("number").primaryKey().generatedAlwaysAsIdentity(),
  publishedBy: text("published_by").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull().defaultNow(),
  note: text("note"),
});

/**
 * One version of a piece of curriculum: the part that may be shown (titles, prompts, starters, visible tests, options,
 * lesson text), validated by @pylab/curriculum's content schemas. The secret part of an item lives in `content_keys`.
 * A published version never changes: a correction is a new version, so an exam attempt or a submission that stored
 * the version still points at what the learner saw. At most one published version per id.
 */
export const contentEntries = pgTable(
  "content_entries",
  {
    id: text("id").notNull(),
    version: integer("version").notNull(),
    type: text("type", { enum: CONTENT_TYPES }).notNull(),
    /** Null for what belongs to no band (a beginner mistake). */
    band: text("band", { enum: BANDS }),
    status: text("status", { enum: CONTENT_STATUSES }).notNull().default("draft"),
    /** Where it comes among the entries of its type, in path order (modules, lessons, objectives, item banks). */
    position: integer("position").notNull().default(0),
    public: jsonb("public").$type<Record<string, unknown>>().notNull(),
    /** A user id, or a name for a script or a key (`import`, `author-key:…`); no foreign key, authors outlive accounts. */
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    /** The last automatic check of this version (solution, starter, linear path), as the checker wrote it. */
    verification: jsonb("verification").$type<Record<string, unknown>>(),
    /** The release that published this version; set with the status, kept when it is retired. */
    release: integer("release").references(() => contentReleases.number),
  },
  (t) => [
    primaryKey({ columns: [t.id, t.version] }),
    uniqueIndex("content_entries_one_published_idx").on(t.id).where(sql`${t.status} = 'published'`),
    index("content_entries_status_type_idx").on(t.status, t.type),
    check("content_entries_type_check", oneOf(t.type, CONTENT_TYPES)),
    check("content_entries_band_check", sql`${t.band} is null or ${oneOf(t.band, BANDS)}`),
    check("content_entries_status_check", oneOf(t.status, CONTENT_STATUSES)),
    check("content_entries_version_check", sql`${t.version} >= 1`),
    check("content_entries_release_check", sql`(${t.status} = 'draft') = (${t.release} is null)`),
    check("content_entries_public_check", sql`jsonb_typeof(${t.public}) = 'object'`),
  ],
);

/**
 * The secret part of one item version: reference solution, hidden tests, the right option and its rationale. The
 * application role (withUser, learner requests) has no privilege on it at all; only `content_reader` (withContentKeys:
 * grading, the tutor, the author console) reads it (migration 0012). Same immutability as its entry.
 */
export const contentKeys = pgTable(
  "content_keys",
  {
    entryId: text("entry_id").notNull(),
    version: integer("version").notNull(),
    secret: jsonb("secret").$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.entryId, t.version] }),
    foreignKey({
      columns: [t.entryId, t.version],
      foreignColumns: [contentEntries.id, contentEntries.version],
    }).onDelete("cascade"),
    check("content_keys_secret_check", sql`jsonb_typeof(${t.secret}) = 'object'`),
  ],
);

/**
 * The "author" API keys (#8): a key lets Claude (or a script) write drafts and run their checks, nothing else. Only a
 * hash of the token is stored; the token is shown once, when an admin creates it. A revoked key stops at once: every
 * request looks the key up. No row-level security: read and written by the admin pages and the author API (migration
 * 0018). As for signup_invite, the application role may read, add and change a key but never delete one; what it could
 * read is a hash of a 256-bit token, which cannot be turned back into the token.
 */
export const authorKeys = pgTable(
  "author_keys",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    name: text("name").notNull(),
    /** SHA-256 of the token, hex. */
    tokenHash: text("token_hash").notNull(),
    /** The first characters of the token, to tell keys apart in the admin. Not secret. */
    prefix: text("prefix").notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: text("revoked_by").references(() => user.id, { onDelete: "set null" }),
  },
  (t) => [uniqueIndex("author_keys_token_hash_idx").on(t.tokenHash)],
);
