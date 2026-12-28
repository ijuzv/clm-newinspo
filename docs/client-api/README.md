# Client-API Documentation Index

**Audience:** Backend agents and engineers changing `apps/client-api`  
**Rule:** Treat these docs as the flow map. Verify against code, then update the matching MD in the same change.

Contract **form workflow** deep-spec lives in [`docs/workflow-engine/`](../workflow-engine/README.md) (**v1.1**, synced 2026-09-29 for multi-subject instantiate + SLA scopes). This folder is the **client-api–anchored** map: modules, routes, statuses, and end-to-end business flows (RFP, proposals, evaluation, contracts, vendors, cron).

When shared engine behavior changes, update **both** `docs/workflow-engine/` (CHANGELOG) and the matching `docs/client-api/` e2e/module doc.

---

## How to use (agents)

1. Open the **e2e** doc for the business flow you are changing.
2. Open the **module** doc for the Nest folder you will edit.
3. Follow linked source paths; do not invent alternate engines.
4. After the code change, update the same MD(s) (status graph, route, flag, or dependency).

**Three action engines — never mix:**

| Domain | HTTP | Engine |
|--------|------|--------|
| Contract / form request | `POST /api/form-actions` | `form-actions/` |
| RFP publish approval | `POST /api/rfp/actions` | `rfp/actions/` |
| Proposal evaluation | `POST /api/proposal-evaluation/rfps/:rfpId/actions` | `proposal-evaluation/` |

---

## End-to-end flows

| # | Flow | Doc |
|---|------|-----|
| 1 | RFP submission (draft → workflow or bypass → published) | [e2e/01-rfp-submission.md](./e2e/01-rfp-submission.md) |
| 2 | Workflow map (role / dept / RM / conditions / group / SLA) | [e2e/02-workflow-map.md](./e2e/02-workflow-map.md) |
| 3 | RFP publish → vendor invite | [e2e/03-rfp-publish-vendor-invite.md](./e2e/03-rfp-publish-vendor-invite.md) |
| 4 | Manual invite + extend deadline | [e2e/04-manual-invite-extend-deadline.md](./e2e/04-manual-invite-extend-deadline.md) |
| 5 | Proposal submission (vendor) | [e2e/05-proposal-submission.md](./e2e/05-proposal-submission.md) |
| 6 | Proposal evaluation → award | [e2e/06-proposal-evaluation.md](./e2e/06-proposal-evaluation.md) |
| 7 | Award / reject / clarification | [e2e/07-award-reject-clarification.md](./e2e/07-award-reject-clarification.md) |
| 8 | Cron jobs (RFP, SLA, contract repo) | [e2e/08-cron-jobs.md](./e2e/08-cron-jobs.md) |
| 9 | Contract lifecycle | [e2e/09-contract-lifecycle.md](./e2e/09-contract-lifecycle.md) |
| 10 | Contract repository | [e2e/10-contract-repository.md](./e2e/10-contract-repository.md) |
| 11 | Vendor management | [e2e/11-vendor-management.md](./e2e/11-vendor-management.md) |

---

## Modules

| Module | Doc | Primary path |
|--------|-----|--------------|
| Architecture | [00-architecture.md](./00-architecture.md) | `apps/client-api/src/app/` |
| RFP | [modules/rfp.md](./modules/rfp.md) | `rfp/` |
| Proposals | [modules/proposals.md](./modules/proposals.md) | `proposals/` |
| Proposal evaluation | [modules/proposal-evaluation.md](./modules/proposal-evaluation.md) | `proposal-evaluation/` |
| Workflow setups | [modules/workflow-setups.md](./modules/workflow-setups.md) | `workflow-setups/` |
| Workflow engine | [modules/workflow-engine.md](./modules/workflow-engine.md) | `workflow-engine/` |
| Form submissions | [modules/form-submissions.md](./modules/form-submissions.md) | `form-submissions/` |
| Form actions | [modules/form-actions.md](./modules/form-actions.md) | `form-actions/` |
| Form detail | [modules/form-detail.md](./modules/form-detail.md) | `form-detail/` |
| Contract management | [modules/contract-management.md](./modules/contract-management.md) | `contract-management/` |
| Vendors | [modules/vendors.md](./modules/vendors.md) | `vendors/` |
| Cron | [modules/cron.md](./modules/cron.md) | `cron/` |
| Scheduled jobs | [modules/scheduled-jobs.md](./modules/scheduled-jobs.md) | `scheduled-jobs/` |
| Workflow notifications | [modules/workflow-notifications.md](./modules/workflow-notifications.md) | `workflow-notifications/` |
| E-sign | [modules/esign.md](./modules/esign.md) | `esign/` |

**Related:** [status-vocabulary.md](../status-vocabulary.md), [scheduled-jobs-ops.md](../scheduled-jobs-ops.md), [workflow-engine/](../workflow-engine/README.md)

---

## Maintenance checklist

When you change any of the following, update the linked doc in the same PR/chat:

- [ ] New/changed HTTP route or action verb
- [ ] Status transition or enum constant
- [ ] Workflow skip / mapping flag (`skipWorkflowApprovals`, `isWorkflowApprovalMapped`, `isProposalEvaluation`)
- [ ] Cron route or job eligibility
- [ ] Cross-module dependency (e.g. invite → proposal stub → evaluation start)
