# Module: E-sign

**Path:** `apps/client-api/src/app/esign/`  
**Deep specs:** [`docs/workflow-engine/08-esign.md`](../../workflow-engine/08-esign.md), [`docs/docuseal-api.md`](../../docuseal-api.md)

---

## Purpose

DocuSeal initiate/callback wiring for **contract** level and final countersignature. Advances approvals / form status; on executed, promotes to repository.

RFP publish and proposal evaluation paths generally do not use this module the same way (RFP may snapshot e-sign flags on publish levels — follow `rfp/actions` if e-sign enabled there).

---

## Key routes / pieces

| Piece | Role |
|-------|------|
| `esign.trigger.controller.ts` | `initiate-level`, `initiate-final`, restart, resend, callback |
| `esign-callback-workflow.service.ts` | LEVEL/RUN completed → advance + promote |
| `esign-workflow-callback.registrar.ts` | Raw-body webhook routes |
| `form-actions/initiate-esign-after-approve.ts` | Post-approve initiate |
| `form-actions/esign-recovery/*` | Resend / restart / invalidate |

Online final countersignature start (`tryInitiateOnlineFinalCountersignature`) callers: level/run callbacks, form-actions engine (last approve / complete step), `restart-workflow`, `SlaAutoApproveJob` (in-process on API; worker uses internal Lambda event `initiate-online-final`).

Offline counterparty: `POST /api/form-detail/:id/confirm-signed-document`.

Changing callback → executed → promote must stay aligned with e2e 09 + repository promote docs.

---

## Hosted credentials ("Use SST / organization credentials")

One shared DocuSign account and one shared DocuSeal account serve every client. Each client's DB holds the hosted keys in **seeded e-sign connector rows**, one per vendor:

| Column | Value |
|--------|-------|
| `category` | `esign` |
| `connectorType` | `docusign` or `docuseal` |
| `createdById` | `esign-hosted` (marker, `HOSTED_ESIGN_MARKER`; never changed by updates) |
| `useHostedCredentials` | `true` |
| `config` | Hosted keys as plain JSON |
| `isActive` | `false` when seeded |

- **Toggle on (create or edit):** `ConnectorsService.activateHosted` activates the seeded row for that vendor. No new row is created. The one-active rule deactivates the previous e-sign connector, and in-flight envelopes migrate as usual. An own-keys row whose toggle is turned on is only deactivated; its keys stay intact.
- **Toggle off on a seeded row:** a new own-keys connector is created, and the seeded row is deactivated. Hosted keys are never overwritten, and body `config` is ignored for seeded rows.
- **Runtime:** for any row with `useHostedCredentials = true`, `overlayHostedEsignConfig` (`libs/esign/src/lib/esign.hosted-config.ts`) reads the seeded row for that vendor on every resolution (no cache). The tenant's own URL/secret keys are stripped first. Older `{}` hosted rows keep working this way.
- **Masking:** API responses for hosted rows omit every key field (same as the former `{}` rows).
- **URL lock:** `baseUrl`, `signingHost`, `basePath` and `oauthBasePath` must be `https` on a host in `HOSTED_URL_HOSTS` (`api.docuseal.com|eu`, `docuseal.com|eu`, `*.docusign.net`, `account(-d).docusign.com`). Otherwise the backend fails with `Hosted e-sign credentials invalid: <field> host not allowed`, and the key is never sent. A new host needs a code change. The allowlist does not apply to a tenant's own keys.
- **No env fallback:** the `DOCUSEAL_*` / `DOCUSIGN_*` fallback is commented out. A missing seeded row fails with `Hosted e-sign credentials are not set up for this deployment`.
- **Access:** keys are plain text, so limit read/write access on each client DB's `Connector` table to a small group. The future admin portal will call a protected client-api endpoint that reuses `setHostedEsignCredentials`.

### DocuSign per-envelope callback

`createEnvelopeForBlock` passes this connector's webhook URL (`/api/esign/webhooks/{provider}/{connectorId}`). When `connectConfigurationId` is empty and the URL is `https`, `docusign.client.ts` adds an `eventNotification` (HMAC, restv2.1 JSON with recipients), so the shared account notifies only the creating backend. With an account-level Connect configuration, nothing changes.

DocuSeal webhooks are account-level. Each client's URL is registered in the shared account, and a client ignores envelopes it does not own (`noop`).

### Seed / edit (manual, once per client; nothing runs at deploy)

tsx needs decorator support for `apps/**` and `libs/**`, so keep a local, uncommitted `tsconfig.seed.json` in the repo root:

```json
{
  "extends": "./tsconfig.base.json",
  "compilerOptions": { "experimentalDecorators": true, "customConditions": ["@clm/source"] },
  "include": ["apps/**/*.ts", "libs/**/*.ts"]
}
```

```bash
DATABASE_URL=... npx tsx --tsconfig tsconfig.seed.json apps/client-api/src/scripts/set-hosted-esign.ts docusign ./sst-docusign.json
DATABASE_URL=... npx tsx --tsconfig tsconfig.seed.json apps/client-api/src/scripts/set-hosted-esign.ts docuseal ./sst-docuseal.json
```

The script creates the seeded row (inactive), or merges only the keys in the file, after the URL check and a live credential test. It prints the connector id and the webhook path `/api/esign/webhooks/<provider>/<id>`.

- `sst-docusign.json`: `basePath`, `oauthBasePath`, `integrationKey`, `userId`, `accountId`, `rsaPrivateKey`, `webhookHmacKey` (no `connectConfigurationId`).
- `sst-docuseal.json`: `baseUrl`, `apiKey`, `templateId`, `signingHost`, `webhookSecret`.

Direct SQL edits apply on the next request (untested, so prefer the script):

```sql
UPDATE public."Connector"
SET config = jsonb_set(config::jsonb, '{templateId}', '"12345"'), "updatedAt" = now()
WHERE "createdById" = 'esign-hosted' AND "connectorType" = 'docuseal';

UPDATE public."Connector"
SET config = config::jsonb || '{"accountId":"...","userId":"..."}'::jsonb, "updatedAt" = now()
WHERE "createdById" = 'esign-hosted' AND "connectorType" = 'docusign';
```

### Onboard another client

1. Run the seed script for both vendors against the client's DB. Note the printed DocuSeal connector id.
2. The tenant admin adds the e-sign connector with "Use SST credentials" on. The seeded row is activated (the save runs the credential test).
3. DocuSign: nothing to do in the console.
4. DocuSeal: in the shared account, open Settings → Webhooks and add `https://<client-api>/api/esign/webhooks/docuseal/<seeded DocuSeal id>` with the same secret. The number of webhook slots is limited; if they run out, a polling fallback is needed.
5. Smoke test: sign one level and confirm the other client logs a skipped DocuSeal event.
