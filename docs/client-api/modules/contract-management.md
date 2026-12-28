# Module: Contract Management

**Path:** `apps/client-api/src/app/contract-management/`  
**E2E:** [10-contract-repository.md](../e2e/10-contract-repository.md)

---

## Purpose

Aggregates **repository** (live contracts) and **finance** (scaffold). Promote helper lives here and is called when form submissions reach `executed`.

---

## Submodules

| Area | Path | Status |
|------|------|--------|
| Repository | `repository/` | List, detail, renew/amend/suspend |
| Finance | `contract-finance/` | Empty Nest scaffold |
| Common | `common/contract-status.ts`, `contract-copy.ts` | Statuses + copy rules |
| Promote | `promote-submission-to-contract-repository.ts` | Idempotent promote |

Repository base: `/api/contract-management/repository`

---

## Promote call sites

- Form action engine (terminal executed)
- Form detail confirm-signed-document
- E-sign callback workflow
- Form submissions import (executed rows)

---

## Cron

See [cron module](./cron.md) — expire + activate-upcoming jobs.

Changing promote/status rules → update e2e 09 + 10.
