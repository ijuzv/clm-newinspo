# E2E: Proposal Submission (Vendor)

**Goal:** Vendor lifecycle against an invited RFP — open stub, draft/submit, decline, withdraw, clarification resubmit, mark viewed.

**Module:** [../modules/proposals.md](../modules/proposals.md)  
**Base path:** `/api/proposals`

---

## Seed

When invites open (`OpenRfpInvitationsJob` or manual invite):

- `ensureOpenProposalSubmission` → `proposalSubmissions.status = open`
- Invitation → `invited`

---

## APIs (summary)

| Method | Route | Purpose |
|--------|-------|---------|
| `GET` | `/proposals` | List (vendor / internal) |
| `GET` | `/proposals/rfp/:rfpSubmissionId/open` | Open vendor RFP context |
| `POST` | `/proposals/rfp/:rfpSubmissionId/decline` | Decline invitation |
| `POST` | `/proposals` | Create |
| `PUT` | `/proposals/:id` | Save draft / submit |
| `PUT` | `/proposals/:id/resubmit` | After clarification |
| `POST` | `/proposals/:id/withdraw` | Withdraw |
| `POST` | `/proposals/:id/mark-viewed` | Invitation viewed |
| `GET` | `/proposals/:id` | Detail |
| `GET` | `/proposals/:id/history` | Invitation audit history |
| `GET` | `/proposals/:id/attachments.zip` | Zip |

Gates: `proposals/vendor-invitation.helpers.ts`

---

## Status transitions

```
open → draft → submitted → under_review ⇄ need_clarification
              ↓                 ↓
          withdrawn         withdrawn
open → declined
under_review → selected | rejected   (on award — evaluation module)
```

Canonical: `PROPOSAL_STATUS` in `libs/workflow/.../proposal-status.ts`

### Key gates

| Helper | Rule |
|--------|------|
| `canDeclineInvitation` | RFP `open` + proposal `open` |
| `canEditProposal` | RFP `open` + (`open`\|`draft`\|`submitted`) **or** RFP `under_evaluation` + `need_clarification` |
| `canWithdrawProposal` | RFP `open` + `submitted` **or** under_evaluation + (`under_review`\|`need_clarification`) |
| `canMarkInvitationViewed` | invitation `invited` |
| `canVendorResubmitAfterClarification` | `need_clarification` (or under_review + eval + clarification rows) |

---

## Submit behavior

1. Resolve vendor org from actor; require invitation not declined/expired.
2. RFP must be `open` for create/save (except clarification resubmit path).
3. Persist columns + responses; on submit allocate `proposalCode`, set `submittedDate`, invitation → `responded`.

Withdraw also marks PEA rows withdrawn via `markProposalEvaluationWithdrawn` when evaluation rows exist.

---

## Source index

- `proposals/proposals.service.ts`
- `proposals/vendor-invitation.helpers.ts`
- `proposals/ensure-open-proposal.ts`
- `proposal-evaluation/proposal-status.helpers.ts` (resubmit / evaluable helpers)
