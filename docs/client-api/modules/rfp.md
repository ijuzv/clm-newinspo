# Module: RFP

**Path:** `apps/client-api/src/app/rfp/`  
**Nest:** `rfp.module.ts`  
**E2E:** [01](../e2e/01-rfp-submission.md), [03](../e2e/03-rfp-publish-vendor-invite.md), [04](../e2e/04-manual-invite-extend-deadline.md), [07](../e2e/07-award-reject-clarification.md)

---

## Purpose

Buyer-side RFP lifecycle: draft/submit, publish workflow act, invite/open/extend, clarifications, cancel, early evaluation start, final-award escalate hook.  
**Award of proposals** lives in `proposal-evaluation/`, not here.

Controllers: `RfpController`, `RfpActionsController`, `RfpDetailController`.

---

## Routes

### `RfpController` (`/api/rfp`)

| Method | Route | Service |
|--------|-------|---------|
| GET | `/` | `list` |
| POST | `/draft` | `createDraft` |
| PUT | `/:id/draft` | `updateDraft` |
| POST | `/:id/submit` | `submitDraft` |
| POST | `/` | `submit` |
| PUT | `/:id` | `updateInReferback` |
| POST | `/:id/cancel` | `RfpCancelService.cancel` |
| POST | `/:id/extend-deadline` | `extendDeadline` |
| POST | `/:id/invite-vendors` | `inviteVendors` |
| POST | `/:id/start-evaluation` | `startEvaluation` |
| POST | `/:id/escalate-final-award` | `escalateFinalAward` |
| POST/GET/PUT | clarifications… | clarification methods |
| GET | `/:id`, `/:id/history`, vendor history | getters |

### Actions

| Method | Route | Engine |
|--------|-------|--------|
| POST | `/api/rfp/actions` | `RfpActionsService` → `RfpActionEngine.dispatch` |

Does **not** share `POST /api/form-actions`.

### Detail

| Method | Route | Service |
|--------|-------|---------|
| GET | `/:id/detail` | `RfpDetailService.getById` |
| GET | `/:id/evaluation-comparison` | comparison |
| GET | `/:rfpId/proposals/:proposalId/detail` | `RfpProposalDetailService` |
| GET | `/:id/attachments.zip` | zip |

---

## Statuses

Canonical: `libs/workflow/.../rfp-status.ts` (re-export `rfp/rfp-status.ts`).

Key fields: `isWorkflowApprovalMapped`, `vendorInvitationSent`, `proposalEvaluationStarted` (`manual`|`system`).

Bypass: `rfp-workflow-bypass.ts` ← `modulePrefixSettings.skipWorkflowApprovals` for `module=rfp`.

---

## Internal layout

| Area | Files |
|------|-------|
| Persist | `rfp.service.ts`, `resolve-rfp-persist-statuses.ts` |
| Publish actions | `actions/rfp-action.engine.ts`, `actions/segments/*` |
| Cancel | `cancel/*` |
| Schedule | `rfp-schedule-sync.ts`, `rfp-deadline.ts` |
| Detail UI flags | `detail/actions.ts`, invite/eval access helpers |
| Clarifications | `rfp-clarifications.ts` |

---

## Dependencies

- `workflow-engine` — instantiate on mapped submit
- `cron` — open/close/manual-invite/RFP SLA; open job also used by invite API
- `proposals` — `ensureOpenProposalSubmission`
- `proposal-evaluation` — start / award (sibling)
- notifications / schedule sync

---

## Change rules

- Changing submit statuses → update `resolve-rfp-persist-statuses` + e2e 01.
- Changing approve→publish → update `rfp-advance.level` + e2e 03.
- Do not route publish approve through form-actions.
