# E2E: Workflow Map

**Goal:** How approval maps are designed, matched, instantiated, acted on, and SLA’d — for contracts, RFP publish, and (partially) proposal evaluation.

**Deep contract specs:** [`docs/workflow-engine/`](../../workflow-engine/README.md)  
**Modules:** [workflow-setups](../modules/workflow-setups.md), [workflow-engine](../modules/workflow-engine.md), [form-actions](../modules/form-actions.md)

---

## Setup vs runtime

| Layer | Responsibility | Path |
|-------|----------------|------|
| Setup | Draft/publish maps per form type | `workflow-setups/` |
| Instantiate | Match levels → write `submissionApprovals` | `workflow-engine/` + `libs/workflow` |
| Act (contract) | approve / reject / referBack / completeStep | `form-actions/` |
| Act (RFP publish) | same verbs | `rfp/actions/` |
| Act (evaluation) | recommend / skip / complete_all / award | `proposal-evaluation/` |

```
workflowSetups + workflowLevels (+ conditions + options)
        │ publish
        ▼
WorkflowInstantiationService.instantiate
        │ matchWorkflowLevels → filterSkippedReportingManagerLevels → buildApprovalPlan
        ▼
submissionApprovals (pending / upcoming)  ← snapshotted SLA, group, e-sign, notifications
        │
        ├─ form-actions          (submissionId)
        ├─ rfp/actions           (rfpSubmissionId, isProposalEvaluation=false)
        └─ proposal-evaluation   (rfpSubmissionId, isProposalEvaluation=true)
```

---

## Approver types (level config)

Validated in workflow-setups: `role_based` | `department_based` | `reporting_manager`

| Type | Instantiate effect | Act-time access |
|------|--------------------|-----------------|
| `role_based` | `departmentId = null` on approval | Actor has role |
| `department_based` | Stamp submission department | Actor has role **and** that department |
| `reporting_manager` | `isReportingManager = true`; **skip level** if requestor has no managers | Actor is primary/secondary manager |

Access helpers: `form-detail/tab-access/tab-access.ts` → `isApprovalInActorBucket`  
Gate: `form-actions/.../validators/common.validation.ts` → `assertCommonActionAccess`  
Delegation: `delegation/` when level has `delegationApproval`

---

## Business conditions

At instantiate only (`libs/workflow`):

- `matchWorkflowLevels` / `evaluateBusinessCondition` / `evaluateLevelConditions`
- If `businessLogicEnabled` is false (or no active conditions) → level always included
- `conditionMatch`: `all` | `any`
- Operators from `BUSINESS_CONDITION_OPERATOR` (equals, not_equals, comparisons, contains, exists, missing, …)

Field values come from the submit payload against the **workflow’s** linked form fields (not arbitrary template drift).

---

## Group decision

Config: `workflowLevelOptions.groupApprovalResolution` → `anyone` | `everyone` | `majority`  
Runtime: snapshotted on `submissionApprovals.groupApprovalResolution`  
Core: `form-actions/form-action-engine/segments/group-resolution.ts`

| Mode | Behavior |
|------|----------|
| `anyone` | First eligible approve completes level |
| `everyone` / `majority` | Subset votes in `submissionApprovalsSubset`; complete when quorum met |
| Admin not in bucket | May bypass quorum (`shouldAdminBypassGroupQuorum`) |
| Reject / refer-back | **No** quorum — any eligible actor can terminate |

**Proposal evaluation:** group quorum modes are **rejected** — only `anyone` is allowed.

RFP publish reuses the same group helpers via `rfp-approve.segment.ts`.

---

## SLA

### Clock

- `computeSlaExceedsAt` at instantiate / when opening next level (`libs/workflow` approval-plan)
- Flags: `slaEnabled`, `slaDuration`, `slaUnit`, `slaAutoApproveEnabled`, `slaEsclateToManager`

### Scheduling

`scheduled-jobs/scheduled-jobs.helpers.ts`:

- Auto-approve when SLA on, auto-approve on, **no e-sign**, pending, future `slaExceedsAt`
- Escalate when SLA on, escalate on, not yet sent, pending|esign-initiated

### Cron routes

| Route | Scope |
|-------|-------|
| `POST /api/cron/sla-auto-approve` | Form submissions (`submissionId`) |
| `POST /api/cron/sla-escalate` | Form submissions |
| `POST /api/cron/rfp/sla-auto-approve` | RFP **publish** approvals (`rfpSubmissionId`, `isProposalEvaluation: false`, RFP `pending_approval`) |
| `POST /api/cron/rfp/sla-escalate` | RFP publish approvals |

RFP auto-approve calls `completeApprovedRfpLevel` (may publish + schedule sync).  
Escalate jobs **notify only** (managers / admins); they do not change approval status.

**Proposal evaluation levels** stamp SLA on open next level but are **not** candidates for these auto-approve jobs.

Details: [08-cron-jobs.md](./08-cron-jobs.md), [`docs/workflow-engine/07-sla.md`](../../workflow-engine/07-sla.md)

---

## Instantiation entry points

| Entry | Args |
|-------|------|
| Contract submit / draft submit / amend | `submissionId`, `formTemplateId`, `departmentId`, `payload` |
| RFP submit when `mapWorkflow` | `rfpSubmissionId`, publish scope (default `isProposalEvaluation: false`) |
| Evaluation start | `rfpSubmissionId`, `isProposalEvaluation: true`, `proposalTemplateId`, empty payload |

Contracts: after instantiate → status `pending`, notify first approvers, sync SLA schedules.  
Normal contract submit **always** requires a published matching map (no RFP-style bypass).

---

## Soft-deactivate levels

`WorkflowSetupsService.softDeactivateLevels` sets `workflowLevels.isActive = false` without renumbering `levelOrder`; related conditions/options soft-deactivated. Used on draft replace and new version publish.

---

## Source index

- `workflow-setups/workflow-setups.service.ts`
- `workflow-engine/workflow-instantiation.service.ts`
- `libs/workflow/src/lib/instantiation/{level-matcher,condition-evaluator,reporting-manager-skip,approval-plan}.ts`
- `form-actions/form-action-engine/segments/{approve,reject,refer-back,complete-step,advance.level,group-resolution}.ts`
- `rfp/actions/segments/*`
- `cron/jobs/sla-*.job.ts`, `cron/jobs/rfp-sla-*.job.ts`
