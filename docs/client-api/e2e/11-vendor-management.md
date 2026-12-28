# E2E: Vendor Management

**Goal:** Organisation-as-vendor CRUD used by RFP invites, proposals, and contracts.

**Module:** [../modules/vendors.md](../modules/vendors.md)  
**Base path:** `/api/vendors`

---

## APIs

| Method | Route | Notes |
|--------|-------|-------|
| `GET` | `/` | Paginated list + search |
| `GET` | `/statistics` | Aggregations |
| `GET` | `/completeness` | Profile completeness |
| `GET` | `/organisation-nda` | `{ nda }` active tenant NDA or null (history kept) |
| `POST` | `/organisation-nda` | Append NDA (`fileAttachments` + `organisationNda`) |
| `POST` | `/vendor-nda` | Vendor signed NDA → `organisations.fileAttachmentId` |
| `GET` | `/:id/vendor-nda` | `{ nda }` vendor signed NDA or null |
| `POST` | `/:id/verify-nda` | Admin sets `verified = Approved` |
| `POST` | `/:id/reject-nda` | Admin sets `verified = Rejected`, stores `rejectComments`, clears `fileAttachmentId` |
| `GET` | `/:id` | Detail (+ logo presign) |
| `POST` | `/` | Create organisation |
| `PATCH` | `/:id` | Update |
| `DELETE` | `/:id` | Soft deactivate (`isActive: false`) |
| `POST` | `/:id/reactivate` | Soft reactivate |

Linked-vendor actors blocked from deactivate/reactivate of others (`assertNotLinkedVendor`).

---

## How vendors connect to other flows

| Flow | Link |
|------|------|
| RFP | Vendor invitation rows on RFP children; open invite seeds proposals |
| Proposals | Actor’s organisation must match invitation |
| Contracts | Vendor org on form submission / repository; RFP award prefill forces vendor |
| Drop-downs | `GET /api/drop-down/vendors` |

Sentiment analytics (separate): `vendor-sentiment/` — not core CRUD.

---

## Source index

- `vendors/vendors.service.ts`, `vendors.controller.ts`
- `vendors/organisation-code.ts`, `vendor-search.ts`
- `drop-down/drop-down.controller.ts`
