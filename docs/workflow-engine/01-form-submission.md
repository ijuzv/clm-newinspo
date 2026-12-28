# 01 — Form Submission

**Index:** [README](./README.md)  
**Depends on:** [00 Data model](./00-data-model.md), [02 Workflow instantiation](./02-workflow-instantiation.md)  
**Triggers:** [09 Notifications](./09-notifications.md) (first pending approvers)

**Code:** `apps/client-api/src/app/form-submissions/`  
**Frontend:** `apps/client-web/src/form-builder/api/form-submissions-api.ts`

---

## Purpose

Create or update form data and, on submit, **instantiate the workflow** by inserting `submissionApprovals` rows. This is **Phase 1** of the lifecycle.

---

## API endpoints

| Method | Path | Permission | Behavior |
|--------|------|------------|----------|
| GET | `/api/form-submissions?tabType=` | `VIEW_CONTRACT_PAGE` | List via SQL view functions |
| POST | `/api/form-submissions/draft` | `ADD_CONTRACT_PAGE` | Create draft (**no** workflow) |
| POST | `/api/form-submissions/presign-upload` | `ADD_CONTRACT_PAGE` | S3 presign |
| **POST** | **`/api/form-submissions`** | `ADD_CONTRACT_PAGE` | **Create + submit + start workflow** |
| POST | `/api/form-submissions/:id/submit` | `ADD_CONTRACT_PAGE` | Draft → submitted + workflow |
| POST | `/api/form-submissions/:id/amend-submit` | (amend perms) | Deactivate old approvals; re-instantiate; repository root → `amended` |
| PUT | `/api/form-submissions/:id/draft` | `ADD_CONTRACT_PAGE` | Update draft |
| PUT | `/api/form-submissions/:id` | `DETAILED_CONTRACT_PAGE` | Refer-back resubmit → [11](./11-refer-back-resubmit.md) |
| GET | `/api/form-submissions/rfp/:id/context` | contract create | Prefill from **awarded** RFP — [client-api](../client-api/e2e/09-contract-lifecycle.md) |
| POST | `/api/form-submissions/import/validate`, `/import` | import | Historical rows; **no** instantiate; `executed` may promote |
| GET | `/api/form-submissions/:id` | `DETAILED_CONTRACT_PAGE` | Load submission |
| DELETE | `/api/form-submissions/:id` | `ADD_CONTRACT_PAGE` | Soft-delete draft/rejected |

**No RFP-style `skipWorkflowApprovals` for contracts.** Normal submit always instantiates a published matching map (fails if none). Non-workflow creates: draft, Excel import.

---

## Submit flow

```mermaid
sequenceDiagram
  participant FE as client-web
  participant FS as FormSubmissionsService
  participant WI as WorkflowInstantiationService
  participant DB as PostgreSQL
  participant N as WorkflowNotificationService

  FE->>FS: POST /form-submissions (startWorkflow=true)
  FS->>DB: formSubmissions + formSubmissionResponses
  FS->>FS: attachments / MSA generation
  FS->>WI: instantiate(tx, submissionId, payload)
  WI->>DB: submissionApprovals.createMany
  WI->>DB: formSubmission.status = pending
  FS->>N: notifyFirstPendingApprovers (post-tx)
  FS-->>FE: success
```

### Steps (service)

1. Validate payload against form template
2. Resolve actor from session email → `UserProfile.id`
3. Persist `formSubmissions` + `formSubmissionResponses` (`mapPayloadToResponseRows`)
4. Handle file attachments / MSA document generation
5. If `startWorkflow=true`: call `WorkflowInstantiationService.instantiate()` — see [02](./02-workflow-instantiation.md)
6. Notify first pending approvers — see [09](./09-notifications.md)

---

## What gets stored at submit (workflow-related)

| Concern | Where | Spec |
|---------|-------|------|
| Approval rows | `submissionApprovals` | [02](./02-workflow-instantiation.md), [00](./00-data-model.md) |
| First level SLA deadline | `submissionApprovals.slaExceedsAt` (level 1 only) | [07 SLA](./07-sla.md) |
| RM flag | `isReportingManager=true` on RM levels | [02](./02-workflow-instantiation.md) |
| Delegation flag | `delegationApproval` boolean snapshot only | [05 Delegation](./05-delegation.md) |
| Group mode | `groupApprovalResolution` snapshot | [06 Group decision](./06-group-decision.md) |

**FROZEN:** Do **not** store `delegateUserId` at instantiate. Delegation is resolved on demand at action time.

**FROZEN:** `delegationApproverId` on workflow level is deprecated — always null.

---

## List API (`tabType`)

Uses allowlisted Postgres list functions from `form-detail/constants/tab-types.ts`. Same tab codes as [04 Form detail](./04-form-detail.md).

---

## Refer-back resubmit

When form status is `referback`, requestor updates via `PUT /api/form-submissions/:id`. This does **not** re-instantiate workflow — see [11 Refer-back resubmit](./11-refer-back-resubmit.md).

Workflow-routing fields may be locked on resubmit (`form-submissions.value.mapper.ts` — fields that drive condition evaluation).

---

## Amend / renew / RFP-linked contract

| Path | Behavior |
|------|----------|
| Amend | `POST .../amend-submit` — reuse submission; deactivate old approvals; re-instantiate; see [client-api repository](../client-api/e2e/10-contract-repository.md) |
| Renew | New submission with `parentContractId`; promote adds linked row under parent |
| From award | `rfpSubmissionId` + `rfp-contract-context.ts` forces vendor/dept/budget when RFP is awarded |

On terminal **`executed`**, promote to contract repository (`promote-submission-to-contract-repository.ts`) — [client-api e2e/09–10](../client-api/e2e/09-contract-lifecycle.md).

---

## Error cases

| Condition | Response |
|-----------|----------|
| No active published workflow | Error at instantiate |
| Approvals already exist for submission | Reject duplicate instantiate |
| Invalid payload / template | 400 validation |
| Awarded RFP context incomplete | Error from RFP contract context helpers |

---

## Links to other modules

| After submit… | Next step |
|---------------|-----------|
| Form appears on approver tabs | [04 Form detail](./04-form-detail.md) |
| Approver acts | [03 Form actions](./03-form-actions.md) |
| Condition evaluation detail | [02 Workflow instantiation](./02-workflow-instantiation.md) |
| Full contract e2e | [client-api](../client-api/e2e/09-contract-lifecycle.md) |

---

## Key files

```
apps/client-api/src/app/form-submissions/
├── form-submissions.controller.ts
├── form-submissions.service.ts
├── form-submissions-import.service.ts
├── rfp-contract-context.ts
├── dto/request/save-form-submission.request.dto.ts
├── form-submissions.value.mapper.ts
└── refer-back-resubmit/          → see 11-refer-back-resubmit.md
```
