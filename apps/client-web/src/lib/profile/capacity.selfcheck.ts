import type { ProfileCapacity } from './types.js';
import { getUserSeats, importExceedsSeats } from './capacity.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const capped: ProfileCapacity = {
  storage: {
    total: 2,
    used: 2,
    available: 0,
    documents: 0,
    isStorageCapacityHave: false,
  },
  users: { total: 11, used: 11, available: 0, isUserCanAdd: false },
};

const room: ProfileCapacity = {
  storage: {
    total: 5,
    used: 1,
    available: 4,
    documents: 0,
    isStorageCapacityHave: true,
  },
  users: { total: 11, used: 6, available: 5, isUserCanAdd: true },
};

const unlimited: ProfileCapacity = {
  storage: {
    total: 0,
    used: 10,
    available: 0,
    documents: 0,
    isStorageCapacityHave: true,
  },
  users: { total: 0, used: 0, available: 0, isUserCanAdd: true },
};

assert(getUserSeats(capped).canAdd === false, 'capped blocks add');
assert(getUserSeats(room).canAdd === true, 'room allows add');
assert(getUserSeats(unlimited).canAdd === true, 'unlimited allows add');
assert(getUserSeats(unlimited).isUnlimited === true, 'total 0 is unlimited');
assert(getUserSeats(null).canAdd === true, 'missing capacity fails open');

assert(importExceedsSeats(room, 5) === false, '5 into 5 ok');
assert(importExceedsSeats(room, 8) === true, '8 into 5 blocked');
assert(importExceedsSeats(capped, 1) === true, '1 into 0 blocked');
assert(importExceedsSeats(unlimited, 100) === false, 'unlimited never exceeds');

console.log('capacity.selfcheck: ok');
