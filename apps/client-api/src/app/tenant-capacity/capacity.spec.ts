import { ApiError } from '../user-management/common/api-error.js';
import { assertAndReserveSeat, releaseSeat } from './capacity.js';
import {
  buildCapacityDto,
  bytesToGbDisplay,
  BYTES_PER_GB,
} from './capacity.math.js';

function makeDb(tenant: {
  id: string;
  userSeats: number;
  usedUserSeats: number;
  blobStorageGb: number;
  usedBlobStorageBytes: bigint;
}) {
  const state = { ...tenant };
  return {
    state,
    db: {
      $queryRaw: jest.fn(async () => [{ ...state }]),
      tenant: {
        update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
          if (typeof data.usedUserSeats === 'number') {
            state.usedUserSeats = data.usedUserSeats;
          }
          if (typeof data.usedBlobStorageBytes === 'bigint') {
            state.usedBlobStorageBytes = data.usedBlobStorageBytes;
          }
          return state;
        }),
        findFirst: jest.fn(),
      },
      fileAttachments: {
        findMany: jest.fn(),
        count: jest.fn(),
      },
    },
  };
}

describe('tenant-capacity reserve/release', () => {
  it('reserves a seat until the cap, then throws', async () => {
    const { db, state } = makeDb({
      id: 't1',
      userSeats: 2,
      usedUserSeats: 1,
      blobStorageGb: 0,
      usedBlobStorageBytes: 0n,
    });

    await assertAndReserveSeat(db);
    expect(state.usedUserSeats).toBe(2);

    await expect(assertAndReserveSeat(db)).rejects.toBeInstanceOf(ApiError);
  });

  it('treats userSeats 0 as unlimited', async () => {
    const { db, state } = makeDb({
      id: 't1',
      userSeats: 0,
      usedUserSeats: 99,
      blobStorageGb: 0,
      usedBlobStorageBytes: 0n,
    });
    await assertAndReserveSeat(db);
    expect(state.usedUserSeats).toBe(99);
  });

  it('releases a seat without going negative', async () => {
    const { db, state } = makeDb({
      id: 't1',
      userSeats: 5,
      usedUserSeats: 1,
      blobStorageGb: 0,
      usedBlobStorageBytes: 0n,
    });
    await releaseSeat(db);
    expect(state.usedUserSeats).toBe(0);
    await releaseSeat(db);
    expect(state.usedUserSeats).toBe(0);
  });
});

describe('capacity DTO display', () => {
  it('maps 10 MB used under 100 GB plan to used 0.01', () => {
    const tenMb = 10n * 1024n * 1024n;
    expect(bytesToGbDisplay(tenMb)).toBe(0.01);

    const dto = buildCapacityDto(
      {
        userSeats: 100,
        usedUserSeats: 10,
        blobStorageGb: 100,
        usedBlobStorageBytes: tenMb,
      },
      1,
    );
    expect(dto.storage).toMatchObject({
      total: 100,
      used: 0.01,
      available: 99.99,
      documents: 1,
      isStorageCapacityHave: true,
    });
    expect(dto.users).toMatchObject({
      total: 100,
      used: 10,
      available: 90,
      isUserCanAdd: true,
    });
  });
});
