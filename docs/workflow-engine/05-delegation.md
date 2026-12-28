# 05 — Delegation

**Index:** [README](./README.md)  
**Used by:** [03 Form actions](./03-form-actions.md), [04 Form detail](./04-form-detail.md), [06 Group decision](./06-group-decision.md)  
**Config snapshot:** [02 Workflow instantiation](./02-workflow-instantiation.md) (`delegationApproval` boolean)  
**Profile management:** `PATCH /api/profile`

**Code:** `apps/client-api/src/app/delegation/`

---

## Purpose

Allow an approver slot owner to assign a **single delegate** who can perform approve / reject / refer-back **on their behalf** when the workflow level has delegation enabled.

---

## Configuration vs runtime

| Layer | What is stored |
|-------|----------------|
| Workflow level (template) | `delegationApproval: boolean` only |
| Profile (`PATCH /api/profile`) | Owner creates `delegateUserMapping` row |
| Submit ([02](./02-workflow-instantiation.md)) | Snapshot `delegationApproval` on approval row — **no delegate userId** |
| Action time (this module) | Resolve active mapping → allow owner or delegate |

**FROZEN:** Do not store delegate userId at form submission.

**FROZEN:** `delegationApproverId` on workflow level is deprecated.

---

## Data model

**Table:** `userAccess.delegateUserMapping` — see [00 Data model](./00-data-model.md)

| Field | Semantics |
|-------|-----------|
| `userId` | Owner (slot holder) |
| `delegateUserId` | Single delegate |
| `delegateType` | `always` \| `until` |
| `delegatesFrom`, `delegatesTo` | Date window for `until` |
| `isActive` | Soft toggle |

**FROZEN rules:**
- One delegate per owner (profile API uses `take: 1`)
- Direct delegation only — **no chain** (A→B→C: C acts for B, not for A)
- Delegate must have `delegate_user` role or gets `403 Invalid permission`

---

## Profile API (delegation management)

**Route:** `PATCH /api/profile`  
**Service:** `apps/client-api/src/app/profile/profile.service.ts`

**Delegation fields:**
- `delegateUserId`, `delegateUserType`, `delegateFrom`, `delegateTo`, `delegateIsActive`

**On save (`syncDelegateAssignments`):**
1. Upsert/deactivate `delegateUserMapping`
2. Grant/revoke `delegate_user` role via `userMapping`
3. Set `isDelegateUser: true` on delegate profile
4. Send delegate notification emails
5. Cron expires `until` mappings past end date (`ExpireDelegateMappingsJob`)

Reporting manager levels: delegation **allowed** when level has `delegationApproval=true`.

---

## Runtime resolution

**File:** `delegation.resolver.ts`

| Function | Role |
|----------|------|
| `buildDelegationContext()` | Slot owners, direct delegates, already-acted slots |
| `loadSlotOwnerIds()` | Role holders or reporting managers for level |
| `loadDirectDelegatesForOwners()` | Active mappings (`always` / date-valid `until`) |
| `loadActedSlotOwnerIds()` | From subset votes or parent stamp |
| `resolveActorSlots()` | Slots actor may act for (owner or direct delegate) |
| `resolveSlotForAction()` | Pick unacted slot; prefer self over delegate |

**Enabled when:** Pending approval row has `delegationApproval=true`.

---

## Access gate (shared)

**File:** `delegation.access.ts` → `resolveDelegationAccess()`

Used by:
- [03 Form actions](./03-form-actions.md) → `assertCommonActionAccess()`
- [04 Form detail](./04-form-detail.md) → `buildDetailActions()`

Returns:
- `canAct: boolean`
- `isDelegateActing: boolean`
- `slotOwnerId` for stamping

**Blocks `canAct` when:**
- Actor is neither owner nor direct delegate for an unacted slot
- Delegate lacks `delegate_user` role
- Group peer e-sign in progress — [08 E-sign](./08-esign.md)

---

## Action stamping

**File:** `delegation.stamp.ts` → `buildActionStamp()`

```typescript
{
  userId: slotOwnerId,           // owner slot
  delegateUserId: isDelegateActing ? actorId : null
}
```

Applied on approve, reject, refer-back to:
- `submissionApprovals` (anyone mode or level-complete)
- `submissionApprovalsSubset` (group mode) — see [06](./06-group-decision.md)

**Audit:** History should show delegate acted on behalf of owner via `delegateUserId`.

---

## Group decision interaction

See [06 Group decision](./06-group-decision.md) for full rules.

**Summary:**
- Each slot = one owner (+ optional one delegate); only one can act
- Delegate counts toward eligible slot count for everyone/majority
- Same delegate for multiple owners (e.g. user 110 for B and F): can act once per slot, not duplicate votes

**Example (FROZEN):** EGM majority, 6 users, threshold 4. B→110, E→111, F→110.
- E approves → 111 blocked for E's slot
- 110 can act for B or F (separate slots)

---

## Refer-back / resume

After refer-back resubmit ([11](./11-refer-back-resubmit.md)):
- Delegation re-resolved on demand from active mappings
- Owner or delegate (if still valid) can act again

---

## Module file map

```
apps/client-api/src/app/delegation/
├── delegation.resolver.ts    # Context + slot resolution
├── delegation.access.ts      # Shared canAct gate
├── delegation.stamp.ts       # userId / delegateUserId stamp
└── delegation.types.ts       # DelegationContext, ActionStamp, etc.
```

---

## Edge cases

| Case | Behavior |
|------|----------|
| Owner and delegate both try to act | First wins; second blocked |
| Delegate mapping expired (`until`) | Only owner can act |
| Level has `delegationApproval=false` | Standard bucket check only |
| Admin acts | Bypass bucket; delegation context optional |
| Circular A→B, B→C | Not blocked at profile save; C cannot act for A (direct only) |
