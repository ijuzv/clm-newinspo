# 03 — Form Actions

**Index:** [README](./README.md)  
**Prerequisites:** [00 Data model](./00-data-model.md), [04 Form detail gates](./04-form-detail.md) (must stay in sync)  
**Uses:** [05 Delegation](./05-delegation.md), [06 Group decision](./06-group-decision.md), [07 SLA](./07-sla.md), [08 E-sign](./08-esign.md), [09 Notifications](./09-notifications.md), [12 Admin role](./12-admin-role.md)

**Code:** `apps/client-api/src/app/form-actions/`  
**Frontend:** `apps/client-web/src/contract/form-actions-api.ts`, `approval-action-modal.tsx`

---

## Purpose

Single API for **contract Phase 2–4**: approve, reject, refer back, plus admin-only **completeStep**. Approve / reject / refer back share common validation; completeStep uses a dedicated branch so those flows stay unchanged.

**Not this API:**
- RFP publish approve/reject/refer-back → `POST /api/rfp/actions` ([client-api](../client-api/modules/rfp.md))
- Proposal evaluation recommend/skip/award → `POST /api/proposal-evaluation/rfps/:rfpId/actions` ([client-api](../client-api/modules/proposal-evaluation.md))

RFP publish reuses group/SLA helpers conceptually but has its own engine segments under `rfp/actions/`.

---

## API

### `POST /api/form-actions`

**Request:**

```typescript
{
  action: 'approve' | 'reject' | 'referBack' | 'completeStep',  // required
  formId: string,                              // UUID — BE resolves pending (or esign-initiated for completeStep)
  comments?: string | null,
  witnessName?: string | null,                  // required when witness e-sign enabled
  witnessEmail?: string | null,
  questionnaire?: [{
    formTemplateId: string,
    fieldId: string,
    value: unknown,
    optionValueRef?: string | null
  }]
}
```

**Response:**

```typescript
{
  ok: true,
  action, formId, formStatus, currentApprovalId,
  levelStatus, levelCompleted, message,
  subsetId?: string | null   // group + e-sign → DocuSeal levelKey
}
```

**Related recovery endpoints:** [10 E-sign recovery](./10-esign-recovery.md)

---

## Orchestration

```mermaid
flowchart TB
  CTRL["FormActionsController.act()"]
  SVC["FormActionsService.act()"]
  ENG["FormActionEngine.dispatch()"]
  TX["$transaction + FOR UPDATE"]
  V["common.validation"]
  SEG["approve | reject | referBack | completeStep segment"]
  N["WorkflowNotificationService (post-tx)"]

  CTRL --> SVC --> ENG --> TX --> V --> SEG
  ENG --> N
```

**Dispatcher:** `form-action-engine/form-action.engine.ts`

---

## Complete step (admin only)

**File:** `segments/complete-step.segment.ts`

Dedicated dispatch branch **before** common validation — approve / reject / refer back are unchanged.

| Rule | Detail |
|------|--------|
| Access | Admin only (`403` otherwise) |
| Form | `pending` or `esign-initiated` |
| Level | Current live row: `pending` or `esign-initiated` (lowest `levelOrder`) |
| Bypasses | Quorum, e-sign, witness, comments, questionnaire, prior vote, peer e-sign lock |
| Comment | Request comments, or `"Completed by admin"` |
| Advance | `completeApprovedLevel({ signaturesAlreadyDone: true })` — level → `approved`, next level or final form status |
| In-flight e-sign | Deactivate pending / esign-initiated subsets; `invalidateDocusealLevelKeys` |
| Non-final + form `esign-initiated` | Set form back to `pending` after advance |

Notifications and SLA schedule sync treat completeStep like a finished approve. See **[12 Admin role](./12-admin-role.md)**.

---

## Common validation (approve / reject / referBack)

**File:** `form-action-engine/validators/common.validation.ts`

Executed inside transaction after row lock on current pending approval. `completeStep` does **not** run this chain.

| Step | Function | Rule |
|------|----------|------|
| Form gate | inline | `isActive=true`, `status=pending` |
| Level gate | inline | Current pending row `approvalStatus=pending` |
| Access | `assertCommonActionAccess()` | Admin bypass OR delegation `canAct` OR bucket match — [04](./04-form-detail.md), [05](./05-delegation.md), **[12 Admin role](./12-admin-role.md)** |
| Slot | `assertSlotAvailable()` | Group: slot not voted; non-group: level not acted |
| Prior vote | `assertNoPriorSubsetVote()` | Actor has no remaining unacted slots on group level |
| E-sign peer lock | `assertNoPeerSubsetEsignInProgress()` | [06](./06-group-decision.md) + [08](./08-esign.md) |
| Requirements | `assertActionRequirements()` | Comments / questionnaire / witness per snapshot |

**Pending level resolution:** Lowest `levelOrder` where `approvalStatus = pending` for given `formId`.

---

## Approve segment

**File:** `segments/approve.segment.ts`

| Group mode | Behavior | Spec |
|------------|----------|------|
| `anyone` | First approve completes level | [06](./06-group-decision.md) |
| `everyone` | Record subset vote; quorum = all eligible | [06](./06-group-decision.md) |
| `majority` | Record subset vote; quorum = floor(n/2)+1 | [06](./06-group-decision.md) |

**On level complete** (`advance.level.ts` → `completeApprovedLevel()`):
- E-sign required → `esign-initiated` — [08 E-sign](./08-esign.md)
- Else → `approved`, open next level — [07 SLA](./07-sla.md)
- Final level → form `executed` (no counterparty) or `completed` (counterparty opted)
- When form becomes **`executed`**: promote into contract repository (idempotent) — [client-api e2e/10](../client-api/e2e/10-contract-repository.md); also sync SLA/contract schedules

**Admin group bypass:** `shouldAdminBypassGroupQuorum()` — admin **not** in bucket completes level as `anyone`; admin **in bucket** (same role) uses normal subset quorum. Full matrix: **[12 Admin role](./12-admin-role.md)**.

**Stamping:** [05 Delegation](./05-delegation.md) → `buildActionStamp()`

**Questionnaires:** `questionnaire.writer.ts` → parent or subset table per mode.

---

## Reject segment

**File:** `segments/reject.segment.ts`

| Rule | Detail |
|------|--------|
| **FROZEN** | No group quorum — any eligible owner/delegate rejects immediately |
| Level | Current → `rejected` |
| Form | → `rejected` |
| Subset | Not used |

---

## Refer-back segment

**File:** `segments/refer-back.segment.ts`

| Rule | Detail |
|------|--------|
| **FROZEN** | No group quorum — any eligible owner/delegate can refer back |
| Level | Current → `referback` |
| Form | → `referback` |
| Resubmit | Requestor → [11 Refer-back resubmit](./11-refer-back-resubmit.md) |

---

## Action constants

**File:** `constants/actions.ts`

```typescript
FORM_ACTIONS = { APPROVE: 'approve', REJECT: 'reject', REFER_BACK: 'referBack', COMPLETE_STEP: 'completeStep' }
```

Import from `@clm/workflow` for statuses — never magic strings.

---

## Concurrency

| Mechanism | Purpose |
|-----------|---------|
| `$transaction` | Atomic state update |
| `SELECT ... FOR UPDATE` | Prevent double-action on same pending row |
| Post-tx notifications | HTTP returns before email — [09](./09-notifications.md) |

---

## Segment file map

```
form-action-engine/
├── form-action.engine.ts       # Orchestrator
├── validators/common.validation.ts
└── segments/
    ├── approve.segment.ts
    ├── complete-step.segment.ts  # admin-only; bypasses common validation
    ├── reject.segment.ts
    ├── refer-back.segment.ts
    ├── advance.level.ts        # completeApprovedLevel, openNextUpcomingLevel
    ├── group-resolution.ts     # → see 06-group-decision.md
    └── questionnaire.writer.ts
```

---

## UI contract

After approve with e-sign:
1. FE receives `subsetId` (if group) or uses `workflowLevelId`
2. FE calls `POST /api/docuseal/initiate-level` — [08 E-sign](./08-esign.md)
3. Callback advances workflow — no second form-action call needed

Action flags on detail page must match engine gates — [04 Form detail](./04-form-detail.md).

---

## Known TODOs

| Item | File |
|------|------|
| class-validator / OpenAPI on DTO | `dto/perform-form-action.dto.ts` |
| Backend-initiated e-sign (replace stub) | `stubs/esign.stub.ts` |
