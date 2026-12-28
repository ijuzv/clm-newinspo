/**
 * Runnable self-check for capacity math (no framework).
 * Run: npx tsx apps/client-api/src/app/tenant-capacity/capacity.check.ts
 */
import assert from 'node:assert/strict';
import {
  buildCapacityDto,
  bytesToGbDisplay,
  quotaBytesFromGb,
  requireBillableBytes,
  BYTES_PER_GB,
} from './capacity.math.js';

assert.equal(quotaBytesFromGb(0), 0n);
assert.equal(quotaBytesFromGb(1), BYTES_PER_GB);
assert.equal(quotaBytesFromGb(2), BYTES_PER_GB * 2n);

assert.equal(bytesToGbDisplay(0n), 0);
assert.equal(bytesToGbDisplay(BYTES_PER_GB), 1);
assert.equal(bytesToGbDisplay(BYTES_PER_GB / 2n), 0.5);

// 10 MB → ~0.01 GB (3 decimals)
const tenMb = 10n * 1024n * 1024n;
assert.equal(bytesToGbDisplay(tenMb), 0.01);

assert.equal(requireBillableBytes(100), 100n);
assert.throws(() => requireBillableBytes(null), /FILE_SIZE_REQUIRED/);
assert.throws(() => requireBillableBytes(0), /FILE_SIZE_REQUIRED/);

const unlimited = buildCapacityDto(
  {
    userSeats: 0,
    usedUserSeats: 5,
    blobStorageGb: 0,
    usedBlobStorageBytes: BYTES_PER_GB,
  },
  3,
);
assert.equal(unlimited.users.isUserCanAdd, true);
assert.equal(unlimited.storage.isStorageCapacityHave, true);

const capped = buildCapacityDto(
  {
    userSeats: 10,
    usedUserSeats: 10,
    blobStorageGb: 1,
    usedBlobStorageBytes: BYTES_PER_GB,
  },
  12,
);
assert.equal(capped.users.isUserCanAdd, false);
assert.equal(capped.users.available, 0);
assert.equal(capped.storage.isStorageCapacityHave, false);
assert.equal(capped.storage.available, 0);
assert.equal(capped.storage.documents, 12);

const room = buildCapacityDto(
  {
    userSeats: 100,
    usedUserSeats: 50,
    blobStorageGb: 100,
    usedBlobStorageBytes: 234n * (BYTES_PER_GB / 10n),
  },
  1245,
);
assert.equal(room.users.available, 50);
assert.equal(room.users.isUserCanAdd, true);
assert.equal(room.storage.isStorageCapacityHave, true);
assert.ok(room.storage.used > 0);

const small = buildCapacityDto(
  {
    userSeats: 100,
    usedUserSeats: 10,
    blobStorageGb: 100,
    usedBlobStorageBytes: tenMb,
  },
  1,
);
assert.equal(small.storage.total, 100);
assert.equal(small.storage.used, 0.01);
assert.equal(small.storage.available, 99.99);

console.log('capacity.check.ts: ok');
