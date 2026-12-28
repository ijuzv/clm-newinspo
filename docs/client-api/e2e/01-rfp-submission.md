# E2E: RFP Submission

**Goal:** Create/update an RFP and move it from draft to either publish-workflow (`pending_approval`) or immediate `published` when workflow is skipped.

**Primary code:** `apps/client-api/src/app/rfp/`  
**Module doc:** [../modules/rfp.md](../modules/rfp.md)

---

## APIs

| Method | Route | Service |
|--------|-------|---------|
| `POST` | `/api/rfp/draft` | `RfpService.createDraft` → `persist(DRAFT)` |
| `PUT` | `/api/rfp/:id/draft` | `RfpService.updateDraft` |
| `POST` | `/api/rfp/:id/submit` | `RfpService.submitDraft` → `persist(SUBMIT)` |
| `POST` | `/api/rfp` | `RfpService.submit` (create + submit) |
| `PUT` | `/api/rfp/:id` | `RfpService.updateInReferback` (refer-back resubmit) |

---

## Workflow skip flag

Tenant setting: `admin.modulePrefixSettings` where `module = 'rfp'` and `isActive = true`.

| `skipWorkflowApprovals` | Result on submit |
|-------------------------|------------------|
| `true` | Bypass → `published`, `isWorkflowApprovalMapped = false` |
| `false` / `null` / missing / inactive row | Run workflow → `submitted` then `pending_approval`, mapped `true` |

Helpers: `rfp-workflow-bypass.ts` → `shouldBypassRfpWorkflow` / `isRfpWorkflowSkipped`  
Status resolution: `resolve-rfp-persist-statuses.ts` → `resolveRfpPersistStatuses`

---

## Flow

```
DRAFT
  │
  ├─ intent=draft ──────────────────────────────► status=draft
  │                                               isWorkflowApprovalMapped=false
  │
  └─ intent=submit
        │
        ├─ bypass=true ─────────────────────────► published
        │     mapWorkflow=false                   + rfpScheduleSync.afterPublished
        │                                         + notifyRfpPublished
        │
        └─ bypass=false ────────────────────────► write submitted
              mapWorkflow=true                      then pending_approval
              allocate rfpNumber
              instantiate workflow (if no live publish approvals)
              notifyRfpPendingOnSubmit
```

### Persist steps (`RfpService.persist`)

1. Validate DTO (`strictEnums` when submit).
2. If submit: `bypassWorkflow = await shouldBypassRfpWorkflow(db)`.
3. `resolveRfpPersistStatuses({ intent, bypassWorkflow })`.
4. Only **draft** rows can be updated for draft/submit-from-draft paths.
5. Create/update `rfpSubmissions` with `isWorkflowApprovalMapped: mapWorkflow`.
6. On submit: allocate module code (`allocateModuleCode(..., 'rfp')`).
7. Replace children (vendors, responses, …). Invites get invitation status `open` when final status is `pending_approval` or `published` (`initialVendorInvitationStatus`).
8. If `mapWorkflow`: `WorkflowInstantiationService.instantiate({ rfpSubmissionId, formTemplateId, ... })` then promote to `pending_approval`.
9. After commit: schedule sync + mails for published; pending mail for workflow path.

### Refer-back resubmit

`PUT /api/rfp/:id` when status is `refer_back` (requestor):

- Writes through `submitted` → children for `pending_approval`.
- If mapped: `applyRfpReferbackResubmit` (does **not** re-check bypass).
- Status → `pending_approval` + pending mail.

---

## Status graph (submission slice)

```
draft ──submit+workflow──► submitted → pending_approval
draft ──submit+bypass────► published
refer_back ──PUT :id─────► submitted → pending_approval
```

Full RFP graph: [03-rfp-publish-vendor-invite.md](./03-rfp-publish-vendor-invite.md), [06-proposal-evaluation.md](./06-proposal-evaluation.md)

---

## Do not break

- Bypass path must keep `isWorkflowApprovalMapped = false` so `POST /api/rfp/actions` stays blocked.
- Workflow path must instantiate against the **RFP template form type** published setup.
- Changing bypass semantics requires updating this doc + `rfp-workflow-bypass.ts` checks.

---

## Source index

- `rfp/rfp.service.ts` — `persist`, `submit`, `submitDraft`, `updateInReferback`
- `rfp/resolve-rfp-persist-statuses.ts`
- `rfp/rfp-workflow-bypass.ts`
- `workflow-engine/workflow-instantiation.service.ts`
- `libs/workflow/src/lib/constants/rfp-status.ts`
