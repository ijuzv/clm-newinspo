# 06 — Group Decision

**Index:** [README](./README.md)  
**Used by:** [03 Form actions — approve](./03-form-actions.md), [08 E-sign](./08-esign.md), [05 Delegation](./05-delegation.md), [10 E-sign recovery](./10-esign-recovery.md)

**Code:** `apps/client-api/src/app/form-actions/form-action-engine/segments/group-resolution.ts`  
**Constants:** `GROUP_APPROVAL_RESOLUTION` in `@clm/workflow`

---

## Purpose

When a workflow level has `groupApprovalResolution` of `everyone` or `majority`, track **per-slot votes** in `submissionApprovalsSubset` until quorum is met.

For `anyone`, the parent `submissionApprovals` row is updated directly (no subset).

**Used by:** contract [03 Form actions](./03-form-actions.md) and RFP publish approve segments (`rfp-approve.segment.ts` reuses these helpers).

**Not used:** proposal evaluation — only `anyone` is allowed ([client-api e2e/06](../client-api/e2e/06-proposal-evaluation.md)).

---

## Modes

| Mode | Quorum rule | Storage |
|------|-------------|---------|
| `anyone` | First approve completes level | Parent row only — [00 Data model](./00-data-model.md) |
| `everyone` | All eligible slots must approve | Subset table |
| `majority` | `floor(n/2) + 1` via `majorityThreshold()` | Subset table |

Unknown/null resolution normalized to `anyone` (`normalizeGroupResolution()`).

---

## Eligible slot count

**Function:** `countEligibleApprovers()`

| Approver type | Count |
|---------------|-------|
| Role + department | Distinct active `userMapping` rows matching role/dept |
| Reporting manager | 1 or 2 (primary + secondary manager) — [02 RM skip](./02-workflow-instantiation.md) |
| With delegation | Each slot owner is one slot; delegate does not double-count — [05 Delegation](./05-delegation.md) |

---

## Subset vote lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending: First voter approves
  pending --> esign_initiated: e-sign required
  esign_initiated --> approved: DocuSeal callback
  pending --> approved: no e-sign
  approved --> [*]: contributes to quorum
```

**Function:** `recordSubsetApproveVote()`

| Field on subset row | Value |
|---------------------|-------|
| `userId` | Slot owner (not delegate actor) |
| `delegateUserId` | If delegate acted |
| `approvalStatus` | `approved` or `esign-initiated` if e-sign pending |

Parent row stays `pending` until quorum met, then `completeApprovedLevel()` — [03 Form actions](./03-form-actions.md).

---

## Reject / refer-back (FROZEN)

**No quorum for negative actions.**

Any eligible owner or delegate on the level can reject or refer back immediately — level and form update without waiting for other voters.

This applies to `everyone` and `majority` modes.

---

## E-sign + group (FROZEN)

| Rule | Detail |
|------|--------|
| Serial per voter | Only one subset row `esign-initiated` at a time per level |
| Peer lock | `assertNoPeerSubsetEsignInProgress()` blocks other voters until sign completes |
| Each voter signs | If witness enabled, full approver + witness redo per voter |
| `subsetId` in response | Subset row ID used as DocuSeal `levelKey` — [08 E-sign](./08-esign.md) |

Flow:
1. Voter approves → subset `esign-initiated`
2. FE initiates DocuSeal for that `subsetId`
3. Callback marks subset approved, checks quorum
4. Next voter can approve (if quorum not yet met)

---

## Admin bypass

**Function:** `shouldAdminBypassGroupQuorum()`

Admin who is **not** a valid approver/delegate can complete the level immediately (behaves as `anyone`).

---

## Duplicate vote prevention

| Check | Function |
|-------|----------|
| Same slot already voted | `hasSlotSubsetVote()` |
| Actor already voted all slots | `hasActorSubsetVote()` / `assertNoPriorSubsetVote()` |
| Same person opens form again | Blocked — [04 Form detail](./04-form-detail.md) `actorAlreadyVotedOnPendingLevel` |

---

## Quorum check helpers

| Function | Purpose |
|----------|---------|
| `countApprovedSubsetVotes()` | Approved + completed e-sign votes |
| `majorityThreshold(n)` | `floor(n/2) + 1` |
| `isGroupQuorumMode()` | `everyone` or `majority` |
| `hasPeerSubsetEsignInProgress()` | Serial e-sign gate |

Used also by [10 E-sign recovery](./10-esign-recovery.md) for auto-advance after restart.

---

## Delegation + count example (FROZEN)

Level: EGM, `majority`, 6 users (A–F), threshold 4.

| User | Delegate |
|------|----------|
| B | 110 |
| E | 111 |
| F | 110 |

- 1 user approved → 3 more needed
- E's delegate 111 approves → E cannot approve same slot
- User 110 can approve for B **or** F (one vote each)
- Quorum counts **unique slot owners**, not delegate actors

---

## Parent `userId` rule

For group modes, parent `submissionApprovals.userId` remains `null` until level completes. Per-voter identity is on subset rows.

---

## Key files

```
form-action-engine/segments/
├── group-resolution.ts
├── group-resolution.check.ts
└── approve.segment.ts
```

**Schema:** [00 — submissionApprovalsSubset](./00-data-model.md)

---

## Restart interaction

When admin restarts stuck e-sign slot — [10 E-sign recovery](./10-esign-recovery.md):
- Only affected subset row reset
- Other approved subset votes preserved
- If quorum already satisfied after reset → auto-advance level
