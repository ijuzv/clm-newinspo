# Module: Vendors

**Path:** `apps/client-api/src/app/vendors/`  
**Base:** `/api/vendors`  
**E2E:** [11-vendor-management.md](../e2e/11-vendor-management.md)

---

## Purpose

CRUD for organisations used as vendors (create, update, soft deactivate/reactivate, statistics, completeness).

---

## Routes

| Method | Route |
|--------|-------|
| GET | `/`, `/statistics`, `/completeness`, `/organisation-nda`, `/:id` |
| POST | `/`, `/organisation-nda`, `/vendor-nda`, `/:id/verify-nda`, `/:id/reject-nda`, `/:id/reactivate` |
| PATCH | `/:id` |
| DELETE | `/:id` |

`GET/POST /organisation-nda` — tenant NDA file. POST appends `fileAttachments` (`sourceType=organisation_nda`) + `master.organisationNda` (history kept). GET returns `{ nda: active | null }`.

`POST /vendor-nda` — linked vendor uploads signed NDA → `fileAttachments` (`sourceType=vendor_nda`) + sets `organisations.fileAttachmentId`. `verified` and `rejectComments` are cleared.

`GET /:id` — full vendor. Allowed with `view_vendor_page` or `add_contract_page`, so a contract form can load primary name and email without the vendor page permission.

`GET /:id/vendor-nda` — `{ nda }` signed NDA for that org (via `fileAttachmentId`), or null.

`POST /:id/verify-nda` — admin sets `organisations.verified = 'Approved'` (requires `fileAttachmentId`).

`POST /:id/reject-nda` — admin sets `verified = 'Rejected'`, stores `rejectComments`, and sets `fileAttachmentId` to null. Body: `{ rejectComments }`.

Helpers: `organisation-code.ts`, `vendor-search.ts`.  
Related read API: `drop-down` vendors list.

Do not confuse with `vendor-sentiment/` (analytics).
