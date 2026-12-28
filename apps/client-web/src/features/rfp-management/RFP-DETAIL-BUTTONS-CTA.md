# RFP Detail Page — Buttons, Conditions & APIs

Source: `pages/rfp-payload-detail-page.tsx`

List context uses `tabType` from URL search: `myRequest` | `myApprovals` | `teamApprovals` | `myApprovedList`.

Most action visibility comes from `rfp.actions` (and a few top-level flags) on the detail payload.

---

## Load APIs

| Hook | Method | Endpoint | When |
|---|---|---|---|
| `useRfpFormDetail` | GET | `/rfp/:id/detail?tabType=…` | Always on page load |
| `useFormTemplate` | GET | form template by `formTemplateId` | When detail has a template |
| `useEvaluationComparison` | GET | `/rfp/:id/evaluation-comparison?tabType=…` | Award comparison modal open, **or** `myApprovals` + `isFinalApprover` + `canAwardProposal` |

---

## Header buttons

| Button | Show when | API / navigation |
|---|---|---|
| **Complete Step** | `actions.isCompleteStep === true` | `POST /rfp/actions` `{ action: 'completeStep', formId }` |
| **Approve** | `tabType === 'myApprovals'` **and** `actions.isApprover` | `POST /rfp/actions` (approve; modal if comments/questionnaire required) |
| **Reject** | Approve conditions **and** `actions.isRejection` | `POST /rfp/actions` (reject) |
| **Refer Back** | Approve conditions **and** `actions.isReferBack` | `POST /rfp/actions` (refer_back) |
| **Complete Evaluation** | `myApprovals` **and** status `under_evaluation` **and** `actions.canCompleteEvaluation` | `POST /proposal-evaluation/rfps/:id/actions` `{ action: 'COMPLETE_ALL' }` |
| **Skip** | `myApprovals` **and** status `under_evaluation` **and** `actions.canSkipEvaluation` | `POST /proposal-evaluation/rfps/:id/actions` `{ action: 'SKIP' }` |
| **Escalate final award** | `actions.canEscalate === true` | `POST /rfp/:id/escalate-final-award` |
| **Edit** | `tabType === 'myRequest'` **and** (`actions.isEdit` **or** status is draft / refer-back) | Navigate to `/rfp-management/$rfpId/edit` |
| **Invite Vendors** | `myRequest` **and** `canInviteVendor` **and** status `published` | `POST /rfp/:id/invite-vendors` |
| **Start Evaluation** | `myRequest` **and** `canStartEvaluationWorkflow` **and** status `open` | `POST /rfp/:id/start-evaluation` |
| **Extend Submission Date** | `myRequest` **and** `actions.canExtendDeadline` | `POST /rfp/:id/extend-deadline` |
| **Create Contract** | status awarded **and** `myRequest` **and** `!actions.hasContractSubmission` | Navigate to `/contracts/new/rfp/$rfpId` |
| **Cancel** (requestor) | `myRequest` **and** `actions.canCancelRfp` | `POST /rfp/:id/cancel` (requestor type) |
| **Cancel** (final approver) | `myApprovals` **and** `canCancelRfp` **and** `isFinalApprover` **and** `canAwardProposal` | `POST /rfp/:id/cancel` (finalApprover type) |
| **Award** | `myApprovals` **and** `isFinalApprover` **and** `canAwardProposal` | Opens comparison → select proposal → award flow |

Tab helpers live in `lib/rfp-list-tabs.ts`:

- Edit only on `myRequest`
- Approve / Reject / Refer Back gated to `myApprovals`
- Awarded view-only proposals on `myRequest`, `teamApprovals`, `myApprovedList`

---

## Related actions (same page, not header)

| Action | Condition | API |
|---|---|---|
| **Evaluate / recommend** (proposal drawer) | Status `under_evaluation`; evaluator columns when `!canAwardProposal`; view-only when awarded on awarded-view-only tabs | `POST /proposal-evaluation/rfps/:id/actions` (`RECOMMEND`, `DO_NOT_RECOMMEND`, `REQUEST_CLARIFICATION`, …) |
| **Select / Award proposal** | Final-approver award flow | `POST /proposal-evaluation/rfps/:id/actions` `{ action: 'AWARD', proposalId, … }` |
| **Respond clarification** | `actions.canRespondClarification === true` | Handled in invitations / clarifications child components |

---

## Action / flag reference

From detail payload (`rfp.actions` unless noted):

| Flag | Used for |
|---|---|
| `isApprover` | Approve / Reject / Refer Back visibility |
| `isRejection` | Reject button |
| `isReferBack` | Refer Back button |
| `isCompleteStep` | Complete Step |
| `isEdit` | Edit (with draft/refer-back status) |
| `isFinalApprover` | Final-award Cancel, Award, banners |
| `canAwardProposal` | Award button, final-approver Cancel, comparison fetch |
| `canCompleteEvaluation` | Complete Evaluation |
| `canSkipEvaluation` | Skip |
| `canEscalate` | Escalate final award |
| `canCancelRfp` | Cancel (requestor or final approver) |
| `canExtendDeadline` | Extend Submission Date |
| `canRespondClarification` | Clarification respond UI |
| `hasContractSubmission` | Hides Create Contract when already linked |
| `canInviteVendor` (top-level) | Invite Vendors |
| `canStartEvaluationWorkflow` (top-level) | Start Evaluation |

---

## Client API wrappers

| Client | File |
|---|---|
| `rfpFormApi.*` | `api/rfp-form-api.ts` |
| `proposalEvaluationApi.act` | `api/proposal-evaluation-api.ts` |
| React Query hooks | `api/queries.ts` |

### Mutation endpoints (summary)

| Function | Endpoint |
|---|---|
| `rfpFormApi.performAction` | `POST /rfp/actions` |
| `rfpFormApi.extendDeadline` | `POST /rfp/:id/extend-deadline` |
| `rfpFormApi.cancel` | `POST /rfp/:id/cancel` |
| `rfpFormApi.escalateFinalAward` | `POST /rfp/:id/escalate-final-award` |
| `rfpFormApi.startEvaluation` | `POST /rfp/:id/start-evaluation` |
| `rfpFormApi.inviteVendors` | `POST /rfp/:id/invite-vendors` |
| `proposalEvaluationApi.act` | `POST /proposal-evaluation/rfps/:id/actions` |
