# Tenant capacity (seats + blob storage)

Plan metering for multi-tenant CLM: **user seats** and **blob GB**.  
Enforcement is **on write** (on-demand). Profile exposes usage for dashboards/warnings. Cron only **reconciles** drift.

## Profile response shape

`GET /api/profile` → `capacity`:

```json
{
  "capacity": {
    "storage": {
      "total": 100,
      "used": 0.01,
      "available": 99.99,
      "documents": 1,
      "isStorageCapacityHave": true
    },
    "users": {
      "total": 100,
      "used": 50,
      "available": 50,
      "isUserCanAdd": true
    }
  }
}
```

| Block | `total` / `used` / `available` mean | Units |
|-------|--------------------------------------|--------|
| `storage` | Plan quota / consumed / remaining | **GB** (quota whole GB; used/available 3 decimals) |
| `users` | Seat quota / active internal seats / remaining | **counts** |

Example: plan **100 GB**, used **10 MB** → `storage.used` ≈ **0.01**, `available` ≈ **99.99**.  
UI should label storage as GB (e.g. `0.01 GB` or format as MB when small).

`quota === 0` for seats or storage = **unlimited** (no hard block; flags stay open).

---

## Data model (client DB)

`master.tenants`:

| Column | Role |
|--------|------|
| `userSeats` | Plan seat quota (from admin sync) |
| `blobStorageGb` | Plan storage quota in GB |
| `usedUserSeats` | Cached active internal user count |
| `usedBlobStorageBytes` | Cached sum of active `fileAttachments.sizeInBytes` |

Source of truth for reconcile:

- Seats → `userAccess.userProfiles` where `isActive` and `userAccountType = 'internal'`
- Storage → `forms.fileAttachments` where `isActive` (bytes only; not live S3 inventory)

---

## High-level flow

```mermaid
flowchart TD
  Admin[Admin CLM sets userSeats and blobStorageGb] --> Sync[Entitlement sync to client Tenant]
  Sync --> Quotas[Tenant quotas on master.tenants]

  subgraph writePaths [On-demand enforcement]
    UserCreate[Create / import / reactivate user] --> SeatGate[assertAndReserveSeat]
    UserOff[Deactivate user] --> SeatRelease[releaseSeat]
    Upload[Attachment create contract RFP proposal etc] --> StorageGate[assertAndReserveStorage]
    Replace[Soft-deactivate old files] --> StorageRelease[releaseStorage]
  end

  SeatGate --> UsedSeats[usedUserSeats++]
  SeatRelease --> UsedSeatsDec[usedUserSeats--]
  StorageGate --> UsedBytes[usedBlobStorageBytes += size]
  StorageRelease --> UsedBytesDec[usedBlobStorageBytes -= size]

  Quotas --> SeatGate
  Quotas --> StorageGate

  Profile[GET /api/profile] --> Read[loadCapacityForProfile]
  Read --> DTO[capacity total used available flags]

  Cron[POST /api/cron/tenant-capacity/reconcile] --> Recompute[COUNT seats + SUM sizeInBytes]
  Recompute --> Overwrite[Overwrite used columns]
```

---

## Seat validation (add user)

```mermaid
sequenceDiagram
  participant API as users.service / import
  participant Cap as tenant-capacity
  participant DB as master.tenants

  API->>API: begin transaction
  API->>Cap: assertAndReserveSeat(tx)
  Cap->>DB: SELECT tenant FOR UPDATE
  alt userSeats greater than 0 and used greater or equal quota
    Cap-->>API: VALIDATION_ERROR seat limit
  else ok or unlimited
    Cap->>DB: usedUserSeats += 1
    API->>DB: create userProfile
    API->>API: commit
  end
```

Wired in:

- [`users.service.ts`](../user-management/users/users.service.ts) create + reactivate / deactivate
- [`users-import.service.ts`](../user-management/users/users-import.service.ts)

External/vendor accounts do **not** consume seats.

---

## Storage validation (upload / attach)

Presign only puts bytes in S3. **Billable moment** = insert into `fileAttachments` (size known).

```mermaid
sequenceDiagram
  participant UI as Client web
  participant Presign as presign-upload
  participant S3 as S3
  participant Save as Feature save API
  participant Cap as tenant-capacity
  participant DB as tenants + fileAttachments

  UI->>Presign: POST presign
  Presign-->>UI: uploadUrl + fileKey
  UI->>S3: PUT file
  UI->>Save: save with fileKey + sizeInBytes
  Save->>Cap: releaseStorage for replaced rows if any
  Save->>Cap: assertAndReserveStorage(size)
  Cap->>DB: FOR UPDATE tenant
  alt over blobStorageGb quota
    Cap-->>Save: VALIDATION_ERROR storage limit
  else ok or unlimited
    Cap->>DB: usedBlobStorageBytes += bytes
    Save->>DB: fileAttachments.create
  end
```

Wired via shared helpers / create sites:

- [`file-attachments.helper.ts`](../form-submissions/file-attachments.helper.ts)
- [`clarification-documents.ts`](../rfp/clarification-documents.ts)
- RFP / proposals `replaceAttachments` paths

Missing or `<= 0` size → rejected when metering (required for quota).

---

## Cron reconcile (not the primary gate)

```mermaid
flowchart LR
  Scheduler[External scheduler 1 to 2h] --> Route[POST /api/cron/tenant-capacity/reconcile]
  Route --> Job[ReconcileTenantCapacityJob]
  Job --> Count[COUNT active internal users]
  Job --> Sum[SUM active sizeInBytes]
  Count --> Write[UPDATE usedUserSeats + usedBlobStorageBytes]
  Sum --> Write
```

Fixes drift if a code path forgets increment/decrement. **Does not replace** write-time checks.

---

## Module map

| File | Role |
|------|------|
| `capacity.math.ts` | Pure GB math + `buildCapacityDto` |
| `capacity.ts` | Lock tenant, reserve/release, profile load |
| `capacity.check.ts` | Runnable self-check |
| `capacity.spec.ts` | Jest reserve/release tests |
| `../cron/jobs/reconcile-tenant-capacity.job.ts` | Recompute used columns |

---

## UI guidance

- Same keys for both: `total`, `used`, `available`.
- Storage: append **GB** in labels; optionally show MB when `used < 1`.
- Soft warn near ~80–90%; hard block is already on API.
- Flags: `isUserCanAdd`, `isStorageCapacityHave` for banners before the next create/upload.
