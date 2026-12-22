// Every data shape in the project, defined once. Zod checks them while the program runs,
// and z.infer turns the same definition into a TypeScript type.
// Shapes we store are strict: an unknown field is an error, never silently dropped.
import { z } from 'zod'

export const MAX_FILES = 100
export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const MAX_PAGES = 10

const id = z.string().min(1).max(100)

// ---- Jobs ----

export const Criterion = z.strictObject({
  id,
  label: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1).max(1000),
  weight: z.int().min(1).max(5),
  required: z.boolean(),
})
export type Criterion = z.infer<typeof Criterion>

export const JobInput = z.strictObject({
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().min(100, 'A full job description is needed').max(20_000),
  status: z.enum(['OPEN', 'CLOSED']),
  criteria: z
    .array(Criterion)
    .min(4)
    .max(8)
    .refine((list) => new Set(list.map((c) => c.id)).size === list.length, 'Criterion ids must be unique'),
})
export type JobInput = z.infer<typeof JobInput>

export const Job = JobInput.omit({ criteria: true }).extend({
  _id: id,
  rubric: z.strictObject({ version: z.int().min(1), criteria: JobInput.shape.criteria }),
  createdAt: z.date(),
})
export type Job = z.infer<typeof Job>

// ---- Batches ----

// Sizes only: a file name often contains the candidate's name.
export const BatchInput = z.strictObject({
  fileSizes: z.array(z.int().min(1).max(MAX_FILE_BYTES)).min(1).max(MAX_FILES),
})

export const Batch = z.strictObject({
  _id: id,
  jobId: id,
  source: z.enum(['upload', 'ats']),
  createdBy: id,
  createdAt: z.date(),
})
export type Batch = z.infer<typeof Batch>

// Firestore, batches/{id}
export const BatchProgress = z.strictObject({
  total: z.int(),
  parsed: z.int(),
  ready: z.int(),
  failed: z.int(),
  pausedUntil: z.date().nullable(),
  updatedAt: z.date(),
})
export type BatchProgress = z.infer<typeof BatchProgress>

// ---- What the engines find in a resume ----

const Box = z.tuple([z.number(), z.number(), z.number(), z.number()]) // x0, y0, x1, y1

export const Word = z.strictObject({ text: z.string(), box: Box })
export type Word = z.infer<typeof Word>

export const Line = z.strictObject({ page: z.int(), words: z.array(Word) })
export type Line = z.infer<typeof Line>

export const Hidden = z.strictObject({
  page: z.int(),
  box: Box,
  wordCount: z.int().min(1),
  reason: z.enum(['TINY', 'LOW_CONTRAST', 'INVISIBLE', 'LOW_INK', 'OFF_PAGE', 'OVERPRINTED', 'OCR_MISMATCH']),
})
export type Hidden = z.infer<typeof Hidden>

export const Signal = z.strictObject({
  kind: z.enum(['HIDDEN_TEXT', 'REUSED_TEMPLATE', 'OVERLAPPING_JOBS', 'DISPOSABLE_EMAIL']),
  strength: z.enum(['strong', 'weak']),
  detail: z.string(),
})
export type Signal = z.infer<typeof Signal>

export const Result = z.strictObject({
  criterionId: id,
  status: z.enum(['EVIDENCED', 'PARTIAL', 'NOT_FOUND']),
  value: z.string().nullable(),
  quote: z.string().nullable(),
  page: z.int().nullable(),
  boxes: z.array(Box),
  note: z.string().nullable(),
})
export type Result = z.infer<typeof Result>

export const Question = z.strictObject({ criterionId: id, text: z.string().min(1) })
export type Question = z.infer<typeof Question>

// What the model, or the offline matcher, has to answer. Nothing in it is trusted until the quotes are checked.
export const Answer = z.strictObject({
  results: z.array(Result.pick({ criterionId: true, status: true, value: true, quote: true })),
  questions: z.array(Question),
})
export type Answer = z.infer<typeof Answer>

export const Coverage = z.strictObject({
  rulesVersion: z.string(),
  percent: z.number().min(0).max(100),
  requiredMet: z.int(),
  requiredTotal: z.int(),
  missing: z.array(id), // the must-haves without full evidence
})
export type Coverage = z.infer<typeof Coverage>

// ---- Decisions ----

// A fixed list, because the reason goes into the ledger, which must never hold free text about a person.
export const RejectReason = z.enum(['MUST_HAVE_MISSING', 'EVIDENCE_TOO_WEAK', 'INTEGRITY_CONCERN', 'POSITION_FILLED', 'CANDIDATE_WITHDREW', 'OTHER'])

export const Decision = z.strictObject({
  id,
  action: z.enum(['ADVANCE', 'CLARIFY', 'HOLD', 'REJECT']),
  reason: RejectReason.nullable(),
  by: id,
  at: z.date(),
  reviewMs: z.int().min(0),
  rubricVersion: z.int().min(1),
}) // the note lives in the vault
export type Decision = z.infer<typeof Decision>

// What the browser sends. It makes up the id, so a double click is one decision.
// It also says which rubric version was on the screen.
export const DecisionInput = Decision.omit({ by: true, at: true })
  .extend({ id: z.uuid(), note: z.string().trim().max(2000).optional() })
  .refine(({ action, reason }) => (action === 'REJECT') === (reason !== null), 'Reject needs a reason, and only Reject has one')
  .refine(({ reason, note }) => reason !== 'OTHER' || note, 'Explain the reason "other" in the note')

// ---- Applications: one resume for one job ----

export const Status = z.enum(['UPLOADING', 'QUEUED', 'PARSED', 'READY', 'DECIDED', 'FAILED', 'ERASED'])
export type Status = z.infer<typeof Status>

// The optional fields are filled in step by step as the resume moves through the system.
export const Application = z.strictObject({
  _id: id,
  jobId: id,
  batchId: id,
  status: Status,
  createdAt: z.date(),
  externalEventId: id.optional(), // set when an ATS sent the resume
  failure: z.string().optional(), // why the status is FAILED
  // saved by the parser
  digest: z.string().optional(), // SHA-256 of the file
  pages: z.array(z.strictObject({ width: z.number(), height: z.number() })).optional(), // in points, like every box
  nameFound: z.boolean().optional(),
  lines: z.array(Line).optional(), // masked
  hidden: z.array(Hidden).optional(),
  signals: z.array(Signal).optional(),
  band: z.enum(['CLEAR', 'REVIEW', 'HIGH_RISK']).optional(),
  // saved by the worker
  rubricVersion: z.int().optional(),
  criteria: JobInput.shape.criteria.optional(), // the rubric of that version, because the job keeps only its newest
  results: z.array(Result).optional(),
  coverage: Coverage.optional(),
  questions: z.array(Question).optional(),
  extractedBy: z.string().optional(), // model name, or "offline"
  extractedVersion: z.int().optional(), // the rubric version the evidence was read with; new weights don't change it
  // saved when a person decides
  decision: Decision.optional(),
})
export type Application = z.infer<typeof Application>

// Fingerprint used to find reused templates
export const Signature = z.strictObject({
  applicationId: id,
  minhash: z.array(z.int()).length(128),
  bandKeys: z.array(z.string()).length(32),
  nameHash: z.string().nullable(),
  emailHash: z.string().nullable(),
})
export type Signature = z.infer<typeof Signature>

// ---- Ledger ----

export const LedgerRecord = z.strictObject({
  seq: z.int().min(1),
  key: z.string(),
  event: z.enum(['INGESTED', 'SANITIZED', 'MASKED', 'EXTRACTED', 'RUBRIC_EVALUATED', 'HUMAN_DECISION', 'ERASED']),
  applicationId: id,
  at: z.string(), // ISO time as text, so hashing it is the same everywhere
  data: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
  prevHash: z.string(),
  hash: z.string(),
  signature: z.string(),
})
export type LedgerRecord = z.infer<typeof LedgerRecord>

// A record before it is hashed and signed
export type LedgerContent = Omit<LedgerRecord, 'hash' | 'signature'>

// ---- Vault: always encrypted ----

export const VaultKey = z.strictObject({ applicationId: id, wrappedKey: z.string() })
export type VaultKey = z.infer<typeof VaultKey>

export const VaultPerson = z.strictObject({
  applicationId: id,
  iv: z.string(),
  tag: z.string(),
  data: z.string(), // a Person as JSON, encrypted with AES-256-GCM
})
export type VaultPerson = z.infer<typeof VaultPerson>

export const Person = z.strictObject({
  name: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  lines: z.array(Line), // not masked
  hiddenText: z.array(z.string()), // same order as Application.hidden
  notes: z.array(z.strictObject({ decisionId: id, text: z.string() })),
})
export type Person = z.infer<typeof Person>

// ---- Filters of the candidate list, from the address bar ----

export const ListFilter = z.strictObject({
  status: Status.optional(),
  band: Application.shape.band,
  batchId: id.optional(),
  sort: z.enum(['arrival', 'coverage']).default('arrival'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
})

// ---- Messages ----

export const QueueMessage = z.strictObject({ applicationId: id })

// Not strict: a real ATS sends more fields than we need.
export const WebhookEvent = z.object({
  eventId: id,
  jobId: id,
  file: z.string().min(1), // the PDF, in base64
  candidateName: z.string().trim().min(1).max(200).optional(),
})
