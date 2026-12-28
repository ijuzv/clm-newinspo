# Module: Workflow Engine

**Path:** `apps/client-api/src/app/workflow-engine/`  
**Shared lib:** `libs/workflow` (`@clm/workflow`)  
**E2E:** [02-workflow-map.md](../e2e/02-workflow-map.md)

---

## Purpose

Runtime instantiation: resolve published setup → match levels → write `submissionApprovals`.

Primary service: `WorkflowInstantiationService.instantiate`.

---

## Subject resolution

Exactly one of:

- `submissionId` — contract form
- `rfpSubmissionId` — RFP publish or evaluation (`isProposalEvaluation` flag)

Steps (simplified):

1. Resolve subject + form template / form type
2. Load published active setup
3. Build field values from payload
4. `buildApprovalPlan` (conditions, RM skip, SLA clock on first pending)
5. `createMany` approvals (options snapshotted)
6. Contracts: set form status `pending`

---

## Call sites

| Caller | Flag |
|--------|------|
| `form-submissions` | contract |
| `rfp.service` when `mapWorkflow` | publish |
| `proposal-evaluation-start.service` | `isProposalEvaluation: true` |

---

## Lib files to keep in sync

- `libs/workflow/src/lib/instantiation/level-matcher.ts`
- `condition-evaluator.ts`
- `reporting-manager-skip.ts`
- `approval-plan.ts`
- `libs/workflow/src/lib/constants/status.ts`

Changing matching/SLA math → update e2e 02 + `docs/workflow-engine/02-workflow-instantiation.md`.
