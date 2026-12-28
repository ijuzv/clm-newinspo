# 02 — Workflow Instantiation

**Index:** [README](./README.md)  
**Called from:** [01 Form submission](./01-form-submission.md); also RFP submit / proposal-evaluation start — see [client-api](../client-api/e2e/02-workflow-map.md)  
**Writes:** [00 Data model — submissionApprovals](./00-data-model.md)  
**Feeds:** [06 Group decision](./06-group-decision.md), [07 SLA](./07-sla.md), [05 Delegation config snapshot](./05-delegation.md)

**Code:**
- `apps/client-api/src/app/workflow-engine/workflow-instantiation.service.ts`
- `libs/workflow/src/lib/instantiation/` (shared library)

---

## Purpose

Select which workflow levels apply, build a dense approval plan, and insert `submissionApprovals` rows with **full option snapshots**.

Originally documented for **contract form submit**. The same service now also instantiates:

| Subject | Input | After insert |
|---------|-------|--------------|
| Contract | `submissionId` | `formSubmission.status = pending` |
| RFP publish | `rfpSubmissionId`, `isProposalEvaluation: false` (default) | Does **not** mutate form submission; RFP status owned by RFP module |
| Proposal evaluation | `rfpSubmissionId`, `isProposalEvaluation: true` | Same; PEA rows created by evaluation start service |

**FROZEN:** In-flight subjects use snapshotted values only. Workflow template changes do not affect existing approval rows.

**FROZEN:** Exactly one of `submissionId` | `rfpSubmissionId` is required. `isProposalEvaluation: true` requires `rfpSubmissionId`.

---

## Pipeline

```mermaid
flowchart LR
  A["Load published workflow by form type"] --> B["toFieldValues(payload)"]
  B --> C["matchWorkflowLevels()"]
  C --> D["filterSkippedReportingManagerLevels()"]
  D --> E["buildApprovalPlan()"]
  E --> F["submissionApprovals.createMany"]
  F --> G{"submissionId?"}
  G -->|yes| H["form.status = pending"]
  G -->|no RFP| I["caller owns RFP / PEA status"]
```

---

## Subject resolution

`WorkflowInstantiationService.resolveSubject`:

```typescript
{
  formTemplateId: string;
  actorId: string;
  departmentId?: string | null;
  payload: Record<string, unknown>;
  submissionId?: string | null;          // contract
  rfpSubmissionId?: string | null;       // RFP publish or evaluation
  isProposalEvaluation?: boolean;        // true = evaluation chain
}
```

Active-approval uniqueness check uses:

- Contract: `{ submissionId }`
- RFP: `{ rfpSubmissionId, isProposalEvaluation }`

so publish and evaluation chains on the same RFP do not collide.

Before `createMany`, leftover rows for that subject `where` are `deleteMany` (amend / retry hygiene).

---

## Step 1 — Load workflow

Query latest `workflowSetups` where:
- `status = published` (`WORKFLOW_SETUP_RUNTIME`)
- `isActive = true`
- form type resolved from **input** `formTemplateId`

Include active: `workflowLevels`, `workflowBusinessConditions`, `workflowLevelOptions`.

**Condition field IDs** belong to the workflow setup’s linked `formTemplateId` (may differ from the submission template). Payload is matched by `fieldKey`.

Guard: reject if **active** approvals already exist for this subject.

---

## Step 2 — Field values

`toFieldValues()` maps submission payload keys (fieldKey or fieldId) → `FormFieldValue[]` for condition evaluation.

RFP evaluation start typically passes `payload: {}` (levels from map without field conditions, or only always-on levels).

---

## Step 3 — Level matching & business conditions

**Files:** `level-matcher.ts`, `condition-evaluator.ts`

### Inclusion rules

| Scenario | Result |
|----------|--------|
| `businessLogicEnabled = false` or no active conditions | Level **always included** (mandatory in order) |
| Conditions present + `conditionMatch = all` | **AND** — all active conditions must pass |
| Conditions present + `conditionMatch = any` | **OR** — at least one must pass |

### Operators

`equals`, `not_equals`, `less_than`, `less_than_equals`, `greater_than`, `greater_than_equals`, `contains`, `not_contains`, `exists`, `missing`

Missing or unusable field values **fail** the condition (except `exists` / `missing` operators).

### Example

Level "EGM review" with conditions:
- `contract_value >= 100000` AND `department = Legal` → `conditionMatch = all`
- Skip level entirely if conditions not met — no row inserted.

---

## Step 4 — Reporting manager skip

**File:** `reporting-manager-skip.ts`

**FROZEN:** If requestor has no `primaryManagerId` and no `secondaryManagerId`:
- Drop RM levels from plan
- Log skip
- Recompute dense `levelOrder`
- If final level was RM with no manager → previous level becomes effective final approver

See [06 Group decision](./06-group-decision.md) for RM slot counting at action time.

---

## Step 5 — Build approval plan

**File:** `approval-plan.ts`

| Rule | Implementation |
|------|----------------|
| Runtime order | Dense `levelOrder` 1..N (not template slot numbers) |
| First row | `approvalStatus = pending` |
| Remaining | `approvalStatus = upcoming` |
| Last row | `isFinalApprover = true` |
| Department scope | `departmentId` set only for `department_based` approver type |
| RM flag | `isReportingManager = true` for `reporting_manager` type |
| SLA | `slaExceedsAt` computed for **first pending level only** — [07 SLA](./07-sla.md) |
| Delegation | `delegationApproval` boolean from level options — [05](./05-delegation.md) |
| Group mode | `groupApprovalResolution` default `anyone` — [06](./06-group-decision.md) |
| Subject stamps | `submissionId` **or** `rfpSubmissionId` + `isProposalEvaluation` on every row |
| All other options | Comments, questionnaire, e-sign, notification flags snapshotted |

Empty plan after matching → `BadRequestException` (“No approval levels matched…”).

---

## Approver types

From `WORKFLOW_LEVEL_APPROVER_TYPE`:

| Type | `submissionApprovals` fields |
|------|------------------------------|
| `role_based` | `roleId`; no `departmentId` |
| `department_based` | `roleId` + submission `departmentId` |
| `reporting_manager` | `isReportingManager = true` |

---

## Output

`ApprovalPlanRow[]` → `submissionApprovals.createMany()`

| Subject | Status side effect |
|---------|-------------------|
| Contract (`submissionId`) | `formSubmission.status = pending` (+ department stamp) |
| RFP | None in this service — caller sets RFP / PEA state |

---

## Call sites (as implemented)

| Caller | Typical args |
|--------|----------------|
| `form-submissions.service` (submit / draft submit / amend) | `submissionId`, contract template, payload |
| `rfp.service` when `mapWorkflow` | `rfpSubmissionId`, RFP template, payload |
| `proposal-evaluation-start.service` | `rfpSubmissionId`, `isProposalEvaluation: true`, proposal template, `{}` |

RFP bypass (`skipWorkflowApprovals`) **skips** this service entirely — see [client-api e2e/01](../client-api/e2e/01-rfp-submission.md).  
Normal contract submit has **no** equivalent bypass (draft/import only).

---

## Types (shared library)

**File:** `libs/workflow/src/lib/instantiation/types.ts`

- `WorkflowLevelInput`
- `FormFieldValue`
- `BusinessConditionInput`
- `ApprovalPlanRow`
- `BuildApprovalPlanInput`

**Exports:** `libs/workflow/src/lib/instantiation/index.ts`

---

## Shared helpers used elsewhere

| Function | Also used in |
|----------|--------------|
| `computeSlaExceedsAt()` | [07 SLA](./07-sla.md), [11 Refer-back resubmit](./11-refer-back-resubmit.md), [10 E-sign recovery](./10-esign-recovery.md), RFP advance / eval level sync |
| `matchWorkflowLevels()` | Tests, workflow builder preview |
| `GROUP_APPROVAL_RESOLUTION` | [06 Group decision](./06-group-decision.md) |

---

## Key files

```
apps/client-api/src/app/workflow-engine/
└── workflow-instantiation.service.ts

libs/workflow/src/lib/instantiation/
├── approval-plan.ts
├── condition-evaluator.ts
├── level-matcher.ts
├── reporting-manager-skip.ts
└── types.ts
```
