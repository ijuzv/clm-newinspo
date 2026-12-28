# E2E: Contract Lifecycle

**Goal:** Contract *request* from draft/submit through workflow, e-sign, and promotion into the repository.

**Deep specs:** [`docs/workflow-engine/01-form-submission.md`](../../workflow-engine/01-form-submission.md) onward  
**Modules:** [form-submissions](../modules/form-submissions.md), [form-actions](../modules/form-actions.md), [form-detail](../modules/form-detail.md), [esign](../modules/esign.md)

---

## High-level flow

```
draft ──submit──► submitted → instantiate → pending
                      │
        form-actions: approve / reject / referBack / completeStep
                      ├─ reject ──► rejected
                      ├─ referBack ──► referback ──PUT──► resubmit (resume|restart)
                      └─ approve levels
                            ├─ e-sign level ──► esign-initiated → DocuSeal → next
                            └─ final
                                  ├─ no CP ──► executed ──► promote repository
                                  └─ CP required ──► completed
                                        ├─ online CP ──► executed → promote
                                        └─ offline CP ──► confirm-signed-document → executed → promote
```

---

## Key APIs

| Area | Routes |
|------|--------|
| Submissions | `POST /api/form-submissions/draft`, `PUT .../draft`, `POST /`, `POST /:id/submit`, `PUT /:id`, `POST /:id/amend-submit`, import, `GET /rfp/:id/context` |
| Detail | `GET /api/form-detail/:id`, `POST .../confirm-signed-document` |
| Actions | `POST /api/form-actions` (`approve`\|`reject`\|`referBack`\|`completeStep`), e-sign recovery routes |
| E-sign | `POST /api/esign/initiate-level`, `initiate-final`, `callback`, etc. |

---

## Workflow requirement

Normal create/submit **always** calls `WorkflowInstantiationService.instantiate`.  
Fails if no published setup / no matched levels.

**Non-workflow creates:**

- Draft (no approvals until submit)
- Excel import → `completed` or `executed` with `createdSource: import` (executed promotes immediately)

There is **no** RFP-style `skipWorkflowApprovals` for contracts.

---

## Amend / renew

- **Renew:** repository action returns `parentContractId`; client creates new submission with that parent; promote adds **linked** row under existing root.
- **Amend:** repository returns `submissionId`; `POST .../amend-submit` reuses row, deactivates old approvals, re-instantiates; root → `amended`; linked version updates on re-execute promote.

---

## RFP-linked contract

`GET /api/form-submissions/rfp/:id/context` + `applyRfpContractRules`:

- RFP must be `awarded` with award/proposal/vendor/dept
- Forces vendor, department, budget; stores `rfpSubmissionId`
- One active contract submission per RFP

---

## Source index

- `form-submissions/form-submissions.service.ts`
- `form-submissions/rfp-contract-context.ts`
- `form-actions/form-action-engine/form-action.engine.ts`
- `contract-management/promote-submission-to-contract-repository.ts`
- `esign/esign-callback-workflow.service.ts`
- `libs/workflow/src/lib/constants/status.ts`, `terminal-form-status.ts`
