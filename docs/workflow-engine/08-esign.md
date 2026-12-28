# 08 — E-Sign

**Index:** [README](./README.md)  
**Triggered by:** [03 Form actions — approve](./03-form-actions.md)  
**Group mode:** [06 Group decision](./06-group-decision.md)  
**Recovery:** [10 E-sign recovery](./10-esign-recovery.md)  
**External doc:** [DocuSeal API](../docuseal-api.md)

**Code:**
- `apps/client-api/src/app/docuseal/`
- `apps/client-api/src/app/form-actions/stubs/esign.stub.ts`
- `apps/client-web/src/contract/approval-action-modal.tsx`

---

## Purpose

**Phase 5:** After approve, when level has `esignEnabled`, require DocuSeal signing (optional witness) before level completes and workflow advances.

---

## High-level flow

```mermaid
sequenceDiagram
  participant FE as client-web
  participant FA as POST /form-actions
  participant DS as POST /docuseal/initiate-level
  participant DOC as DocuSeal
  participant CB as docuseal callback

  FE->>FA: approve (+ witness if required)
  FA->>FA: status → esign-initiated
  FA-->>FE: subsetId (group) or level id
  FE->>DS: initiate-level (levelKey)
  DS->>DOC: create envelope
  DOC->>CB: signing complete
  CB->>CB: completeApprovedLevel + openNext
  CB->>CB: SLA on next level — see 07-sla.md
```

---

## Approve path (backend)

**Anyone mode:**
- Parent `submissionApprovals` → `approvalStatus = esign-initiated`
- Form may → `esign-initiated`

**Group mode (everyone / majority):**
- Subset row → `esign-initiated` via `recordSubsetApproveVote({ esignPending: true })`
- Parent stays `pending` until quorum
- Response includes `subsetId` as DocuSeal `levelKey`
- **FROZEN:** Serial e-sign — one voter at a time — [06](./06-group-decision.md)

**Stub:** `startEsignFlowStub()` is intentional no-op. Real initiation is **FE-driven** via DocuSeal API.

---

## Signer payload

When witness enabled (from approve request):
```typescript
signers: [
  { name: approverName, email: approverEmail },
  { name: witnessName, email: witnessEmail }  // always last
]
```

Approver identity from acting user (or delegate on-behalf-of stamp — [05 Delegation](./05-delegation.md)).

Witness fields stored on approval/subset row: `witnessName`, `witnessEmail`.

---

## DocuSeal integration

| Step | Endpoint / service |
|------|-------------------|
| Initiate | `POST /api/docuseal/initiate-level` (FE after form-action) |
| Callback | `docuseal-callback-workflow.service.ts` |
| Level key | `subsetId` (group) or `workflowLevelId` (anyone) |

Callback reuses:
- `completeApprovedLevel()` — [03 Form actions](./03-form-actions.md)
- `openNextUpcomingLevel()` — [07 SLA](./07-sla.md)
- Group quorum helpers — [06 Group decision](./06-group-decision.md)

**Full API detail:** [../docuseal-api.md](../docuseal-api.md)

---

## Stored e-sign fields

On `submissionApprovals` or `submissionApprovalsSubset` — [00 Data model](./00-data-model.md):

| Field | Purpose |
|-------|---------|
| `esignInitiatedAt` | When e-sign started |
| `esignCompletedAt` | When signing finished |
| `envelopeId`, `envelopeStatus` | DocuSeal envelope |
| `esignDocumentUrl` | Signed document URL |
| `witnessName`, `witnessEmail` | Witness details |

---

## Form detail / ESIGN tab

Forms with stuck e-sign appear on ESIGN tab — [04 Form detail](./04-form-detail.md).

**FROZEN:** `form.status` may be `pending` or `esign-initiated` while subset rows are mid-sign.

Recovery flags: [10 E-sign recovery](./10-esign-recovery.md)

---

## Notifications (TODO)

`ESIGN_INITIATED` signer invite not yet wired in workflow notification path.

Template codes exist: `esign_invite`, `esign_declined`, `esign_trigger`, `esign_expired`

See [09 Notifications](./09-notifications.md).

---

## Reject / refer-back

E-sign does not apply. Negative actions bypass e-sign state — [03 Form actions](./03-form-actions.md).

---

## Key files

```
apps/client-api/src/app/docuseal/
├── docuseal-callback-workflow.service.ts
└── ...

apps/client-api/src/app/form-actions/
├── stubs/esign.stub.ts
└── form-action-engine/segments/advance.level.ts

apps/client-web/src/contract/
├── approval-action-modal.tsx
└── docuseal-api.ts
```

---

## Known gaps

| Item | Notes |
|------|-------|
| Backend-initiated e-sign | Replace stub when provider wired server-side |
| SLA after e-sign complete | [07 SLA](./07-sla.md) TODO |
| DocuSeal cancel on restart | [10 Recovery](./10-esign-recovery.md) — race risk if not cancelled |
| `esign_expired` template seed | Missing from V56 migration |
