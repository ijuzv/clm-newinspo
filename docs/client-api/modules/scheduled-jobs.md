# Module: Scheduled Jobs

**Path:** `apps/client-api/src/app/scheduled-jobs/`  
**Ops:** [`docs/scheduled-jobs-ops.md`](../../scheduled-jobs-ops.md)

---

## Purpose

Persist and sync per-entity schedules (SLA, RFP open/close/reminder, contract expire/activate) that EventBridge/cron later fire into `/api/cron/...`.

Primary: `ScheduledJobsService`  
Helpers: `scheduled-jobs.helpers.ts` (`shouldScheduleSlaAutoApprove`, `shouldScheduleSlaEscalate`, RFP schedule helpers)

---

## Typical call sites

- After workflow start / form action
- `RfpScheduleSync.afterPublished` / after open/extend
- After contract promote / repository status change

Changing eligibility helpers → update e2e 02 + 08 and ops doc.
