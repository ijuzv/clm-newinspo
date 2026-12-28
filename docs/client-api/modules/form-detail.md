# Module: Form Detail

**Path:** `apps/client-api/src/app/form-detail/`  
**Base:** `/api/form-detail`  
**Deep spec:** [`docs/workflow-engine/04-form-detail.md`](../../workflow-engine/04-form-detail.md)

---

## Purpose

Runtime detail view for a form submission: payload, workflow steps, activity, action flags, tab access, RFP overview when linked. Mutations still go through form-actions / confirm-signed.

---

## Routes

| Method | Route | Behavior |
|--------|-------|----------|
| GET | `/:id?tabType=` | Full detail + flags |
| POST | `/:id/confirm-signed-document` | Offline CP → `executed` → promote |

Tab types: My request, my approvals, team approvals, e-sign approvals, my approved list, repository detail (`constants/tab-types.ts`).

---

## Key pieces

- `mappers/actions.builder.ts` — UI action flags
- `tab-access/tab-access.ts` — bucket membership (shared with action gates)
- `map-rfp-overview.ts` — awarded RFP context on detail
- `engines/detail-permission-validation.engine.ts`

Changing who can act must stay aligned with `form-actions` validators and e2e 02/09.
