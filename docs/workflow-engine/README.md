# CLM Workflow Engine — Specification Index

**Version:** 1.1  
**Last updated:** 2026-09-29  
**Audience:** Backend, frontend, QA, product

This folder is the **source of truth for shared contract workflow behavior** (form submit → instantiate → form-actions → SLA / e-sign / group / delegation). Each module spec is self-contained but cross-linked. When changing one module, read its spec **and** the linked modules listed in [Module dependency map](#module-dependency-map).

**RFP / proposals / evaluation / repository e2e** live in [`docs/client-api/`](../client-api/README.md). The shared instantiate library and `submissionApprovals` shape are documented here; RFP-specific action engines and status graphs are documented there.

---

## Quick navigation

| # | Module | Spec | Primary code |
|---|--------|------|--------------|
| — | Shared data model | [00-data-model.md](./00-data-model.md) | `libs/client-database/prisma/schema.prisma` |
| 1 | Form submission | [01-form-submission.md](./01-form-submission.md) | `apps/client-api/src/app/form-submissions/` |
| 2 | Workflow instantiation | [02-workflow-instantiation.md](./02-workflow-instantiation.md) | `apps/client-api/src/app/workflow-engine/`, `libs/workflow/` |
| 3 | Form actions | [03-form-actions.md](./03-form-actions.md) | `apps/client-api/src/app/form-actions/` |
| 4 | Form detail & tabs | [04-form-detail.md](./04-form-detail.md) | `apps/client-api/src/app/form-detail/` |
| 5 | Delegation | [05-delegation.md](./05-delegation.md) | `apps/client-api/src/app/delegation/` |
| 6 | Group decision | [06-group-decision.md](./06-group-decision.md) | `form-actions/.../group-resolution.ts` |
| 7 | SLA | [07-sla.md](./07-sla.md) | `advance.level.ts`, `apps/client-api/src/app/cron/jobs/` |
| 8 | E-sign | [08-esign.md](./08-esign.md) | `docuseal/`, `form-actions/`, `esign/` |
| 9 | Notifications | [09-notifications.md](./09-notifications.md) | `workflow-notifications/` |
| 10 | E-sign recovery | [10-esign-recovery.md](./10-esign-recovery.md) | `form-actions/esign-recovery/` |
| 11 | Refer-back resubmit | [11-refer-back-resubmit.md](./11-refer-back-resubmit.md) | `form-submissions/refer-back-resubmit/` |
| 12 | Admin role & form actions | [12-admin-role.md](./12-admin-role.md) | `common.validation.ts`, `approve.segment.ts`, `actions.builder.ts` |

**Related docs (outside this folder):**

- [Client-API module + e2e flows](../client-api/README.md) — RFP (with/without workflow), publish, evaluation, repository, cron
- [DocuSeal API](../docuseal-api.md) — initiate-level, callbacks, level keys
- [Notification architecture](../notification-architecture.md) — outbox, worker, template rendering
- [Scheduled jobs ops](../scheduled-jobs-ops.md) — EventBridge / SQS / cron fallback

**Change log:** [CHANGELOG.md](./CHANGELOG.md)

---

## Three runtime action engines (do not mix)

| Domain | HTTP | Spec home |
|--------|------|-----------|
| Contract form | `POST /api/form-actions` | This folder ([03](./03-form-actions.md)) |
| RFP publish approval | `POST /api/rfp/actions` | [client-api e2e / modules](../client-api/README.md) |
| Proposal evaluation | `POST /api/proposal-evaluation/rfps/:rfpId/actions` | [client-api](../client-api/README.md) |

All three may share `WorkflowInstantiationService` + `submissionApprovals`. Only contracts use form-actions.

---

## End-to-end lifecycle

```mermaid
flowchart TB
  subgraph P1["Phase 1 — Submit"]
    S1["01 Form Submission"]
    S2["02 Workflow Instantiation"]
    S1 --> S2
  end

  subgraph P2["Phase 2–4 — Actions"]
    D["04 Form Detail<br/>(permissions + flags)"]
    A["03 Form Actions<br/>approve | reject | referBack | completeStep"]
    D --> A
  end

  subgraph Cross["Cross-cutting"]
    DM["00 Data Model"]
    DEL["05 Delegation"]
    GRP["06 Group Decision"]
    SLA["07 SLA"]
  end

  subgraph P5["Phase 5 — E-sign"]
    ES["08 E-Sign"]
    REC["10 E-Sign Recovery"]
    ES --> REC
  end

  subgraph Post["Post-action"]
    N["09 Notifications"]
  end

  subgraph Resubmit["Refer-back loop"]
    RB["11 Refer-back Resubmit"]
  end

  S2 --> DM
  S2 --> D
  A --> DEL
  A --> GRP
  A --> SLA
  A --> ES
  A --> N
  A --> RB
  RB --> S1
```

---

## Module dependency map

When you change **module X**, also review **linked modules**:

| If you change… | Also read… | Why |
|----------------|------------|-----|
| [01 Form submission](./01-form-submission.md) | [02](./02-workflow-instantiation.md), [00](./00-data-model.md), [09](./09-notifications.md) | Instantiates workflow; first pending notify |
| [02 Workflow instantiation](./02-workflow-instantiation.md) | [00](./00-data-model.md), [06](./06-group-decision.md), [07](./07-sla.md) | Snapshots options onto approval rows |
| [03 Form actions](./03-form-actions.md) | [04](./04-form-detail.md), [05](./05-delegation.md), [06](./06-group-decision.md), [07](./07-sla.md), [08](./08-esign.md), [09](./09-notifications.md), [12 Admin role](./12-admin-role.md) | Core mutation path |
| [04 Form detail](./04-form-detail.md) | [03](./03-form-actions.md), [05](./05-delegation.md), [10](./10-esign-recovery.md), [12 Admin role](./12-admin-role.md) | Action flags must match action engine gates |
| [05 Delegation](./05-delegation.md) | [03](./03-form-actions.md), [04](./04-form-detail.md), [06](./06-group-decision.md) | Shared `delegation.access.ts` |
| [06 Group decision](./06-group-decision.md) | [03](./03-form-actions.md), [08](./08-esign.md), [05](./05-delegation.md) | Subset table + serial e-sign |
| [07 SLA](./07-sla.md) | [02](./02-workflow-instantiation.md), [03](./03-form-actions.md), [08](./08-esign.md) | Deadline set on level open |
| [08 E-sign](./08-esign.md) | [03](./03-form-actions.md), [06](./06-group-decision.md), [10](./10-esign-recovery.md) | FE initiate + callback advance |
| [09 Notifications](./09-notifications.md) | [03](./03-form-actions.md), [01](./01-form-submission.md) | Post-transaction emit |
| [10 E-sign recovery](./10-esign-recovery.md) | [08](./08-esign.md), [04](./04-form-detail.md), [06](./06-group-decision.md) | Restart/resend flags on detail |
| [11 Refer-back resubmit](./11-refer-back-resubmit.md) | [03](./03-form-actions.md), [05](./05-delegation.md), [07](./07-sla.md) | Resume vs restart paths |

---

## Core design principles

1. **Snapshot at submit** — Workflow level options are copied onto `submissionApprovals` at instantiation. In-flight forms are not affected by workflow config changes.
2. **Single action API** — `POST /api/form-actions` with `action: approve | reject | referBack | completeStep`. Backend resolves pending level from `formId` (`completeStep` also accepts `esign-initiated`).
3. **Shared gates** — Form detail action flags and form-action validators use the same delegation and tab-access logic.
4. **On-demand delegation** — Delegate mappings are resolved at action time, not stored on approval rows at submit (except `delegationApproval` boolean snapshot).
5. **Post-transaction notifications** — Email emit never fails the HTTP response.
6. **Row locking** — Pending approval row locked with `FOR UPDATE` inside transaction to prevent concurrent double-action.

---

## API surface (summary)

| Method | Path | Spec |
|--------|------|------|
| POST | `/api/form-submissions` | [01](./01-form-submission.md) |
| POST | `/api/form-submissions/:id/submit` | [01](./01-form-submission.md) |
| POST | `/api/form-submissions/:id/amend-submit` | [01](./01-form-submission.md) |
| PUT | `/api/form-submissions/:id` | [11](./11-refer-back-resubmit.md) |
| GET | `/api/form-submissions/rfp/:id/context` | [01](./01-form-submission.md) + [client-api](../client-api/e2e/09-contract-lifecycle.md) |
| GET | `/api/form-detail/:id?tabType=` | [04](./04-form-detail.md) |
| POST | `/api/form-detail/:id/confirm-signed-document` | [04](./04-form-detail.md), [08](./08-esign.md) |
| POST | `/api/form-actions` | [03](./03-form-actions.md) |
| POST | `/api/form-actions/resend-esign` | [10](./10-esign-recovery.md) |
| POST | `/api/form-actions/restart-workflow` | [10](./10-esign-recovery.md) |
| POST | `/api/form-actions/retrigger-counterparty-sign` | [10](./10-esign-recovery.md) |
| PATCH | `/api/profile` | [05](./05-delegation.md) |
| POST | `/api/esign/*`, DocuSeal callback | [08](./08-esign.md), [docuseal-api](../docuseal-api.md) |
| POST | `/api/cron/sla-auto-approve`, `sla-escalate` | [07](./07-sla.md) |

RFP / evaluation / repository cron routes: [client-api e2e/08](../client-api/e2e/08-cron-jobs.md).

---

## Constants reference

Form / approval status strings live in `libs/workflow/src/lib/constants/status.ts`.  
RFP / proposal statuses: `rfp-status.ts`, `proposal-status.ts` under the same package.  
**Never use magic strings** in new code — import from `@clm/workflow`. Cross-layer map: [status-vocabulary.md](../status-vocabulary.md).

---

## How to update these specs

1. Change code and spec in the same PR when **contract / shared engine** behavior changes.
2. Add an entry to [CHANGELOG.md](./CHANGELOG.md).
3. Update cross-links if a module boundary moves.
4. Mark frozen business rules with **FROZEN** in the spec body.
5. If the change is RFP / proposal / evaluation / repository-only, update [`docs/client-api/`](../client-api/README.md) instead (or in addition when the shared instantiate/SLA shape changes).
