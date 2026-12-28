# Module: Proposal Evaluation

**Path:** `apps/client-api/src/app/proposal-evaluation/`  
**Base:** `/api/proposal-evaluation`  
**E2E:** [06](../e2e/06-proposal-evaluation.md), [07](../e2e/07-award-reject-clarification.md)

---

## Purpose

Evaluator workflow during RFP `under_evaluation`: per-proposal recommendations, clarifications, level complete/skip, award.

Separate from RFP publish actions and form-actions.

---

## Routes

| Method | Route | Service |
|--------|-------|---------|
| POST | `/rfps/:rfpId/actions` | `ProposalEvaluationActionsService.act` |

Start/escalate live on RFP controller (`startEvaluation`, `escalateFinalAward`).  
Start core: `ProposalEvaluationStartService.startForRfp`.

---

## Actions

`PROPOSAL_EVALUATION_ACTION`: `RECOMMEND`, `DO_NOT_RECOMMEND`, `REQUEST_CLARIFICATION`, `SKIP`, `COMPLETE_ALL`, `AWARD`

- Non-final / final allow-lists in `proposal-evaluation.actions.ts`
- Group: **anyone only**
- Level advance: `evaluation-level-sync.ts` → `syncOpenNextEvaluationLevel`
- Scope: `approval-scope.ts` (`isProposalEvaluation: true`)

---

## Key files

| File | Role |
|------|------|
| `proposal-evaluation-actions.service.ts` | Orchestration |
| `proposal-evaluation-start.service.ts` | Instantiate + PEA rows |
| `proposal-eval-access.ts` | Actor modes / flags |
| `proposal-status.helpers.ts` | Evaluable / selectable / resubmit |
| `complete-all-recommendation.ts` | COMPLETE_ALL gate |
| `dto/parse-body.ts` | Scores / body rules |
| `*-mail.ts` | Pending / award / clarification mails |

---

## Change rules

- Do not add form-style REJECT for proposals without updating award semantics + docs.
- SLA auto-approve crons must **not** silently include eval approvals unless intentionally designed and documented.
- Keep publish vs eval scopes disjoint via `isProposalEvaluation`.
