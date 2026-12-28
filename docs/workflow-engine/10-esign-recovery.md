# 10 — E-Sign Recovery

**Index:** [README](./README.md)  
**Related:** [08 E-sign](./08-esign.md), [04 Form detail flags](./04-form-detail.md), [06 Group decision](./06-group-decision.md)

**Code:** `apps/client-api/src/app/form-actions/esign-recovery/`

---

## Purpose

Recover stuck e-sign workflows:
- **Resend** — resend magic link to current signer
- **Restart** — admin resets stuck `esign-initiated` slot so approver can re-approve and re-sign

---

## API endpoints

| Method | Path | Body | Access |
|--------|------|------|--------|
| POST | `/api/form-actions/resend-esign` | `{ formId }` | Tenant-admin **OR** e-sign initiator |
| POST | `/api/form-actions/restart-workflow` | `{ formId }` | **Tenant-admin only** |

**Controller:** `form-actions.controller.ts`  
**Service:** `esign-recovery.service.ts`

---

## Form detail flags

**File:** `esign-recovery/stuck-esign.ts` → `computeEsignRecoveryFlags()`

Used by [04 Form detail](./04-form-detail.md) `actions.builder.ts`:

| Flag | Tab | Rule |
|------|-----|------|
| `isResendEsign` | ESIGN only | Admin OR login email matches e-sign initiator |
| `isRestartWorkflow` | ESIGN only | Admin only + stuck e-sign exists |
| Both false | All other tabs | Always |

**FROZEN:** Delegate **cannot** restart; delegate **can** resend if they initiated e-sign.

---

## Resend e-sign

**Method:** `EsignRecoveryService.resendEsignature()`

**Use case:** Approver initiated e-sign but lost email; admin or initiator clicks Resend.

**Behavior:**
1. Validate permission (admin or initiator)
2. Load e-sign details from `submissionApprovals` / subset (signer name/email, witness if any)
3. Call `docuseal.resendCurrentSignerMagicLink(formId)`
4. Send `ESIGN_INVITE` email (CLM magic link — does not re-call DocuSeal create API)

See [08 E-sign](./08-esign.md) and [../docuseal-api.md](../docuseal-api.md).

---

## Restart workflow

**Method:** `EsignRecoveryService.restartWorkflow()` → `restartStuckEsignSlot()`

**Use case:** E-sign initiated but never completed; admin resets current stuck slot.

### Permission

**FROZEN:** Tenant-admin only.

### Scope (FROZEN)

Reset **only the stuck e-sign slot** — do not wipe other approved subset votes at the same level.

### What gets cleared on restarted row

| Field | Action |
|-------|--------|
| `approvalStatus` | → `pending` |
| `userId`, `delegateUserId` | → null |
| `actionAt`, `comments` | → null |
| E-sign fields | Cleared (`esignInitiatedAt`, witness, envelope, etc.) |
| Questionnaires on that row | Deleted |

**FROZEN:** Comments and questionnaire answers on restarted level are cleared.

**FROZEN:** Full approver + witness redo (no witness-only restart).

### Paths

```mermaid
flowchart TB
  STUCK["Detect stuck esign-initiated"]
  STUCK --> ANY["anyone: parent row"]
  STUCK --> GRP["everyone/majority: subset row"]
  ANY --> RESET["Reset row to pending"]
  GRP --> RESET
  RESET --> QUORUM{"Quorum already met?"}
  QUORUM -->|yes| ADVANCE["Auto-advance level"]
  QUORUM -->|no users left| ADVANCE
  QUORUM -->|no| WAIT["Wait for user action"]
```

**Anyone mode:** Reset parent `submissionApprovals` row.

**Group mode:** Reset specific subset row only — [06 Group decision](./06-group-decision.md).

### Auto-advance edge cases (FROZEN)

| Case | Behavior |
|------|----------|
| Quorum already satisfied after reset | Auto-advance to next level (audit log) |
| No eligible users remain at level | Auto-advance — form should not stay stuck |
| Final level auto-advance | Form → `completed` per existing terminal logic |

### DocuSeal invalidation

`invalidateDocusealLevelKeys()` called on restart to prevent stale callback races.

**Open item:** Explicit DocuSeal envelope cancel — confirm with product ([08 E-sign TODO](./08-esign.md)).

### Terminal state guard

**FROZEN:** Restart only when level status is `esign-initiated`. Block on `rejected`, `referback`, `executed`.

---

## Stuck detection

**File:** `stuck-esign.ts`

Identifies stuck rows on parent or subset for ESIGN tab listing and recovery flags.

---

## Module links

| Module | Interaction |
|--------|-------------|
| [04 Form detail](./04-form-detail.md) | Exposes `isResendEsign`, `isRestartWorkflow` |
| [06 Group decision](./06-group-decision.md) | Subset-only reset; quorum re-check |
| [07 SLA](./07-sla.md) | Recompute `slaExceedsAt` on reset row |
| [09 Notifications](./09-notifications.md) | Resend uses esign invite path |

---

## Key files

```
apps/client-api/src/app/form-actions/
├── form-actions.controller.ts
└── esign-recovery/
    ├── esign-recovery.service.ts
    ├── restart-workflow.ts
    ├── stuck-esign.ts
    └── invalidate-docuseal-level.ts
```

---

## Migration note

Deprecating legacy `actions.retrigger` in favor of `isResendEsign` / dedicated APIs — confirm FE fully migrated before removal.
