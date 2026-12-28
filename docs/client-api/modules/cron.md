# Module: Cron

**Path:** `apps/client-api/src/app/cron/`  
**Base:** `/api/cron`  
**E2E:** [08-cron-jobs.md](../e2e/08-cron-jobs.md)

---

## Purpose

HTTP entrypoints for scheduled/batch jobs (EventBridge or ops). Protected by `CronSecretGuard`.

---

## Routes → jobs

| POST route | Job class |
|------------|-----------|
| `sla-auto-approve` | `SlaAutoApproveJob` |
| `sla-escalate` | `SlaEscalateJob` |
| `rfp/sla-auto-approve` | `RfpSlaAutoApproveJob` |
| `rfp/sla-escalate` | `RfpSlaEscalateJob` |
| `delegate-mappings/expire` | `ExpireDelegateMappingsJob` |
| `contract-repository/expire` | `ExpireContractRepositoryJob` |
| `contract-repository/activate-upcoming` | `ActivateUpcomingContractRepositoryJob` |
| `rfp/open-invitations` | `OpenRfpInvitationsJob` |
| `rfp/close-submissions` | `CloseRfpSubmissionsJob` |
| `rfp/manual-invite-reminder` | `ManualInviteReminderJob` |
| `tenant-capacity/reconcile` | `ReconcileTenantCapacityJob` |

Jobs live under `cron/jobs/`.  
`SlaAutoApproveJob`: when auto-approving the last level makes the form `completed`, it starts the Online final countersignature. On the scheduled-jobs worker that is an API Lambda invoke (`initiate-online-final`); on the API (HTTP cron / local) it stays in-process.  
Open/close RFP jobs are also invoked from API/schedule sync paths.

Adding a job: new file under `jobs/`, wire in `cron.module.ts` + `cron.controller.ts`, update e2e 08 + `docs/scheduled-jobs-ops.md`.
