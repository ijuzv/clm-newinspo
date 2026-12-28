# 09 — Notifications

**Index:** [README](./README.md)  
**Triggered after:** [01 Form submission](./01-form-submission.md), [03 Form actions](./03-form-actions.md), [07 SLA cron](./07-sla.md)  
**Architecture:** [Notification architecture](../notification-architecture.md)

**Code:** `apps/client-api/src/app/workflow-notifications/`

---

## Purpose

Send workflow emails based on action type and per-level notification configuration. Emits are **post-transaction** and **non-blocking** — failures are logged, HTTP response always succeeds.

---

## Trigger map

```mermaid
flowchart TB
  SUB["01 Submit"] --> P1["pending → first approvers"]
  APP["03 Approve"] --> P2["pending → next approvers"]
  APP --> A1["approved / completed → requestor"]
  REJ["03 Reject"] --> R1["rejected → requestor"]
  REF["03 Refer back"] --> RB1["referback → requestor"]
  CRON["07 SLA cron"] --> AA["auto_approved"]
  CRON --> ESC["escalated"]
  ESIGN["08 E-sign"] -.-> TODO["esign_invite TODO"]
```

---

## Service entry points

**File:** `workflow-notification.service.ts`

| Method | When called |
|--------|-------------|
| `notifyAfterFormAction()` | After [03 Form actions](./03-form-actions.md) transaction |
| `notifyFirstPendingApprovers()` | After [01 Form submission](./01-form-submission.md) |

---

## Template resolution

1. Lookup `notificationTemplateTypes.code` — see template codes below
2. Load active automatic `notificationTemplates` (`triggerType = automatic`)
3. Interpolate placeholders (`{{contract_id}}`, `{{contract_name}}`, `{{action_link}}`, etc.)
4. Emit via tenant notification outbox — [../notification-architecture.md](../notification-architecture.md)

`action_link` for approver mail (`pending`, escalation, SLA auto-approve) is `/contracts/:id?tabType=myApprovals`. Requestor terminal mail (`completed`, `executed`) uses `tabType=myRequest`.

**Loader:** `load-automatic-template.ts`  
**Emitter:** `emit-workflow-notification.ts`  
**Context builder:** `build-notification-context.ts`

---

## Template codes (workflow)

**File:** `template-codes.ts`

| Code | Trigger | Recipients | Linked module |
|------|---------|------------|---------------|
| `pending` | Submit; approve opens next level | Next-level approvers (+ CC requestor per config) | [01](./01-form-submission.md), [03](./03-form-actions.md) |
| `approved` | Approve with requestor notification flag | Requestor | [03](./03-form-actions.md) |
| `completed` | Final level approved | Requestor | [03](./03-form-actions.md) |
| `rejected` | Reject | Requestor (+ comments) | [03](./03-form-actions.md) |
| `referback` | Refer back | Requestor (+ comments) | [03](./03-form-actions.md) |
| `auto_approved` | SLA cron auto-approve | Requestor | [07 SLA](./07-sla.md) |
| `escalated` | SLA cron escalate | Managers/admins | [07 SLA](./07-sla.md) |
| `esign_invite` | E-sign initiated | Signers | [08 E-sign](./08-esign.md) — **TODO** |
| `esign_declined` | DocuSeal declined | — | [08](./08-esign.md) |
| `esign_trigger` | Manual trigger | — | [08](./08-esign.md) |
| `esign_expired` | Envelope expired | — | Seed gap in V56 |
| `fulfilled` | — | — | Seeded, **unused** in emit code |

---

## Per-level configuration (snapshotted)

On each `submissionApprovals` row at submit — [02 Workflow instantiation](./02-workflow-instantiation.md):

| Flag | Effect |
|------|--------|
| `approvalNotificationToRequester` | Send `approved` / `completed` to requestor on approve |
| `approvalNotificationToNextApprover` | Send `pending` to next level when current completes |

---

## Approve notification logic

After approve transaction (`notifyAfterFormAction`):

1. If action = reject → `rejected` to requestor
2. If action = referBack → `referback` to requestor
3. If action = approve:
   - If level completed + form still pending + next approver flag → `pending` to next approvers
   - If requestor notification flag → `approved` or `completed` (final level)

---

## Delegate notifications

Separate from workflow path — profile delegation changes use `DelegateNotificationService`:

- `delegate_user_enabled_always`
- `delegate_user_enabled_until`
- `delegate_user_disabled`

See [05 Delegation](./05-delegation.md).

---

## Resend e-sign email

**Not** workflow notification service — handled by DocuSeal resend path with `ESIGN_INVITE` template.

See [10 E-sign recovery](./10-esign-recovery.md).

---

## TODOs

| Item | Location |
|------|----------|
| Notify signers on `ESIGN_INITIATED` | `workflow-notification.service.ts` |
| Absolute action links | `CLIENT_WEB_ORIGIN` in context builder |
| Re-seed `esign_expired` template | Flyway migration |
| Wire `fulfilled` template | Product decision |

---

## Key files

```
apps/client-api/src/app/workflow-notifications/
├── workflow-notification.service.ts
├── emit-workflow-notification.ts
├── load-automatic-template.ts
├── build-notification-context.ts
└── template-codes.ts

apps/client-api/src/app/delegate-notifications/
└── emit-delegate-notification.ts
```

**Admin UI:** `apps/client-web/src/features/notification-templates/`  
**Admin API:** `apps/client-api/src/app/notification-templates/`
