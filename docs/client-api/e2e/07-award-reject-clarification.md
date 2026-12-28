# E2E: Award / Reject / Clarification

**Goal:** Distinguish publish reject, evaluation award (and implicit proposal reject), and the two clarification channels.

---

## 1. Publish-workflow reject

**API:** `POST /api/rfp/actions` with reject  
**Segment:** `rfp/actions/segments/rfp-reject.segment.ts`

- Current publish approval → rejected
- RFP → `rejected`
- Cancel schedules; `notifyRfpRejected`
- RFP never opens / never evaluates

Requires `isWorkflowApprovalMapped === true`.

---

## 2. Evaluation award (and proposal reject)

**API:** `POST /api/proposal-evaluation/rfps/:rfpId/actions` action `AWARD`  
See [06-proposal-evaluation.md](./06-proposal-evaluation.md).

- Winner: proposal `selected`, PEA `selected`, `rfpAwards` row
- Losers still `under_review`: proposal `rejected`, PEA `rejected`
- RFP → `awarded`
- Vendor award / not-selected mail opens `/proposals/view/:proposalId`. Requestor contract-creation mail opens the RFP on `myRequest`.

There is **no** separate “reject this proposal” evaluation action.

Cancel during evaluation: `POST /api/rfp/:id/cancel` (requestor or final-approver paths) → RFP `cancelled`, deactivate live eval approvals/PEAs, expire invites, and set live proposals (`draft` / `open` / `submitted` / `under_review` / `need_clarification`) to `cancelled`.

---

## 3. Clarifications

### A. Vendor open-RFP questions (`rfpVendorQuestions`)

| API | Who |
|-----|-----|
| `POST /api/rfp/:id/clarifications` | Linked vendor |
| `GET /api/rfp/:id/clarifications` | List |
| `PUT /api/rfp/:id/clarifications/:clarificationId/respond` | Requestor |

Gates (raise): invite not declined/expired; RFP `published`\|`open`; not past evaluation start; proposal not declined/withdrawn.  
Statuses: pending response / answered (`rfp-clarifications.ts`).  
Mail: raised → RFP `myRequest`. Answered → `/proposals/view/:proposalId` when that vendor has a proposal, otherwise `/proposals`.

### B. Evaluator → vendor clarifications (`proposalClarifications`)

| Raise | `REQUEST_CLARIFICATION` on proposal-evaluation actions |
| List | `GET /api/rfp/:id/proposals/:proposalId/clarifications`, `GET .../proposal-clarifications` |
| Respond batch | `POST /api/rfp/:id/proposals/:proposalId/clarifications/respond-batch` |
| Vendor resubmit | `PUT /api/proposals/:id/resubmit` |

On request: proposal → `need_clarification`; PEA stays `under_review` (keeps recommendation). Vendor mail opens `/proposals/view/:proposalId`.  
On vendor response: evaluator mail opens the RFP on `myApprovals`.  
On resubmit: proposal → `under_review`.  
On SKIP/COMPLETE_ALL: `revertNeedClarificationProposals` may move leftover need_clarification → under_review.

---

## Contract from award

Award does **not** auto-create a contract. Client uses:

- `GET /api/form-submissions/rfp/:id/context` — prefill vendor/dept/budget
- Then normal [contract lifecycle](./09-contract-lifecycle.md) with `rfpSubmissionId`

---

## Source index

- `rfp/actions/segments/rfp-reject.segment.ts`
- `rfp/rfp-clarifications.ts`, `rfp/rfp.service.ts` (clarification methods)
- `proposal-evaluation/proposal-evaluation-actions.service.ts` (`runAward`, clarification)
- `form-submissions/rfp-contract-context.ts`
- `rfp/cancel/*`
