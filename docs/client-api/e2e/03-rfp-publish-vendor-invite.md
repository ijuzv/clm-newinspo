# E2E: RFP Publish → Vendor Invite

**Goal:** After an RFP is `published`, move it to `open`, send vendor invitations, and seed proposal stubs.

**Depends on:** [01-rfp-submission.md](./01-rfp-submission.md)  
**Next:** [05-proposal-submission.md](./05-proposal-submission.md), [04-manual-invite-extend-deadline.md](./04-manual-invite-extend-deadline.md)

---

## How an RFP becomes `published`

| Path | Mechanism |
|------|-----------|
| Workflow | `POST /api/rfp/actions` approve through final level → `completeApprovedRfpLevel` sets `published` |
| Bypass | Submit with `skipWorkflowApprovals` → immediate `published` |
| SLA | `POST /api/cron/rfp/sla-auto-approve` may complete levels until publish |

On publish (or bypass publish):

1. `RfpScheduleSync.afterPublished` → sync EventBridge/schedules + maybe `openIfDue`
2. `notifyRfpPublished`

Reject path: `POST /api/rfp/actions` reject → RFP `rejected` (never opens).  
Refer-back: → `refer_back` (requestor edits via `PUT /api/rfp/:id`).

---

## Open invitations

### Automatic (start date)

1. Schedules / inline catch-up when `published` and `submissionStartDate` is due.
2. Cron: `POST /api/cron/rfp/open-invitations` → `OpenRfpInvitationsJob`

### `OpenRfpInvitationsJob.processOne`

1. Load RFP with `rfpStatus = published` (optional start-date filter; manual invite uses `ignoreStartDate: true`).
2. RFP → **`open`**.
3. For each invite still `open`: send invite mail; invite → **`invited`**; `ensureOpenProposalSubmission` (proposal stub `status=open`).
4. Set-once `vendorInvitationSent` = `system` (cron) or `manual` (API).
5. Cancel open schedule; sync close/reminder; maybe vendor reminder if due.

---

## Invitation status

```
open → invited → viewed → responded
                 └──────► declined
                 └──────► expired  (cancel / etc.)
```

Constants: `RFP_VENDOR_INVITATION_STATUS` in `libs/workflow/.../rfp-status.ts`

---

## Close / start evaluation (preview)

After `open`:

- Cron `POST /api/cron/rfp/close-submissions` or early `POST /api/rfp/:id/start-evaluation`
- → `closed` → `under_evaluation` (or `no_proposals_received` if no submitted proposals)

Full detail: [06-proposal-evaluation.md](./06-proposal-evaluation.md)

---

## Source index

- `rfp/actions/segments/rfp-advance.level.ts` — publish on final approve
- `rfp/rfp-schedule-sync.ts`
- `cron/jobs/open-rfp-invitations.job.ts`
- `proposals/ensure-open-proposal.ts`
- `cron/jobs/vendor-reminder.job.ts` (invoked from schedule sync / after open; no dedicated cron route)
