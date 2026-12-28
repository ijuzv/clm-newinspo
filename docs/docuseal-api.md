# DocuSeal API reference (template MVP)

Library: `@clm/docuseal` (`libs/docuseal`). HTTP surface is split between **lib routes** (webhooks, signing session, ops) and **app routes** (session-gated triggers + workflow callback receiver).

Base URL (local): `http://localhost:3000/api`

**Related workflow specs:** [Workflow engine index](./workflow-engine/README.md) · [08 E-sign](./workflow-engine/08-esign.md) · [10 E-sign recovery](./workflow-engine/10-esign-recovery.md) · [06 Group decision](./workflow-engine/06-group-decision.md)

---

## Quick start (local + DocuSeal Cloud)

```powershell
# Terminal 1 — API (from repo root)
cd docuseal-implementation
pnpm run dev:client-api

# Terminal 2 — SPA
pnpm run dev:client-web

# Terminal 3 — public webhook URL (optional; subdomain changes each run)
npx localtunnel --port 3000
# Or: cloudflared tunnel --url http://localhost:3000
```

1. Set cloud vars in root `.env` (`DOCUSEAL_BASE_URL`, `DOCUSEAL_API_KEY`, `DOCUSEAL_WEBHOOK_SECRET`, `DOCUSEAL_TEMPLATE_ID`, `CLM_APP_BASE_URL`, `CLM_API_PUBLIC_URL` for email signing links).
2. DocuSeal console webhook: `https://<public-host>/api/docuseal/webhooks` (secret = `DOCUSEAL_WEBHOOK_SECRET`).
3. Sign in to client-web, then call **initiate-level** (session cookie). Open `{CLM_API_PUBLIC_URL}/api/esign/{approverToken}/open` (redirects to DocuSeal).
4. After approver completes in DocuSeal, cloud webhooks hit client-api → witness gets `esign.invite` and a CLM token.

Verify cloud API key:

```powershell
Invoke-RestMethod -Uri "https://api.docuseal.com/templates?limit=5" `
  -Headers @{ "X-Auth-Token" = "YOUR_DOCUSEAL_API_KEY" }
```

Verify webhook auth locally (use real `whsec_...` from `.env`):

```powershell
$secret = 'whsec_...'
$body = '{"event_type":"form.viewed","data":{"submission_id":"1","external_id":"approver"}}'
curl.exe -s -X POST "http://localhost:3000/api/docuseal/webhooks" `
  -H "Content-Type: application/json" `
  -H "x-docuseal-webhook-secret: $secret" `
  --data-raw $body
# Expected: {"ok":true}
```

---

## App routes (`DocusealTriggerController`)

Session required (Better Auth) except **callback**.

| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/docuseal/initiate-level` | Create template submission for one approval level (approver + optional witness). |
| `POST` | `/docuseal/initiate-final` | Final countersignature block (primary + secondary). |
| `POST` | `/docuseal/restart` | New attempt for `workflowRunId` (`isCurrent` flip). |
| `POST` | `/docuseal/callback` | **Anonymous.** Receives HMAC callbacks from `@clm/docuseal` after webhook processing (`level_completed`, `run_completed`, etc.). |

### `POST /docuseal/initiate-level`

Body (JSON):

| Field | Required | Notes |
|-------|----------|--------|
| `contractSubmissionId` | yes | `forms.formSubmissions.id`; **`workflowRunId` defaults to this value** (one active e-sign run per contract) |
| `workflowRunId` | no | If sent, must equal `contractSubmissionId` |
| `workflowApprovalLevelId` | recommended | `workflow.submissionApprovals.id` for the level being signed (sync target for `envelopeId` / `esignDocumentUrl`) |
| `levelKey` | yes | `workflowLevels.id` for this approval step |
| `stepName`, `stepOrder` | yes | Display / ordering |
| `requiresWitness` | yes | If true, witness token is issued after approver `form.completed` webhook |
| `approver`, `witness` | approver yes | `{ name, email }` |
| `callbackUrl` | no | Where lib POSTs workflow callbacks; defaults to `DOCUSEAL_CALLBACK_URL` or `{CLM_API_BASE_URL}/api/docuseal/callback` |
| `callbackSecret` | no | HMAC secret for outbound callbacks; defaults to `DOCUSEAL_CALLBACK_SECRET` (required on server for SPA clients) |

Example (replace UUID and emails; send session cookie):

```powershell
$body = @{
  contractSubmissionId = "00000000-0000-4000-8000-000000000001"
  workflowApprovalLevelId = "00000000-0000-4000-8000-000000000002"
  levelKey = "00000000-0000-4000-8000-000000000003"
  stepName = "Manager approval"
  stepOrder = 1
  requiresWitness = $true
  approver = @{ name = "Alex Approver"; email = "approver@example.com" }
  witness = @{ name = "Wendy Witness"; email = "witness@example.com" }
  callbackUrl = "http://localhost:3000/api/docuseal/callback"
  callbackSecret = "your-callback-hmac-secret"
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Method Post -Uri "http://localhost:3000/api/docuseal/initiate-level" `
  -ContentType "application/json" -Body $body -WebSession $session
```

Response includes approver `token`, row `docusealSubmissionId`, and `approvalLevels[levelKey].external.submissionId` for debugging webhooks.

### `POST /docuseal/initiate-final`

Requires `contractSubmissionId` (same run id convention as level). Body includes `primary` / `secondary` counterparty signers, `callbackUrl`, `callbackSecret`, optional `mode` (`automatic` | `manual`).

---

## Contract linkage (Phase 1)

DocuSeal runs anchor on **`forms.formSubmissions`** via `docuseal.contractSignatures.contractSubmissionId` (FK). **`workflowRunId` = `contractSubmissionId`** for the current attempt so list/history APIs keyed by contract id match workflow.

| Store | Column | Source |
|-------|--------|--------|
| `docuseal.contractSignatures` | `docusealSubmissionId` | Latest DocuSeal `submission_id` for the active block (also in JSON `external.submissionId` per level/final) |
| `docuseal.contractSignatures` | `workflowApprovalLevelId` | Set on **initiate-level** → `workflow.submissionApprovals.id` |
| `forms.formSubmissions` | `envelopeId`, `signedDocumentUrl` | Sync after initiate + after each block **Completed** (TX2); URL is DocuSeal download URL when available |
| `forms.formSubmissions` | `counterpartySign*` | Updated when **final** block completes |
| `workflow.submissionApprovals` | `envelopeId`, `esignDocumentUrl`, `esignInitiatedAt`, `esignCompletedAt`, `witnessSignCompletedAt` | Level initiate + level block complete (anyone) |
| `workflow.submissionApprovalsSubset` | same esign fields + `approvalStatus` | Per-voter group e-sign (`levelKey` = subset id) |

Sync runs in `contract-signature.sync.ts` from `DocusealService` after initiate and post-TX2 webhook processing. On **decline**, form status → `rejected` and matching approval → `reject` when level-linked.

### Initiate preconditions (manual / future engine)

**`POST /docuseal/initiate-level`**

| Check | Rule |
|-------|------|
| Contract exists | `forms.formSubmissions.id = contractSubmissionId` |
| Level e-sign enabled | `submissionApprovals.esignEnabled = true` for pending row |
| Approval state | `approvalStatus = pending`; retry policy for re-initiate |
| Witness | If `witnessEsignEnabled`, witness name/email required |
| Idempotency | No current run with same level **Sent/Completed** unless restart |
| Correlation | `workflowRunId = contractSubmissionId`, `levelKey = workflowLevels.id` (anyone), optional `workflowApprovalLevelId = submissionApprovals.id` |
| Group e-sign | Everyone/majority + e-sign: `levelKey = submissionApprovalsSubset.id` (one envelope per voter). Form + parent `submissionApprovals` stay **pending** until signed quorum; then parent → `approved` and next level opens. Sync stamps the subset row only on initiate/complete. |

**`POST /docuseal/initiate-final`**

| Check | Rule |
|-------|------|
| Approval levels done | No pending/upcoming approvals with incomplete e-sign |
| Counterparty sign | `counterPartySignRequired = true`, primary/secondary emails set |
| Prior e-sign | All `esignEnabled` levels have `esignCompletedAt` |

### `POST /docuseal/callback`

Receives HMAC-signed events from `@clm/docuseal` after webhook processing. **`DocusealCallbackWorkflowService`** updates `forms.formSubmissions.status` when the **final approver level** completes e-sign:

| `counterPartySignRequired` | `counterpartySignType` | Form `status` |
|----------------------------|------------------------|---------------|
| `false` | — | `executed` |
| `true` | `Offline` | `completed` (no `initiate-final`) |
| `true` | `Online` | Auto `initiate-final` (primary email via CLM), then `completed`; after primary + secondary sign → `executed` (via `contract-signature.sync`) |

For **everyone/majority** per-voter e-sign, `level.completed` first marks that subset row `approved`; the parent level closes only when approved subset count ≥ everyone/majority threshold.

Requires all approval levels on the run to be **Completed** before counterparty logic runs. Idempotent on duplicate callbacks.

- Header: `X-Docuseal-Signature` = `{unixSeconds}.{hex}` HMAC-SHA256 of `{unixSeconds}.{rawBody}` with `callbackSecret` used at initiate (receiver env: `DOCUSEAL_CALLBACK_SECRET` must match).
- Raw body required (configured in `attach-raw-body-routes.ts`).

`startEsignFlowStub` in form-actions remains a stub; level initiate is driven from client-web approve flow.

### Signing links (email and browser)

| Route | Purpose |
|-------|---------|
| `GET /api/esign/:token` | JSON session (`embedSrc`, `docusealHost`) for SPA embed |
| `GET /api/esign/:token/open` | Validate token → **302** to DocuSeal `embedSrc` (email `magicLink`) |

Invite emails use `{{magicLink}}` = `{CLM_API_PUBLIC_URL}/api/esign/{token}/open` (falls back to `CLM_API_BASE_URL` / `http://localhost:3000`). Use a **tunnel to port 3000** so signers off localhost can open links. `CLM_APP_BASE_URL` remains the SPA origin only.

---

## Lib routes (`DocusealController` in `@clm/docuseal`)

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| `POST` | `/docuseal/webhooks` | DocuSeal HMAC or `x-docuseal-webhook-secret` | **Only writer** of signer/block status from DocuSeal events |
| `GET` | `/esign/:token` | Anonymous | Resolve magic link → embed signing session (JSON) |
| `GET` | `/esign/:token/open` | Anonymous | Validate token → redirect to DocuSeal signing URL |
| `GET` | `/docuseal/by-run/:workflowRunId` | Session | Current attempt state |
| `GET` | `/docuseal/by-run/:workflowRunId/history` | Session | All attempts |
| `POST` | `/docuseal/by-run/:workflowRunId/resend` | Session | Resend outstanding invites (CLM tokens only) |
| `POST` | `/docuseal/by-run/:workflowRunId/level/:levelKey/resend/:role` | Session | Resend one signer |
| `POST` | `/docuseal/by-run/:workflowRunId/final/resend/:role` | Session | Resend final signer |
| `GET` | `/docuseal/by-run/:workflowRunId/document/...` | Session | Download signed PDF / audit log |

---

## Core library types / functions

| Symbol | Location | Role |
|--------|----------|------|
| `DocusealService` | `docuseal.service.ts` | Initiate, webhook TX1/TX2, tokens, resend, documents |
| `DocusealClient` | `docuseal.client.ts` | DocuSeal REST (`POST /submissions`, get submission, documents) |
| `verifyDocusealHmacSignature` | `docuseal.callback.ts` | Webhook + callback HMAC |
| `postDocusealCallback` | `docuseal.callback.ts` | Outbound POST to workflow `callbackUrl` |
| `deriveOverallStatus` | `docuseal.status.ts` | Aggregate block statuses |
| `generateSigningToken` / `verifySigningToken` | `docuseal.tokens.ts` | CLM magic-link JWTs |
| `PostgresDocumentStore` | `document-store.postgres.ts` | Persist signed PDF / audit in JSON state |
| `DocusealNestService` | `docuseal.nest.service.ts` | Nest adapter + env config |
| `readRequestRawBody` | `docuseal.raw-body.ts` | Raw body for HMAC routes |

---

## HTTP stack note (Express)

`client-api` runs on **NestJS with the default Express adapter**. Express is not a second server: it is the underlying HTTP engine Nest already uses. DocuSeal webhooks require the **exact raw request body** for HMAC; Nest’s default JSON parser runs too early, so `attach-raw-body-routes.ts` registers `express.raw()` on webhook/callback paths before `express.json()`. You could switch to Fastify with an equivalent raw-body plugin, but you would still need *some* HTTP adapter — the signing logic does not depend on Express specifically.

---

## Related docs

- [docuseal-cloud-webhook.md](./docuseal-cloud-webhook.md) — console webhook checklist
- [README DocuSeal Cloud setup](../README.md#docuseal-cloud-setup)
- `.cursor/rules/docuseal.mdc` — invariants for agents

---

## FAQ

### Submission id

Yes. On `POST /submissions`, DocuSeal returns submitters with `submission_id`. CLM stores it on the block as `approvalLevels[levelKey].external.submissionId` (level) or `finalCountersignature.external.submissionId` (final). Webhooks include `submission_id` in the payload; the handler uses it to find the correct row. If webhooks never arrive, `submissionId` is still set at initiate time from the create response.

### Documents (signed vs original)

This MVP is **template-based**: the PDF comes from the DocuSeal template, not an upload from CLM at initiate. After a block reaches **Completed**, TX2 downloads from DocuSeal:

- **Signed PDF** → `documents.signed` on the block/signer (base64 in Postgres JSON)
- **Audit log** → `documents.auditLog`

There is **no separate “original contract” blob** in CLM for this path; the pre-sign document is whatever is configured on the template in DocuSeal. A future “upload PDF then sign” flow would add original storage (e.g. S3 + reference on the row).

### Notifications and email

| When | Event | Recipient |
|------|--------|-----------|
| After `initiate-level` | `esign.invite` | Approver email only |
| After approver `form.completed` webhook | `esign.invite` | Witness email (if required) |
| Level / run milestones | `esign.level_completed`, `esign.run_completed` | **No email** in current code (empty recipient list; for in-app/workflow use later) |
| Declined / expired | `esign.declined`, `esign.expired` | **Requestor** (`requestorEmail` on the run, set from session on initiate) for declines; declining signer is not emailed by CLM for decline |

DocuSeal Cloud may still email account holders when **Send email** is enabled on the template or in workspace notification settings. CLM sets `send_email: false` on every submission submitter; turn off vendor decline/copy notifications in the DocuSeal console if you still receive them.

On **`form.declined`**, CLM cancels all remaining signers (future levels, witness, primary/secondary), clears tokens, archives DocuSeal submissions via API, and sets `overallStatus` to **Declined**.

DocuSeal’s own signer emails are off (`send_email: false`); CLM sends via the **notification outbox**. Seeing `"Tenant notification emitted"` in client-api logs only **writes the outbox**. Actual email requires **`pnpm nx run notification-worker:serve`** (tenant plane), configured SMTP/provider, and seeded templates (`tenant.esign.invite`, etc.). The **contract requestor** is not emailed on completion in this MVP unless you extend `emitEsignEvent` with their address.
