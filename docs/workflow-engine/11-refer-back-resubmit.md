# 11 — Refer-Back Resubmit

**Index:** [README](./README.md)  
**Preceded by:** [03 Form actions — refer back](./03-form-actions.md)  
**Uses:** [07 SLA](./07-sla.md), [05 Delegation](./05-delegation.md) (re-resolved on demand)

**Code:** `apps/client-api/src/app/form-submissions/refer-back-resubmit/`

---

## Purpose

When a form is in `referback` status, the **requestor** edits and resubmits via `PUT /api/form-submissions/:id`. This reopens the workflow without re-instantiating from template.

---

## API

| Method | Path | Actor | Precondition |
|--------|------|-------|--------------|
| PUT | `/api/form-submissions/:id` | Requestor | Form `status = referback` |

Called from [01 Form submission](./01-form-submission.md) service after payload update.

---

## Reinitiate mode (FROZEN)

Mode is read from **snapshotted** `referbackReinitiateFlow` on the refer-back approval row — set at [02 Workflow instantiation](./02-workflow-instantiation.md) from level options.

| Mode | Value | Behavior |
|------|-------|----------|
| **Resume** | `resume` (default) | Reopen only the refer-back level |
| **Restart** | `restart` | Reset entire workflow to level 1 |

---

## Restart flow

**Function:** `applyReferbackResubmit()` — restart branch

```mermaid
flowchart LR
  A["Delete all subset rows"] --> B["Reset all approval rows"]
  B --> C["Level 1 → pending"]
  C --> D["Levels 2..N → upcoming"]
  D --> E["Clear stamps + e-sign"]
  E --> F["Recompute level 1 SLA"]
  F --> G["Form → pending"]
```

| Action | Detail |
|--------|--------|
| Subset | `deleteMany` for submission |
| Each approval row | `upcoming` except first → `pending` |
| Stamps | `userId`, `delegateUserId`, `actionAt`, `comments` cleared |
| E-sign | Cleared via `approvalEsignClearData()` |
| SLA | First level `slaExceedsAt` recomputed — [07 SLA](./07-sla.md) |
| Form | `status = pending`, e-sign fields cleared |

---

## Resume flow

**Function:** `applyReferbackResubmit()` — resume branch

| Action | Detail |
|--------|--------|
| Refer-back row | → `pending`; clear stamps, comments, e-sign |
| SLA | Recompute on refer-back level |
| Subset (group level) | If group mode + `userId` on refer-back row, reset matching subset row |
| Other levels | Unchanged (already approved levels stay approved) |

```mermaid
flowchart LR
  RB["Find refer-back row<br/>(highest levelOrder)"] --> P["Set row → pending"]
  P --> S{"Group level?"}
  S -->|yes| SUB["Reset matching subset row"]
  S -->|no| DONE["Form → pending"]
  SUB --> DONE
```

---

## Delegation after resume (FROZEN)

Delegation is **not** snapshotted on resubmit. At next action:
- [05 Delegation](./05-delegation.md) resolver loads active `delegateUserMapping`
- Owner or delegate (if valid) can approve / reject / refer back again

---

## Workflow-routing fields

On resubmit, fields with `businessLogic` may be **locked** — see `mergeReferbackPayload` in `form-submissions.value.mapper.ts`.

Prevents requestor from changing contract value to skip approval levels after refer-back. Referback writes parent columns with the existing submission meta mapping and does not re-instantiate workflow.

---

## Link to form detail

| Before resubmit | Tab |
|-----------------|-----|
| Requestor edits | MY_REQUEST — `isEdit = true` when `referback` — [04 Form detail](./04-form-detail.md) |

---

## Error cases

| Condition | Response |
|-----------|----------|
| No refer-back approval row | 400 Bad Request |
| No approval rows at all | 400 Bad Request |

---

## Key files

```
apps/client-api/src/app/form-submissions/
├── form-submissions.service.ts          # calls applyReferbackResubmit
└── refer-back-resubmit/
    ├── apply-referback-resubmit.ts
    ├── apply-referback-resubmit.check.ts
    └── esign-clear-fields.ts            # shared with 10-esign-recovery
```

---

## Full refer-back cycle

```mermaid
sequenceDiagram
  participant A as Approver
  participant FA as Form actions
  participant R as Requestor
  participant FS as Form submissions
  participant WA as Workflow actions

  A->>FA: referBack
  FA->>FA: form.status = referback
  R->>FS: PUT /form-submissions/:id
  FS->>FS: applyReferbackResubmit (resume|restart)
  FS->>FS: form.status = pending
  A->>WA: approve | reject | referBack
```

See [03 Form actions](./03-form-actions.md) for refer-back segment.
