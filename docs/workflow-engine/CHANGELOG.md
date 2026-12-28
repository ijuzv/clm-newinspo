# Changelog

All notable spec changes for the workflow engine documentation.

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

---

## [1.1.1] — 2026-10-01

### Changed

- Requestor `completed` and `executed` mail links open `/contracts/:id?tabType=myRequest`. Approver `pending` stays on `myApprovals`.

## [1.1.0] — 2026-09-29

### Changed — sync with post–Aug 2026 implementation

Docs had drifted after v1.0 (contract-only). Synced shared engine specs to current `client-api` / `@clm/workflow` without moving RFP e2e into this folder.

- **README** — Scope clarified (contract SoT + link to `docs/client-api`); three action engines called out; API surface expanded (amend, RFP context, esign recovery, confirm-signed, cron).
- **00-data-model** — `submissionApprovals` subjects: `rfpSubmissionId`, `isProposalEvaluation`; dual unique constraints; subset RFP fields; formSubmission `rfpSubmissionId` / `parentContractId`.
- **01-form-submission** — Amend, import (no instantiate), RFP award context, promote-on-executed links; no contract bypass flag.
- **02-workflow-instantiation** — Multi-subject instantiate (`submissionId` | `rfpSubmissionId` + eval flag); call sites for RFP publish / evaluation; form status update only for contracts.
- **03-form-actions** — Explicit “contracts only”; sibling RFP/eval engines; promote to repository on `executed`.
- **06-group-decision** — RFP publish reuses helpers; evaluation `anyone` only.
- **07-sla** — Form vs RFP publish SLA cron/schedule families; evaluation has no auto-approve cron; schedule name patterns for `rfp-aa` / `rfp-esc` / RFP open-close.

### Docs ownership reminder

| Change type | Update |
|-------------|--------|
| Shared instantiate / form-actions / form SLA / e-sign / group / refer-back | This folder + CHANGELOG |
| RFP / proposal / evaluation / repository scenarios | [`docs/client-api/`](../client-api/README.md) |
| Both | Both (+ cross-links) |

---

## [1.0.0] — 2026-08-03

### Added

- Initial modular spec set under `docs/workflow-engine/`
- [README.md](./README.md) — index, architecture diagram, module dependency map
- [00-data-model.md](./00-data-model.md) — shared schema reference
- [01-form-submission.md](./01-form-submission.md)
- [02-workflow-instantiation.md](./02-workflow-instantiation.md)
- [03-form-actions.md](./03-form-actions.md)
- [04-form-detail.md](./04-form-detail.md)
- [05-delegation.md](./05-delegation.md)
- [06-group-decision.md](./06-group-decision.md)
- [07-sla.md](./07-sla.md)
- [08-esign.md](./08-esign.md)
- [09-notifications.md](./09-notifications.md)
- [10-esign-recovery.md](./10-esign-recovery.md)
- [11-refer-back-resubmit.md](./11-refer-back-resubmit.md)
- [12-admin-role.md](./12-admin-role.md) — admin-only / admin+same role / admin+different role matrix

### Documented (as-implemented)

- Single `POST /api/form-actions` with `approve | reject | referBack | completeStep` (admin-only completeStep)
- On-demand delegation via `delegateUserMapping` (no delegate userId at submit)
- Group decision: anyone / everyone / majority with subset table
- Serial e-sign per voter on group levels
- Reject/refer-back bypass group quorum
- E-sign recovery: resend (admin or initiator), restart (admin only)
- Refer-back resubmit: resume vs restart modes
- Post-transaction workflow notifications
- Admin role matrix: access bypass, group quorum bypass when not in bucket

### Known gaps captured in specs

- SLA should start after e-sign complete (TODO in `advance.level.ts`)
- `ESIGN_INITIATED` signer notification not wired
- Backend e-sign stub is no-op (FE initiates DocuSeal)
- `esign_expired` template seed gap after V56
- DocuSeal envelope cancel on restart — product decision pending

---

## How to add entries

When changing workflow behavior:

1. Update the relevant module spec(s)
2. Update [README.md](./README.md) dependency map if boundaries change
3. Add entry here with date, module, and **FROZEN** rule changes called out explicitly
