# 04 — Form Detail & Tabs

**Index:** [README](./README.md)  
**Must align with:** [03 Form actions](./03-form-actions.md) (same access gates), [05 Delegation](./05-delegation.md), [10 E-sign recovery](./10-esign-recovery.md), **[12 Admin role](./12-admin-role.md)**

**Code:** `apps/client-api/src/app/form-detail/`  
**Frontend:** `apps/client-web/src/contract/form-detail-api.ts`, `contract-detail-page.tsx`

---

## Purpose

Return form data plus **UI action flags** (`isApprover`, `isRejection`, etc.) based on tab type, actor permissions, and current workflow state. This is the read-side counterpart to [03 Form actions](./03-form-actions.md).

---

## API

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/form-detail/list?tabType=` | Minimal list |
| GET | `/api/form-detail/:id?tabType=` | Full detail + actions |
| GET | `/api/form-detail/:id/ai-summary?tabType=` | AI summary |
| POST | `/api/form-detail/:id/confirm-signed-document` | Offline signed PDF upload |

**Query param `tabType`:** Must match `userAccess.components.code` — see tab table below.

---

## Tab types

**File:** `constants/tab-types.ts`

| Tab constant | Permission code | List function |
|--------------|-----------------|---------------|
| `MY_REQUEST` | `view_contract_my_request_tab` | Postgres view |
| `MY_APPROVALS` | `view_contract_approve_list_tab` | Postgres view |
| `TEAM_APPROVALS` | `view_contract_team_request_tab` | Postgres view |
| `ESIGN_APPROVALS` | `view_contract_esign_initiated_tab` | Postgres view |
| `MY_APPROVED_LIST` | `view_contract_approved_list_tab` | Postgres view |

Same codes used by [01 Form submission list](./01-form-submission.md).

---

## Permission layers

```mermaid
flowchart TB
  A["tabType permission check"] --> B["assertTabRecordAccess()"]
  B --> C["buildDetailActions()"]
  C --> D["FormDetailResponseDto.actions"]
```

### Layer 1 — Tab permission

**File:** `engines/detail-permission-validation.engine.ts`

- Admin bypasses component permission check
- Else actor must have permission matching `tabType`

### Layer 2 — Record access

**File:** `tab-access/tab-access.ts` → `assertTabRecordAccess()`

| Tab | Non-admin rule |
|-----|----------------|
| MY_REQUEST | `createdBy === actor.profileId` |
| MY_APPROVALS | Form `pending` + actor in pending approval bucket (delegation-aware) |
| TEAM_APPROVALS | Submission or approval dept in actor's departments |
| MY_APPROVED_LIST | Actor approved a level (parent or subset vote) |
| ESIGN_APPROVALS | Stuck e-sign + actor involvement — [08](./08-esign.md), [10](./10-esign-recovery.md) |

**List filters (lighter):** `tab-access/list-filters.ts`

---

## Action flags builder

**File:** `mappers/actions.builder.ts` → `buildDetailActions()`

### Tab → actions matrix

| Tab | Approve / Reject / Refer back | Complete step | Edit | E-sign recovery |
|-----|------------------------------|---------------|------|-----------------|
| MY_APPROVALS | Yes (if gates pass) | Admin + live level (`pending` or `esign-initiated`) | No | No |
| ESIGN_APPROVALS | No | Admin + live level | No | `isResendEsign`, `isRestartWorkflow` — [10](./10-esign-recovery.md) |
| MY_REQUEST | No | No | Yes if `referback` | No |
| TEAM_APPROVALS | No (read-only) | No | No | No |
| MY_APPROVED_LIST | No (read-only) | No | No | No |

### `isApprover` / `isRejection` / `isReferBack` gates

All three use the same `canAct` logic:

| Condition | Source |
|-----------|--------|
| Form `status = pending` | Form row |
| Actor in pending bucket | `findPendingApprovalForActorWithDelegation()` — [05](./05-delegation.md) |
| Not already voted | `actorAlreadyVotedOnPendingLevel` — [06](./06-group-decision.md) |
| No peer mid e-sign | `groupPeerEsignInProgress` — [08](./08-esign.md) |
| Delegation override | `delegationCanActOverride` from `resolveDelegationAccess()` |

**Admin override:** If admin not in bucket, still gets action flags for current pending level. See **[12 Admin role](./12-admin-role.md)** for admin-only / admin+same / admin+different scenarios.

### `isCompleteStep` (admin only)

Independent of `canAct`. True when admin, tab is MY_APPROVALS or ESIGN_APPROVALS, form is `pending` or `esign-initiated`, and a current live level exists.

After an in-bucket admin votes on everyone/majority, Approve / Reject / Refer back go false; `isCompleteStep` stays true.

### Snapshot-driven flags

From current pending approval row:

- `isEsignRequired`, `isWitnessRequired`
- `isApproveComments`, `isApproveQuestionnaire`, `approveQuestionnaireId`
- `isRejectComments`, `isRejectQuestionnaire`, `rejectQuestionnaireId`
- `isReferBackComments`
- `groupApprovalResolution`
- `currentApprovalId`, `currentLevelOrder`, `currentSetupLevelOrder`

### E-sign recovery flags

Computed by `computeEsignRecoveryFlags()` from `esign-recovery/stuck-esign.ts`:

| Flag | Rule |
|------|------|
| `isResendEsign` | ESIGN tab + (tenant-admin OR e-sign initiator email match) |
| `isRestartWorkflow` | ESIGN tab + tenant-admin only + stuck e-sign exists |

See [10 E-sign recovery](./10-esign-recovery.md).

---

## Shared code with form actions

These modules are imported by **both** form-detail and form-actions:

| Module | Purpose |
|--------|---------|
| `tab-access/tab-access.ts` | Bucket matching, RM slots |
| `delegation/delegation.access.ts` | `resolveDelegationAccess()` |
| `delegation/delegation.resolver.ts` | `buildDelegationContext()` |

**Rule:** Any change to access logic must update both [03](./03-form-actions.md) validators and this builder.

---

## Response DTO

**File:** `dto/get-form-detail.response.dto.ts`

Key field: `actions: FormDetailActionsDto` — all boolean flags above.

---

## ESIGN tab note

**FROZEN:** Forms with group subset `esign-initiated` should appear on ESIGN tab. Form status may be `pending` or `esign-initiated` while subset rows are mid-sign.

---

## Key files

```
apps/client-api/src/app/form-detail/
├── form-detail.controller.ts
├── form-detail.service.ts
├── constants/tab-types.ts
├── tab-access/
│   ├── tab-access.ts
│   └── list-filters.ts
├── mappers/actions.builder.ts
└── engines/detail-permission-validation.engine.ts
```
