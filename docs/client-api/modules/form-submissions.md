# Module: Form Submissions

**Path:** `apps/client-api/src/app/form-submissions/`  
**Base:** `/api/form-submissions`  
**E2E:** [09-contract-lifecycle.md](../e2e/09-contract-lifecycle.md)  
**Deep spec:** [`docs/workflow-engine/01-form-submission.md`](../../workflow-engine/01-form-submission.md)

---

## Purpose

Contract **request** lifecycle: draft, submit, refer-back update, amend, Excel import, RFP award prefill. Not RFP submissions.

---

## Routes (core)

| Method | Route | Effect |
|--------|-------|--------|
| GET | `/` | List by tab |
| POST | `/draft` | Create draft |
| PUT | `/:id/draft` | Update draft |
| POST | `/` | Create + submit + workflow |
| POST | `/:id/submit` | Draft → submit + workflow |
| PUT | `/:id` | Refer-back update / resubmit |
| POST | `/:id/amend-submit` | Amend path |
| GET | `/rfp/:id/context` | Award prefill |
| POST | `/presign-upload` | S3 upload URL |
| POST | `/import/validate`, `/import` | Historical import (no workflow) |
| GET | `/:id` | Load |
| DELETE | `/:id` | Soft-delete draft/rejected |

Also: ask-ai subcontroller under same prefix.

---

## Workflow

Submit always instantiates published workflow (unless import).  
After instantiate: status `pending`, notify approvers, SLA schedule sync.  
Refer-back resubmit (`PUT /:id`) writes parent columns with the existing submission meta mapping and does not re-instantiate workflow.

RFP rules: `rfp-contract-context.ts` — awarded RFP only; forces vendor/dept/budget; `rfpSubmissionId` on row.

---

## Change rules

Coordinate with form-actions, form-detail, promote-to-repository, and workflow-engine docs when changing submit/amend/import status paths.
