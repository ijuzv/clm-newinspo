# E2E: Proposal Evaluation → Award

**Goal:** Move an open RFP into `under_evaluation`, run evaluation workflow levels (per-proposal PEA rows), then award.

**Module:** [../modules/proposal-evaluation.md](../modules/proposal-evaluation.md)  
**Actions API:** `POST /api/proposal-evaluation/rfps/:rfpId/actions`

---

## Entering evaluation

### Cron / deadline

`POST /api/cron/rfp/close-submissions` → `CloseRfpSubmissionsJob`

- Past-deadline `open` RFPs:
  - Only idle proposals → `no_proposals_received`
  - Else → `closed` → `under_evaluation`, `proposalEvaluationStarted = system`
- Sweep: leftover `closed` / `under_evaluation` without workflow → start

### Manual early start

`POST /api/rfp/:id/start-evaluation` → requestor only, status `open`, ≥1 `submitted` proposal  
→ `CloseRfpSubmissionsJob.startEvaluationEarly` (`proposalEvaluationStarted = manual`) + vendor window-closed mails

### Start service

`ProposalEvaluationStartService.startForRfp`:

1. Preconditions: RFP `under_evaluation`, `proposalTemplateId`, `createdBy`, ≥1 submitted proposal, no existing eval approvals.
2. `WorkflowInstantiationService.instantiate({ rfpSubmissionId, isProposalEvaluation: true, formTemplateId: proposalTemplateId, payload: {} })`.
3. For each approval × each submitted proposal → `proposalEvaluationApproval` (`pending` on first level, else `upcoming`).
4. Submitted proposals → `under_review`.
5. Notify first pending evaluators.

Scope flag: `RFP_EVALUATION_APPROVAL_SCOPE = { isProposalEvaluation: true }` — never collide with publish chain.

---

## Actions

Constants: `PROPOSAL_EVALUATION_ACTION`

| Action | Proposal-scoped? | Advances shared level? |
|--------|------------------|------------------------|
| `RECOMMEND` | yes | no |
| `DO_NOT_RECOMMEND` | yes | no |
| `REQUEST_CLARIFICATION` | yes | no |
| `SKIP` | bulk | yes (`syncOpenNextEvaluationLevel`) |
| `COMPLETE_ALL` | bulk | yes (requires all PEAs recommended) |
| `AWARD` | yes | ends workflow (final approver) |

**No** standalone REJECT/APPROVE. Non-winners are rejected inside `AWARD`.

Group quorum: **anyone only** for evaluation.

Access: `proposal-eval-access.ts` — own_role / delegate / admin modes; final vs non-final allow-lists in `proposal-evaluation.actions.ts` (final includes recommend suite + `AWARD`).

---

## Level advance

`evaluation-level-sync.ts` → `syncOpenNextEvaluationLevel`:

- When all non-withdrawn PEA rows are terminal (`completed` \| `skipped` \| `withdrawn` \| `selected` \| `rejected`):
  - Approve current `submissionApprovals` row
  - Open next upcoming → pending + PEA upcoming→pending
  - Recompute `slaExceedsAt` on next (informational; no eval SLA auto-approve cron)

---

## Award (`runAward`)

Final approver only:

1. Winner PEA → `selected`; other PEAs → `rejected`
2. Approval → `approved`
3. Create `rfpAwards` (`awarded`)
4. Winner proposal → `selected`; other `under_review` → `rejected`
5. RFP → `awarded`
6. Award emails

### Escalate final award (nudge only)

`POST /api/rfp/:id/escalate-final-award` — admin/delegate_admin on pending final eval level; **no** status change.

---

## AI reports (read-only)

Submitting a proposal queues its files through the document worker and starts one `proposalAssessments` row. The worker writes a gap finding per RFP requirement field and, when `rfpEvaluationCriteria` has rows, a suggested score per criterion. Each explanation is one plain sentence and matches meaning, so different wording still counts as met when the proposal covers the ask. Weighted totals are `(score / 100) * weight` on read. Extras beyond the criteria are stored on `additionalBenefits` and shown under the scorecard; they do not change the total. The evaluation drawer Compliance tab and the proposals table AI score column show the result. They do not change proposal status or `proposalEvaluationScores`. Reports already saved stay as they are until that proposal is assessed again.

---

## Status graph

```
open ──cron/manual──► closed ──► under_evaluation ──► awarded
open ──no submitted──► no_proposals_received
```

---

## Source index

- `cron/jobs/close-rfp-submissions.job.ts`
- `rfp/rfp.service.ts` — `startEvaluation`, `escalateFinalAward`
- `proposal-evaluation/proposal-evaluation-start.service.ts`
- `proposal-evaluation/proposal-evaluation-actions.service.ts`
- `proposal-evaluation/evaluation-level-sync.ts`
- `proposal-evaluation/approval-scope.ts`
