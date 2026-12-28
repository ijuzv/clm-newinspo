# E2E: Contract Repository

**Goal:** Post-execution catalog — list/detail, renew/amend/suspend, expire/activate crons, promote from executed submissions.

**Module:** [../modules/contract-management.md](../modules/contract-management.md)  
**Base path:** `/api/contract-management/repository`

---

## Data model

| Table | Role |
|-------|------|
| `contractDetails` | Root / live snapshot |
| `linkedContractDetails` | Version history (initial twin, renewals, amends) |

Statuses (`CONTRACT_REPOSITORY_STATUS` in `contract-management/common/contract-status.ts`):  
`active`, `upcoming`, `expired`, `suspended`, `amended`, `renewal`, `cancelled`, `closed` (not all are set by every action).

Date rules: `contract-copy.ts` — future start → upcoming; past end → expired; else active. Amend uses immediate lifecycle (ignores start).

---

## APIs

| Method | Route | Behavior |
|--------|-------|----------|
| `GET` | `/` | Filtered list (`tabType` My/Team, optional `invited`) |
| `GET` | `/:id` | Detail + linked chain + `canRenew` |
| `POST` | `/:id/actions` | `renew` \| `suspend` \| `amend` |

### Actions

| Action | Effect |
|--------|--------|
| **renew** | Navigate-only: `{ id, parentContractId }` — no status flip |
| **amend** | Navigate-only: `{ id, submissionId }` — root stays active until amend-submit |
| **suspend** | Root → `suspended`; declines open renewal submissions |

---

## Promote into repository

`promote-submission-to-contract-repository.ts` when form hits **`executed`**:

- Called from form-action engine, offline confirm-signed, e-sign callback, import
- New root + first linked; renewal → linked under parent; amend re-execute → supersede prior linked
- Idempotent if same submission already linked as active/upcoming

---

## Cron

| Route | Job |
|-------|-----|
| `POST /api/cron/contract-repository/expire` | Active past end, no upcoming linked → `expired` |
| `POST /api/cron/contract-repository/activate-upcoming` | Upcoming linked start ≤ today → active + copy to parent |

Schedules also synced via `scheduled-jobs` after promote/status change.

---

## Finance

`contract-management/contract-finance/` is an empty scaffold — no APIs yet.

---

## Source index

- `contract-management/repository/repository.service.ts`
- `contract-management/promote-submission-to-contract-repository.ts`
- `contract-management/common/contract-status.ts`, `contract-copy.ts`
- `cron/jobs/expire-contract-repository.job.ts`
- `cron/jobs/activate-upcoming-contract-repository.job.ts`
