# 00 — Data Model

**Index:** [README](./README.md)  
**Used by:** All modules — especially [02 Workflow instantiation](./02-workflow-instantiation.md), [03 Form actions](./03-form-actions.md), [05 Delegation](./05-delegation.md), [06 Group decision](./06-group-decision.md)

**Schema source:** `libs/client-database/prisma/schema.prisma`  
**Constants:** `libs/workflow/src/lib/constants/status.ts`

---

## Entity relationship (workflow path)

```mermaid
erDiagram
  formSubmissions ||--o{ submissionApprovals : has
  submissionApprovals ||--o{ submissionApprovalsSubset : "group votes"
  submissionApprovals ||--o{ submissionQuestionnaires : has
  submissionApprovalsSubset ||--o{ submissionSubsetQuestionnaires : has
  workflowLevels ||--o{ submissionApprovals : "snapshotted at submit"
  userProfiles ||--o{ delegateUserMapping : owns
  userProfiles ||--o{ delegateUserMapping : "acts as delegate"
  userProfiles ||--o{ submissionApprovals : "userId / delegateUserId"
```

---

## `forms.formSubmissions`

| Field | Semantics |
|-------|-----------|
| `id` | Form ID (used as `formId` in APIs) |
| `status` | See [Status enums](#status-enums) |
| `isActive` | Soft delete; inactive forms return 404 on action |
| `createdBy` | Requestor profile ID |
| `departmentId` | Used for department-scoped approval levels |
| `formTemplateId` | Links to template + workflow setup |
| `rfpSubmissionId` | Optional unique link to awarded RFP when creating contract from award |
| `parentContractId` | Optional — renewal submissions under an existing repository root |

**Linked modules:** [01 Form submission](./01-form-submission.md), [04 Form detail tabs](./04-form-detail.md)

---

## `workflow.submissionApprovals` (parent row — one per level)

**Unique constraints (as implemented):**
- `(submissionId, workflowLevelId)` — contract chain (`uq_submission_approvals_submission_level`)
- `(workflowLevelId, rfpSubmissionId)` — RFP-scoped levels (`uk_workflow_level_rfpsubmission`)

Publish vs evaluation on the same RFP are distinguished by **`isProposalEvaluation`** (indexes on `(rfpSubmissionId, isProposalEvaluation)`). Instantiation active-row checks use that flag in the subject `where`.

Created at instantiate by [02 Workflow instantiation](./02-workflow-instantiation.md). Mutated by:
- Contracts: [03 Form actions](./03-form-actions.md), [08 E-sign](./08-esign.md), [10](./10-esign-recovery.md), [11](./11-refer-back-resubmit.md)
- RFP publish: `rfp/actions` — [client-api](../client-api/modules/rfp.md)
- Proposal evaluation: `proposal-evaluation` — [client-api](../client-api/modules/proposal-evaluation.md)

### Identity & ordering

| Field | Description |
|-------|-------------|
| `submissionId` | FK → form submission (**null** for RFP subjects) |
| `rfpSubmissionId` | FK → RFP submission (**null** for contract subjects) |
| `isProposalEvaluation` | `false` = contract or RFP **publish** chain; `true` = RFP **evaluation** chain |
| `workflowLevelId` | FK → template level (immutable reference) |
| `levelOrder` | Dense runtime order `1..N` (not template slot order) |
| `isFinalApprover` | `true` on last included level after condition/RM filtering |
| `formTypeId` | Form type of the published setup |

### Approver scope (snapshotted)

| Field | Set when |
|-------|----------|
| `roleId` | Role-based or department-based level |
| `departmentId` | Only when `approverType = department_based` |
| `isReportingManager` | When `approverType = reporting_manager` |

### Actor stamping (runtime)

| Field | Semantics |
|-------|-----------|
| `userId` | **Slot owner** who acted (not delegate actor ID) |
| `delegateUserId` | Acting delegate profile ID when acting on behalf of owner; `null` if owner acted directly |

**FROZEN — `userId` rules:**

| Group mode | Parent `userId` |
|------------|-----------------|
| `anyone` | Set on action |
| `everyone` / `majority` | Stays `null` until quorum; per-voter tracking in [subset table](#workflowsubmissionapprovalssubset) |

See [05 Delegation](./05-delegation.md) for stamp logic (`buildActionStamp`).

### Status & action metadata

| Field | Values |
|-------|--------|
| `approvalStatus` | `upcoming`, `pending`, `approved`, `rejected`, `referback`, `esign-initiated` |
| `actionAt` | Timestamp when action completed |
| `comments` | Action comments |
| `isAutoApproved` | Set by [07 SLA](./07-sla.md) cron |

### Snapshotted level options

These are copied from `workflowLevelOptions` at submit and **never re-read** from workflow config during action:

- `groupApprovalResolution` → see [06 Group decision](./06-group-decision.md)
- `delegationApproval` (boolean only) → see [05 Delegation](./05-delegation.md)
- `slaEnabled`, `slaDuration`, `slaUnit`, `slaExceedsAt`, auto-approve/escalate flags → [07 SLA](./07-sla.md)
- `esignEnabled`, `witnessEsignEnabled`, witness/envelope fields → [08 E-sign](./08-esign.md)
- Comment/questionnaire required flags per action type
- `approvalNotificationToRequester`, `approvalNotificationToNextApprover` → [09 Notifications](./09-notifications.md)
- `referbackReinitiateFlow` (`resume` \| `restart`) → [11 Refer-back resubmit](./11-refer-back-resubmit.md)

### Deprecated / unused at runtime

| Field | Note |
|-------|------|
| `workflowLevels.delegationApproverId` | Always null at save; not used at instantiate |

---

## `workflow.submissionApprovalsSubset`

**Used when:** `groupApprovalResolution ∈ { everyone, majority }` — see [06 Group decision](./06-group-decision.md)

| Field | Semantics |
|-------|-----------|
| `submissionId`, `workflowLevelId` | Links to parent level (contract) |
| `rfpSubmissionId`, `isProposalEvaluation` | Present on RFP-scoped subset rows (mirrors parent subject) |
| `userId` | Slot owner (same as parent stamp `userId`) |
| `delegateUserId` | Acting delegate when delegate performed action |
| `approvalStatus` | Per-voter status including `esign-initiated` |
| E-sign / witness / envelope fields | Mirror parent for this voter |

**DocuSeal `levelKey`:** Subset row `id` is returned as `subsetId` from [03 Form actions](./03-form-actions.md) approve response.

---

## `userAccess.delegateUserMapping`

| Field | Semantics |
|-------|-----------|
| `userId` | Owner (slot holder) |
| `delegateUserId` | Single delegate target |
| `delegateType` | `always` \| `until` |
| `delegatesFrom`, `delegatesTo` | Date window for `until` |
| `userMappingId` | Granted `delegate_user` role mapping |
| `isActive` | Soft toggle |

**FROZEN:** One active delegate per owner. Direct delegation only (no chain). See [05 Delegation](./05-delegation.md).

---

## `userAccess.userProfiles`

| Field | Workflow use |
|-------|----------------|
| `primaryManagerId`, `secondaryManagerId` | [02 RM levels](./02-workflow-instantiation.md), [06 RM slot count](./06-group-decision.md) |
| `isDelegateUser` | Set when user is assigned as someone's delegate |
| `email` | Actor resolution from session |

---

## Status enums

From `@clm/workflow` (`libs/workflow/src/lib/constants/status.ts`):

### Form submission status

| Value | Meaning |
|-------|---------|
| `draft` | Not submitted |
| `pending` | In approval workflow |
| `referback` | Sent back to requestor |
| `rejected` | Terminal reject |
| `esign-initiated` | Waiting on e-sign (may coexist with pending subset rows) |
| `completed` | All levels approved |
| `executed` | Counterparty signed doc uploaded |

### Approval status

| Value | Meaning |
|-------|---------|
| `upcoming` | Not yet active |
| `pending` | Awaiting action |
| `approved` | Level complete |
| `rejected` | Level rejected |
| `referback` | Level referred back |
| `esign-initiated` | Awaiting DocuSeal completion |

### Group approval resolution

`anyone` | `everyone` | `majority`

### Condition match (per level)

`all` (AND) | `any` (OR) — see [02 Workflow instantiation](./02-workflow-instantiation.md)

---

## Questionnaire tables

| Table | When used |
|-------|-----------|
| `submissionQuestionnaires` | Answers on parent approval (anyone mode or level-complete) |
| `submissionSubsetQuestionnaires` | Answers on subset row (group mode) |

Written by `questionnaire.writer.ts` during [03 Form actions](./03-form-actions.md).

---

## History / audit

`submissionApprovalsHistory` — populated on significant state changes (migrations V55+). Consult schema for trigger points.

---

## Module cross-reference quick table

| Table | Primary writers | Primary readers |
|-------|-----------------|-----------------|
| `submissionApprovals` | 02 instantiate, 03 actions, 08 callback, 10 recovery, 11 resubmit | 03, 04, 06, 07 |
| `submissionApprovalsSubset` | 03 approve (group), 08 callback, 10 recovery, 11 resubmit | 03, 04, 06, 08 |
| `delegateUserMapping` | Profile PATCH, cron expiry | 05 resolver, 03/04 access |
