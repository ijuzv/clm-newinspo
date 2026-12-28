# E2E: Manual Invite + Extend Deadline

**Goal:** When an RFP is still `published` (start date passed or operators choose not to wait), open invites manually — optionally extending the submission deadline first. Also cover post-open deadline extension and reminder cron.

---

## Manual invite vendors

**API:** `POST /api/rfp/:id/invite-vendors` → `RfpService.inviteVendors`  
**DTO types:** `CONTINUE` | `EXTEND_AND_INVITE` (`dto/invite-vendors.dto.ts`)

### Guards

- Requestor only
- RFP status must be **`published`**
- At least one vendor invitation with status **`open`**

### Flow

1. If `extend_and_invite`: validate new deadline (`isValidExtensionDate`, after start date); update `submissionDeadline` (+ response field).
2. `openRfpInvitationsJob.processOne(id, { ignoreStartDate: true, vendorInvitationSent: MANUAL })`.
3. Require opened + invitations moved to `invited`.
4. `rfpScheduleSync.afterPublished(id)`.
5. Response reflects status `open`.

**UI warning helper:** `rfp/detail/invite-vendor-access.ts` → `resolveInviteVendorWarning` when published after start date still has open invites.

---

## Manual invite reminder cron

**Route:** `POST /api/cron/rfp/manual-invite-reminder` → `ManualInviteReminderJob`

Candidates: `published`, `submissionStartDate < today`, still have `open` invites.  
Kinds: `reminder` | `deadline_passed` (`manual-invite-reminder.ts` / `manual-invite-reminder-mail.ts`).

---

## Extend deadline (after open)

**API:** `POST /api/rfp/:id/extend-deadline` → `RfpService.extendDeadline`

| Rule | Detail |
|------|--------|
| Who | Requestor |
| Allowed statuses | `open` \| `no_proposals_received` (`isExtendableRfpStatus`) |
| Date | After today and after current deadline |
| Status after | If `no_proposals_received` → back to **`published`** (`nextStatusAfterDeadlineExtend`); else stays `open` |
| Side effects | Deadline-extended mails; `afterPublished` resync schedules |

Helpers: `rfp-deadline.ts`

---

## Do not break

- Manual open must set `vendorInvitationSent = manual` only if not already set (set-once semantics in open job).
- Extending from `no_proposals_received` returns to `published` so open-invite scheduling can run again.

---

## Source index

- `rfp/rfp.service.ts` — `inviteVendors`, `extendDeadline`
- `rfp/detail/invite-vendor-access.ts`
- `rfp/rfp-deadline.ts`
- `rfp/manual-invite-reminder.ts`
- `cron/jobs/manual-invite-reminder.job.ts`
- `cron/jobs/open-rfp-invitations.job.ts`
