# Module: Workflow Setups

**Path:** `apps/client-api/src/app/workflow-setups/`  
**Base:** `/api/workflow-setups`  
**E2E:** [02-workflow-map.md](../e2e/02-workflow-map.md)

---

## Purpose

Designer CRUD for workflow maps bound to a form type: levels, business conditions, options (SLA, group, e-sign, notifications, refer-back flow).

---

## Routes

| Method | Route | Notes |
|--------|-------|-------|
| GET | `/` | List draft/published/inactive |
| POST | `/` | Create |
| GET | `/:id` | Detail |
| PUT | `/:id` | Update **draft** only |
| POST | `/:id/versions` | Publish next version (retire previous) |
| DELETE | `/:id` | Soft-delete setup |

---

## Runtime-relevant rules

- One active **published** setup per `formTypeId`
- Approver types: `role_based`, `department_based`, `reporting_manager`
- Soft-deactivate levels without renumbering `levelOrder` (`softDeactivateLevels`)
- Runtime reads published setup via instantiation — not this controller

Deep validation/options: also covered in `docs/workflow-engine/`.

---

## Source

- `workflow-setups.service.ts`, `workflow-setups.controller.ts`
- `workflow-setups.schema.mapper.ts`
- DTOs under `dto/`
