# Module: Proposals

**Path:** `apps/client-api/src/app/proposals/`  
**Base:** `/api/proposals`  
**E2E:** [05-proposal-submission.md](../e2e/05-proposal-submission.md)

---

## Purpose

Vendor-facing proposal submission lifecycle against invited RFPs.

---

## Routes → service

| Method | Route | Method on `ProposalsService` |
|--------|-------|------------------------------|
| GET | `/` | `list` |
| GET | `/rfp/:rfpSubmissionId/open` | `openVendorRfp` |
| POST | `/rfp/:rfpSubmissionId/decline` | `declineInvitation` |
| POST | `/:id/withdraw` | `withdraw` |
| GET | `/:id` | `getById` |
| GET | `/:id/attachments.zip` | `createAttachmentsZip` |
| POST | `/` | `create` |
| PUT | `/:id` | `save` / `updateProposal` |
| PUT | `/:id/resubmit` | `resubmit` |
| POST | `/:id/mark-viewed` | `markProposalAsViewed` |
| GET | `/:id/history` | `getHistory` |

`GET /` takes optional `rfpSubmissionId`, `page`, `pageSize`, `status` and `search`. With `page`, the response is `{ isVendor, proposals, total, page, pageSize }` — status filter values live on the client (`open`, `draft` vendor-only, `submitted`, `under_review`, `need_clarification`, `cancelled`) and are passed as `?status=`. Draft is vendor-only (list + filter); internal lists hide `open` and `draft` by default. Cancelling an RFP sets live proposals to `cancelled`. Internal lists also include `rfps` for the RFP filter dropdown. Internal lists page in SQL; vendor rows (invitation merged with proposal) page in memory. Without `page`, the full proposal list is returned (dashboard / unpaged callers). `insights` and `statuses` are not returned; use `GET /rfp/:id/open` for invitation flags.

---

## Key helpers

- `proposal-list-page.ts` — list paging, search filter, vendor row merge
- `vendor-invitation.helpers.ts` — decline/edit/withdraw/view gates
- `ensure-open-proposal.ts` — stub `open` on invite
- `proposal-workflow-steps.ts` — UI steps
- Status: `PROPOSAL_STATUS` from `@clm/workflow`

---

## Dependencies

- RFP invitations and statuses
- `proposal-evaluation` PEA withdraw helper on withdraw
- Open invitations job calls `ensureOpenProposalSubmission`

---

## Change rules

Any gate change must stay aligned with evaluation clarifications (resubmit) and RFP `open`/`under_evaluation` windows — update e2e 05 + 07.
