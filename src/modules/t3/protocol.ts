import { Schema } from "effect";

// Decode only activity fields. Titles, messages and provider details are discarded.
const MaybeText = Schema.NullOr(Schema.String);
const ThreadSchema = Schema.Struct({
  id: Schema.String,
  status: Schema.String,
  latestRunId: MaybeText,
  latestRunCompletedAt: Schema.optional(MaybeText),
  lastVisitedAt: Schema.optional(MaybeText),
  latestRunStopRequested: Schema.optional(Schema.Boolean),
  activeRunId: MaybeText,
  activityRunStatus: Schema.optional(MaybeText),
  blockedOnThreadWait: Schema.optional(Schema.Boolean),
  pendingRuntimeRequest: Schema.NullOr(Schema.Struct({ kind: Schema.String })),
  pendingBackgroundTasks: Schema.optional(
    Schema.Array(
      Schema.Struct({
        taskId: Schema.String,
        kind: Schema.optional(Schema.String),
        awaited: Schema.optional(Schema.Boolean),
      }),
    ),
  ),
  lineage: Schema.Struct({
    relationshipToParent: MaybeText,
    sideChat: Schema.optional(Schema.Boolean),
  }),
  delegatedFrom: Schema.optional(
    Schema.Struct({ environmentId: Schema.String, threadId: Schema.String }),
  ),
  settledAt: MaybeText,
  archivedAt: MaybeText,
});
export type Thread = typeof ThreadSchema.Type;
const Sequence = Schema.Number.check(
  Schema.isInt(),
  Schema.isGreaterThanOrEqualTo(0),
);
const Location = Schema.Literals(["active", "archive"]);
const EventSchema = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("snapshot"),
    snapshot: Schema.Struct({
      schemaVersion: Schema.Literal(2),
      snapshotSequence: Sequence,
      threads: Schema.Array(ThreadSchema),
      archivedThreads: Schema.Array(ThreadSchema),
    }),
    resolvedRepositoryIdentityRoots: Schema.optional(
      Schema.Array(Schema.String),
    ),
  }),
  Schema.Struct({ kind: Schema.Literal("synchronized") }),
  Schema.Struct({ kind: Schema.Literal("snapshot-required") }),
  Schema.Struct({
    kind: Schema.Literal("thread.updated"),
    sequence: Sequence,
    location: Location,
    thread: ThreadSchema,
  }),
  Schema.Struct({
    kind: Schema.Literal("thread.removed"),
    sequence: Sequence,
    location: Location,
    threadId: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal("project.updated"),
    sequence: Sequence,
  }),
  Schema.Struct({
    kind: Schema.Literal("project.removed"),
    sequence: Sequence,
  }),
]);
export type ShellEvent = typeof EventSchema.Type;
export const decodeEvent = Schema.decodeUnknownSync(EventSchema);
export const decodeFrame = Schema.decodeUnknownSync(
  Schema.Struct({
    _tag: Schema.String,
    requestId: Schema.optional(Schema.String),
    values: Schema.optional(Schema.Array(Schema.Unknown)),
  }),
);
export const decodeConfig = Schema.decodeUnknownSync(
  Schema.Struct({
    type: Schema.Literal("snapshot"),
    config: Schema.Struct({
      environment: Schema.Struct({
        serverVersion: Schema.String,
        orchestrationProtocolVersion: Schema.Literal(2),
      }),
      shellResumeCompletionMarker: Schema.Literal(true),
    }),
  }),
);
export const decodeTicket = Schema.decodeUnknownSync(
  Schema.Struct({ ticket: Schema.String }),
);
export const decodeSession = Schema.decodeUnknownSync(
  Schema.Struct({
    authenticated: Schema.Literal(true),
    scopes: Schema.Array(Schema.String),
    permissions: Schema.optional(Schema.Array(Schema.String)),
  }),
);
