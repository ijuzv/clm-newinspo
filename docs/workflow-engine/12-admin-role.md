# 12 — Admin Role & Form Actions

**Index:** [README](./README.md)  
**Applies to:** [03 Form actions](./03-form-actions.md), [04 Form detail](./04-form-detail.md), [06 Group decision](./06-group-decision.md), [10 E-sign recovery](./10-esign-recovery.md)

**Code:**
- `form-actions/form-action-engine/validators/common.validation.ts` → `assertCommonActionAccess()`
- `form-actions/form-action-engine/segments/approve.segment.ts` → `shouldAdminBypassGroupQuorum()`
- `form-actions/form-action-engine/segments/complete-step.segment.ts` → admin completeStep
- `form-detail/mappers/actions.builder.ts` → admin override for action flags
- `form-detail/tab-access/tab-access.ts` → `assertTabRecordAccess()` admin bypass
- `form-actions/form-action-engine/segments/approve.segment.check.ts` — runnable self-check for three scenarios

---

## Purpose

Document how **tenant-admin** users interact with approve / reject / refer-back when they:

1. Have **admin role only** (no workflow role/dept match)
2. Have **admin + same role/dept** as the pending level
3. Have **admin + different role/dept** (non-matching workflow role)

---

## How admin is detected

Admin is **true** when either:

| Source | Check |
|--------|-------|
| User mappings | Any active `userMapping` with `role.code === ROLE_CODES.ADMIN` |
| Permissions service | `ActorPermissionsService.resolveForProfile().isAdmin` |

Both are merged: `actor.isAdmin = mappingAdmin || permAdmin`

**Files:** `form-action.engine.ts`, `form-detail.service.ts`

---

## Scenario matrix — form actions (`POST /api/form-actions`)

All three admin variants share the **same access gate**; approve diverges on **group quorum**.

| Scenario | In approver bucket? | Access (approve/reject/referBack) | Approve on `anyone` level | Approve on `everyone` / `majority` |
|----------|---------------------|-----------------------------------|---------------------------|-------------------------------------|
| **Admin only** | No | Allowed | Completes level immediately | **Bypass quorum** — completes level immediately (`shouldAdminBypassGroupQuorum`) |
| **Admin + different role** | No | Allowed | Completes level immediately | **Bypass quorum** — completes level immediately |
| **Admin + same role/dept** | Yes | Allowed | Completes level immediately | **Normal group flow** — subset vote + quorum (no bypass) |
| Non-admin + matching role | Yes | Allowed | Completes level immediately | Normal group flow |
| Non-admin, not in bucket | No | **403 Forbidden** | — | — |

### Access gate (all actions)

**Function:** `assertCommonActionAccess()`

```typescript
if (actor.isAdmin) return;  // skip bucket + delegation checks
// ... else require delegation canAct or isApprovalInActorBucket
```

**FROZEN:** Admin can act on **any** pending level regardless of role/dept/RM/delegate assignment.

Still enforced for admin:
- Form `status = pending`, level `approvalStatus = pending`
- Comments / questionnaire / witness requirements
- Slot already filled (when admin is **in bucket** with delegation slot)
- Already voted on group level (`assertNoPriorSubsetVote`)
- Peer mid e-sign on group level (`assertNoPeerSubsetEsignInProgress`)

### Approve — group quorum bypass

**Function:** `shouldAdminBypassGroupQuorum(ctx)`

```typescript
if (!ctx.actor.isAdmin) return false;
return !isPendingApprovalInActorBucket({ ... });  // bypass when NOT in bucket
```

| Admin scenario | `shouldAdminBypassGroupQuorum` | Approve behavior |
|----------------|-------------------------------|------------------|
| Admin only | `true` | `completeApprovedLevel()` — like `anyone` |
| Admin + different role | `true` | `completeApprovedLevel()` — like `anyone` |
| Admin + same role/dept | `false` | `recordSubsetApproveVote()` — waits for quorum |

**Self-check:** `approve.segment.check.ts` asserts all three cases.

### Reject / refer-back

No group quorum logic. Admin bypasses access gate only — action completes immediately for any eligible pending level.

Same behavior for admin-only, admin+same, admin+different (all allowed).

### Complete step

**Function:** `runCompleteStepSegment()` — dedicated engine branch; does **not** use `assertCommonActionAccess` or approve quorum.

| Rule | Detail |
|------|--------|
| Who | Admin only (`403` for everyone else, including delegate-without-admin) |
| Form | `pending` or `esign-initiated` |
| Level | Current `pending` or `esign-initiated` row |
| Effect | Level → `approved` via `completeApprovedLevel({ signaturesAlreadyDone: true })`; next level or final form status |
| Bypasses | Everyone/majority, e-sign + witness, comments/questionnaire, prior vote, peer e-sign |
| Comment | Request text, or `"Completed by admin"` |
| Own request | Allowed |
| Dual-role Approve | Unchanged — still votes / quorum / e-sign. After voting, only `isCompleteStep` remains |

Approve path (`shouldAdminBypassGroupQuorum`) is **not** changed.

---

## Scenario matrix — form detail (`GET /api/form-detail/:id?tabType=`)

### Tab record access

**Function:** `assertTabRecordAccess()`

```typescript
if (actor.isAdmin) return;  // admin can open any form on any tab
```

### Action flags (MY_APPROVALS tab)

**Function:** `buildDetailActions()` + `form-detail.service.ts`

| Scenario | Pending row resolved | Action flags |
|----------|---------------------|--------------|
| Admin in bucket | `findPendingApprovalForActorWithDelegation()` | `isApprover/isRejection/isReferBack` if `canAct`; `isCompleteStep` always |
| Admin **not** in bucket | **Admin override:** `findCurrentPendingApproval()` — current pending level | **`isCompleteStep` only** (no approve/reject/referBack on detail) |
| Admin, form `esign-initiated` (MY_APPROVALS or ESIGN tab) | Current live level (`pending` or `esign-initiated`) | `isCompleteStep` only (plus e-sign recovery on ESIGN tab) |

Detail: admin not in bucket still resolves the current level for `currentApprovalId` and complete step. Approve/reject/referBack detail flags require `inBucket`. Write APIs unchanged — admin may still POST approve/reject/referBack when not in bucket (`assertCommonActionAccess` bypass).

### `canAct` for admin

When **in bucket**, same gates as non-admin:

- Not already voted on group level
- No peer mid e-sign (group + e-sign)
- Delegation `canAct` when delegation enabled and admin is in bucket as delegate/owner

When **not in bucket**, detail `canAct` is false — only `isCompleteStep` is exposed.

---

## E-sign recovery (admin-only features)

| API | Admin only | Admin + any other role |
|-----|------------|------------------------|
| `resend-esign` | Allowed (+ initiator) | Allowed |
| `restart-workflow` | Allowed | Allowed |

See [10 E-sign recovery](./10-esign-recovery.md).

---

## Action stamping when admin bypasses quorum

When admin completes a group level without being in bucket:

- `resolveActionStamp()` uses `delegationAccess.slotOwnerId ?? actor.profileId`
- `userId` on approval row = admin's profileId (no slot owner)
- Audit trail shows admin completed level outside normal quorum

When admin is in bucket (same role), stamp follows normal slot owner rules — [05 Delegation](./05-delegation.md).

---

## Flow diagram

```mermaid
flowchart TB
  A["POST /api/form-actions"] --> B{"actor.isAdmin?"}
  B -->|no| C["Bucket / delegation check"]
  B -->|yes| D["Skip access gate"]
  C -->|fail| E["403"]
  C -->|pass| F{"action?"}
  D --> F
  F -->|reject / referBack| G["Complete action"]
  F -->|approve| H{"group mode?"}
  H -->|anyone| G
  H -->|everyone / majority| I{"shouldAdminBypassGroupQuorum?"}
  I -->|yes: admin not in bucket| G
  I -->|no: admin in bucket| J["recordSubsetApproveVote + quorum"]
  J --> G
```

---

## Product notes / open items

| Item | Status |
|------|--------|
| Admin override on detail tab (option B) | Implemented — may change to view-only admin |
| Admin stamp when bypassing quorum | Uses admin profileId — confirm audit UX |
| Admin double-vote on group level after bypass | Blocked if subset vote exists for admin profileId |

---

## Key files

```
form-actions/form-action-engine/
├── validators/common.validation.ts     # assertCommonActionAccess
├── segments/approve.segment.ts       # shouldAdminBypassGroupQuorum
├── segments/complete-step.segment.ts # admin completeStep
└── segments/approve.segment.check.ts   # admin-only / +same / +different tests

form-detail/
├── mappers/actions.builder.ts          # admin pending override
├── tab-access/tab-access.ts            # tab access bypass
└── form-detail.service.ts              # effectiveAdmin merge
```

---

## Cross-links

| Module | Admin interaction |
|--------|-------------------|
| [03 Form actions](./03-form-actions.md) | Access gate + approve segment |
| [04 Form detail](./04-form-detail.md) | Tab bypass + action flags |
| [06 Group decision](./06-group-decision.md) | Quorum bypass vs normal subset |
| [05 Delegation](./05-delegation.md) | Admin in bucket uses normal delegation |
| [10 E-sign recovery](./10-esign-recovery.md) | Restart admin-only |
