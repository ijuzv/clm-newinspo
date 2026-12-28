# 07 — SLA

**Index:** [README](./README.md)  
**Set at:** [02 Workflow instantiation](./02-workflow-instantiation.md) (first level), [03 Form actions — advance](./03-form-actions.md) (subsequent levels); RFP publish advance / eval level sync reuse `computeSlaExceedsAt`  
**Blocked by:** [08 E-sign](./08-esign.md) (TODO: start after sign complete)  
**Reset on:** [11 Refer-back resubmit](./11-refer-back-resubmit.md)

**Code:**
- `libs/workflow/src/lib/instantiation/approval-plan.ts` → `computeSlaExceedsAt()`
- `form-actions/.../segments/advance.level.ts` → `openNextUpcomingLevel()`
- `apps/client-api/src/app/cron/jobs/sla-auto-approve.job.ts` — **contract**
- `apps/client-api/src/app/cron/jobs/sla-escalate.job.ts` — **contract**
- `apps/client-api/src/app/cron/jobs/rfp-sla-auto-approve.job.ts` — **RFP publish**
- `apps/client-api/src/app/cron/jobs/rfp-sla-escalate.job.ts` — **RFP publish**

---

## Purpose

Enforce time limits per workflow level. When SLA is enabled on a level, `slaExceedsAt` defines the deadline for action on that level.

Snapshotted SLA fields are the same for contract and RFP subjects. **Cron / schedule job families differ by subject** (see below).

---

## Snapshotted fields (per approval row)

From workflow level options at instantiate — see [00 Data model](./00-data-model.md):

| Field | Meaning |
|-------|---------|
| `slaEnabled` | Whether SLA applies to this level |
| `slaDuration` | Numeric duration |
| `slaUnit` | `hours`, `days`, `weeks` |
| `slaExceedsAt` | Computed deadline (null until level is active) |
| `slaAutoApproveEnabled` | Cron auto-approves when past deadline |
| `slaEsclateToManager` | Cron notifies managers when past deadline |
| `slaEsclateNotificationSent` | Escalation sent flag |
| `isAutoApproved` | Set true when cron auto-approves |

---

## When `slaExceedsAt` is set

| Event | Which level | Spec |
|-------|-------------|------|
| Contract / RFP instantiate | First `pending` level only | [02](./02-workflow-instantiation.md) |
| Contract level approved, next opened | Next `upcoming` → `pending` | [03](./03-form-actions.md) `openNextUpcomingLevel()` |
| RFP publish level approved | Next via `completeApprovedRfpLevel` / open next | [client-api RFP](../client-api/modules/rfp.md) |
| Eval level advanced | Next via `syncOpenNextEvaluationLevel` | [client-api evaluation](../client-api/e2e/06-proposal-evaluation.md) |
| Refer-back restart | First level on resubmit | [11](./11-refer-back-resubmit.md) |
| Refer-back resume | Refer-back level only | [11](./11-refer-back-resubmit.md) |
| E-sign recovery restart | Reset level gets new deadline | [10](./10-esign-recovery.md) |

**Computation:** `computeSlaExceedsAt(options, now)` — adds duration × unit to `now`.

---

## E-sign interaction (TODO)

**Current behavior:** SLA starts when level opens (including when entering `esign-initiated`).

**Target behavior (FROZEN intent, not yet implemented):**
- If level has e-sign, SLA for **next** level should start after `esignCompletedAt`, not at e-sign initiation
- TODO marker: `advance.level.ts`

See [08 E-sign](./08-esign.md).

---

## Subject scopes (as implemented)

| Scope | Auto-approve job | Escalate job | Advance helper |
|-------|------------------|--------------|----------------|
| Contract (`submissionId`) | `POST /api/cron/sla-auto-approve` | `POST /api/cron/sla-escalate` | `completeApprovedLevel` |
| RFP publish (`rfpSubmissionId`, `isProposalEvaluation: false`, RFP `pending_approval`) | `POST /api/cron/rfp/sla-auto-approve` | `POST /api/cron/rfp/sla-escalate` | `completeApprovedRfpLevel` |
| Proposal evaluation (`isProposalEvaluation: true`) | **None** | **None** | Human `COMPLETE_ALL` / `SKIP` / `AWARD` only |

**FROZEN:** Do not point form SLA cron at RFP rows or evaluation rows. Do not assume evaluation auto-approves when SLA expires.

RFP publish SLA detail: [client-api e2e/08](../client-api/e2e/08-cron-jobs.md), [e2e/02](../client-api/e2e/02-workflow-map.md).

---

## Cron: contract auto-approve

**File:** `sla-auto-approve.job.ts`

**Conditions (all required):**
- Approval has `submissionId` (form subject)
- `approvalStatus = pending`
- `slaAutoApproveEnabled = true`
- `now > slaExceedsAt`
- `esignEnabled = false` (no auto-approve while e-sign configured)

**Action:**
- Calls `completeApprovedLevel({ isAutoApproved: true })` — same path as human approve
- Opens next level + SLA — [03 Form actions](./03-form-actions.md)
- Notifications: `auto_approved` + next `pending` — [09 Notifications](./09-notifications.md)

---

## Cron: contract escalate

**File:** `sla-escalate.job.ts`

**Conditions:**
- Past `slaExceedsAt`
- `slaEsclateToManager = true`
- Escalation not yet sent
- Waiting statuses include pending / esign-initiated (see job)

**Action:**
- Notify managers/admins with `escalated` template — [09 Notifications](./09-notifications.md)
- Set `slaEsclateNotificationSent = true`

Does **not** auto-approve the level.

---

## Cron: RFP publish auto-approve / escalate

**Files:** `rfp-sla-auto-approve.job.ts`, `rfp-sla-escalate.job.ts`

- Candidates: `rfpSubmissionId` set, `isProposalEvaluation: false`, RFP status `pending_approval`
- Auto-approve calls `completeApprovedRfpLevel` (may publish RFP + schedule sync + mails)
- Escalate notifies only (same pattern as form escalate)

---

## Per-record scheduling (production)

At exact due time, **EventBridge Scheduler** enqueues one SQS message per job; `scheduled-jobs-worker` calls the same `processOne` logic as cron.

| Job | Schedule name pattern | Message `recordId` |
|-----|----------------------|-------------------|
| Form auto-approve | `{clientSlug}-sla-auto-{approvalId}` | `submissionApprovals.id` |
| Form escalate | `{clientSlug}-sla-esc-{approvalId}` | `submissionApprovals.id` |
| RFP publish auto-approve | `{clientSlug}-rfp-aa-{approvalId}` | `submissionApprovals.id` |
| RFP publish escalate | `{clientSlug}-rfp-esc-{approvalId}` | `submissionApprovals.id` |
| Delegate expire | `{clientSlug}-delegate-exp-{mappingId}` | `delegateUserMapping.id` |
| Contract expire | `{clientSlug}-contract-exp-{contractId}` | `contractDetails.id` |
| Contract activate (upcoming renewal) | `{clientSlug}-contract-act-{contractId}` | `contractDetails.id` (parent) |
| RFP open / close / vendor reminder | `{clientSlug}-rfp-open|close|vrem-{rfpId}` | `rfpSubmissions.id` |

**Hooks:** schedules upserted/cancelled post-commit when SLA opens, RFP publish/extend/open, delegate until dates change, or contracts are promoted/status-changed. See `apps/client-api/src/app/scheduled-jobs/`.

**Fallback batch cron (subset):**  
`POST /api/cron/sla-auto-approve`, `sla-escalate`, `rfp/sla-auto-approve`, `rfp/sla-escalate`, `delegate-mappings/expire`, `contract-repository/expire`, `contract-repository/activate-upcoming`, plus RFP open/close/manual-invite — full list in [client-api e2e/08](../client-api/e2e/08-cron-jobs.md).

**One-time backfill (future rows only):** `npx tsx apps/client-api/src/scripts/backfill-scheduled-jobs.ts`

**Ops:** failed SQS messages land in DLQ; replay or run manual cron. See [`docs/scheduled-jobs-ops.md`](../scheduled-jobs-ops.md). Local dev: `SCHEDULER_ENABLED=false`.

---

## Scheduling helpers

`scheduled-jobs.helpers.ts`:

- `shouldScheduleSlaAutoApprove` — SLA on, auto-approve on, **no e-sign**, pending, future `slaExceedsAt`
- `shouldScheduleSlaEscalate` — SLA on, escalate on, not yet sent, pending|esign-initiated, future exceeds

RFP publish uses parallel helpers / sync paths in `ScheduledJobsService` for `RFP_SLA_*` jobs when RFP is `pending_approval`.

---

## Links

| Topic | Spec |
|-------|------|
| First SLA at instantiate | [02](./02-workflow-instantiation.md) |
| Open next level | [03](./03-form-actions.md) |
| Auto-approved notification | [09](./09-notifications.md) |
| RFP / eval scenarios | [client-api](../client-api/README.md) |
