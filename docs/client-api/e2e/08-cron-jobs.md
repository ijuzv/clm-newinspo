# E2E: Cron Jobs

**Controller:** `apps/client-api/src/app/cron/cron.controller.ts`  
**Guard:** `CronSecretGuard` (`x-cron-secret` when `CRON_SECRET` set)  
**Ops companion:** [`docs/scheduled-jobs-ops.md`](../../scheduled-jobs-ops.md)

All routes under `/api/cron/...`, anonymous + secret.

---

## Job catalog

| Route | Job | Purpose |
|-------|-----|---------|
| `POST /sla-auto-approve` | `SlaAutoApproveJob` | Form approval SLA auto-approve |
| `POST /sla-escalate` | `SlaEscalateJob` | Form approval SLA escalate notify |
| `POST /rfp/sla-auto-approve` | `RfpSlaAutoApproveJob` | RFP **publish** SLA auto-approve (`isProposalEvaluation: false`, RFP `pending_approval`) |
| `POST /rfp/sla-escalate` | `RfpSlaEscalateJob` | RFP publish SLA escalate notify |
| `POST /delegate-mappings/expire` | `ExpireDelegateMappingsJob` | Expire stale delegations |
| `POST /contract-repository/expire` | `ExpireContractRepositoryJob` | Active contracts past end → `expired` |
| `POST /contract-repository/activate-upcoming` | `ActivateUpcomingContractRepositoryJob` | Upcoming linked → active + copy to parent |
| `POST /rfp/open-invitations` | `OpenRfpInvitationsJob` | `published` → `open` + invite vendors |
| `POST /rfp/close-submissions` | `CloseRfpSubmissionsJob` | Deadline close → evaluation / no_proposals |
| `POST /rfp/manual-invite-reminder` | `ManualInviteReminderJob` | Remind when still `published` with open invites past start |
| `POST /tenant-capacity/reconcile` | `ReconcileTenantCapacityJob` | Capacity reconcile |

**No dedicated route:** `VendorReminderJob` — invoked from `RfpScheduleSync` / after open when reminder date ≤ today.

---

## RFP schedule sync (inline catch-up)

`rfp/rfp-schedule-sync.ts` + `scheduled-jobs/`:

- On publish / extend / open: sync open, close, reminder schedules
- May run open/reminder/close **inline** when already due (so cron is not the only trigger)

---

## SLA scope reminder

| Job family | Targets |
|------------|---------|
| `/sla-*` | `submissionApprovals` with `submissionId` (contracts) |
| `/rfp/sla-*` | `rfpSubmissionId` + `isProposalEvaluation: false` |
| Evaluation | SLA clock may be set on levels; **no** auto-approve cron |

Contract auto-approve of the last level (form → `completed`) also starts the Online final countersignature (API in-process; worker → API Lambda invoke).

RFP auto-approve uses `completeApprovedRfpLevel` (can flip RFP to `published` + schedule sync + mails).

---

## Contract repository cron

See [10-contract-repository.md](./10-contract-repository.md).

- Expire: active roots with end date &lt; today and no pending upcoming linked
- Activate: upcoming linked with start ≤ today → activate + `buildParentCopyFromLinked`

---

## Source index

- `cron/cron.controller.ts`, `cron/cron.module.ts`, `cron/jobs/*`
- `scheduled-jobs/scheduled-jobs.service.ts`, `scheduled-jobs.helpers.ts`
- `rfp/rfp-schedule-sync.ts`
