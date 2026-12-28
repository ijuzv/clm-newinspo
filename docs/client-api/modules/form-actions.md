# Module: Form Actions

**Path:** `apps/client-api/src/app/form-actions/`  
**Base:** `/api/form-actions`  
**E2E:** [02](../e2e/02-workflow-map.md), [09](../e2e/09-contract-lifecycle.md)  
**Deep spec:** [`docs/workflow-engine/03-form-actions.md`](../../workflow-engine/03-form-actions.md)

---

## Purpose

Contract approval actions against `submissionApprovals` for `submissionId`.

---

## Routes

| Method | Route | Purpose |
|--------|-------|---------|
| POST | `/` | `approve` \| `reject` \| `referBack` \| `completeStep` |
| POST | `/resend-esign` | Recovery |
| POST | `/restart-workflow` | Admin stuck e-sign reset |
| POST | `/retrigger-counterparty-sign` | Requestor CP retrigger |

Engine: `form-action-engine/form-action.engine.ts` → segments under `segments/`.

---

## Segments

| Action | File | Outcome |
|--------|------|---------|
| approve | `approve.segment.ts` + `advance.level.ts` + `group-resolution.ts` | Advance / e-sign / terminal |
| reject | `reject.segment.ts` | Form `rejected` |
| referBack | `refer-back.segment.ts` | Form `referback` |
| completeStep | `complete-step.segment.ts` | Admin force advance |

After terminal `executed`: promote to repository + schedule sync.  
E-sign after approve: `initiate-esign-after-approve.ts`.  
After terminal `completed`: Online final countersignature start is **awaited before the response** (Lambda freezes after-response work); action/completed emails stay after-response. `restart-workflow` does the same when the reset completes the last level.

---

## Not for

- RFP publish → use `rfp/actions`
- Proposal evaluation → use `proposal-evaluation`

---

## Change rules

Group/SLA/e-sign changes must update e2e 02, this module doc, and the matching `docs/workflow-engine/*` specs.
