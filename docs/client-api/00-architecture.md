# Client-API Architecture

**Code root:** `apps/client-api/src/app/`  
**Nest bootstrap:** `app.module.ts`  
**Global prefix:** `/api`

Anonymous `GET /api/config` still returns this deployment’s admin-plane flags. It also returns tenant `branding` (`websiteTitle`, logo preview URLs, `primaryColor`, `secondaryColor`) from `admin.platformSettings` in the tenant database resolved by `CLIENT_SLUG`.

---

## Mental model

```
┌─────────────────────────────────────────────────────────────────┐
│                     client-api (Nest)                            │
├──────────────┬──────────────┬───────────────────────────────────┤
│ Contract     │ RFP publish  │ Sourcing (proposals + evaluation) │
│ form-submissions → form-actions → esign → repository            │
│              │ rfp + rfp/actions                                │
│              │              │ proposals + proposal-evaluation   │
├──────────────┴──────────────┴───────────────────────────────────┤
│ Shared: workflow-setups → workflow-engine → submissionApprovals │
│         workflow-notifications, cron, scheduled-jobs, delegation│
└─────────────────────────────────────────────────────────────────┘
```

**Form submissions** = contract *request* lifecycle (not RFP).  
**RFP** = sourcing request → publish → invite → evaluation → award.  
**Contract repository** = post-`executed` catalog (`contractDetails` + `linkedContractDetails`).  
**Vendors** = `organisations` CRUD used by RFP invites and contracts.

---

## Shared persistence concepts

| Concept | Where | Notes |
|---------|-------|-------|
| Workflow map (designer) | `workflowSetups` + `workflowLevels` | One active published per form type |
| Runtime approvals | `submissionApprovals` | Subject = `submissionId` **or** `rfpSubmissionId` |
| Publish vs eval on RFP | `isProposalEvaluation` | `false` = publish chain; `true` = evaluation chain |
| RFP workflow mapped | `rfpSubmissions.isWorkflowApprovalMapped` | Set at submit; gates `POST /rfp/actions` |
| RFP bypass flag | `modulePrefixSettings.skipWorkflowApprovals` (`module=rfp`) | See [e2e/01-rfp-submission.md](./e2e/01-rfp-submission.md) |
| Canonical statuses | `libs/workflow` constants | Prefer importing `@clm/workflow` |

---

## Module dependency (high level)

```
workflow-setups ──► workflow-engine.instantiate
                         │
         ┌───────────────┼────────────────┐
         ▼               ▼                ▼
  form-submissions    rfp (publish)   proposal-evaluation-start
         │               │                │
         ▼               ▼                ▼
   form-actions      rfp/actions     proposal-evaluation actions
         │               │
         ▼               ▼
   esign + promote   open/close cron + proposals
         │
         ▼
  contract-management/repository
```

---

## Status sources of truth

| Domain | Canonical file |
|--------|----------------|
| Form / approval | `libs/workflow/src/lib/constants/status.ts` |
| RFP | `libs/workflow/src/lib/constants/rfp-status.ts` |
| Proposal | `libs/workflow/src/lib/constants/proposal-status.ts` |
| Cross-layer vocabulary | `docs/status-vocabulary.md` |

---

## What is *not* interchangeable

1. **RFP bypass** does not apply to normal contract submit. Contract submit always instantiates a published workflow (draft/import are the non-workflow create paths).
2. **Proposal evaluation** does not use `POST /rfp/actions` or `POST /form-actions`.
3. **Form SLA cron** (`/api/cron/sla-*`) targets form `submissionId`. **RFP publish SLA** uses `/api/cron/rfp/sla-*` (`isProposalEvaluation: false`). Evaluation levels are *not* auto-approved by those jobs.
4. **Group quorum** is supported on form/RFP publish; proposal evaluation allows **`anyone` only**.

---

## Related deep specs

- Contract workflow internals: [`docs/workflow-engine/`](../workflow-engine/README.md)
- Cron/schedule ops: [`docs/scheduled-jobs-ops.md`](../scheduled-jobs-ops.md)
