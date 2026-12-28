# Module: Workflow Notifications

**Path:** `apps/client-api/src/app/workflow-notifications/`  
**Deep spec:** [`docs/workflow-engine/09-notifications.md`](../../workflow-engine/09-notifications.md)

---

## Purpose

Emit workflow-related emails/notifications for form (and shared helpers used by RFP/eval mails): pending, mid-approve, reject, refer-back, completed, executed, auto-approved, escalated.

---

## Key pieces

| File | Role |
|------|------|
| `workflow-notification.service.ts` | Form post-action / first pending / completed |
| `emit-workflow-notification.ts` | Emit pipeline |
| `resolve-recipient-emails.ts` | Approver / requestor emails |
| `build-notification-context.ts` | Template context |
| `template-codes.ts` | Codes including RFP-specific |
| `mid-level-approved.guard.ts` | When mid-approve mails fire |

RFP/proposal mails often live beside those modules (`rfp-*-mail.ts`, `proposal-award-mail.ts`) but reuse helpers here.

Template catalog / admin CRUD: `notification-templates/`. Outbox architecture: `docs/notification-architecture.md`.
