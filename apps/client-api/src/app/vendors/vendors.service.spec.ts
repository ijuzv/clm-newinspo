import { Test } from '@nestjs/testing';
import { PrismaService } from '@clm/client-database';
import { ApiError } from '../user-management/common/api-error.js';
import { VendorOnboardNotificationService } from '../welcome-notifications/vendor-onboard-notification.service.js';
import { NdaNotificationService } from './nda-notification.service.js';
import { VendorsService } from './vendors.service.js';

describe('VendorsService', () => {
  let service: VendorsService;

  const db = {
    organisations: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      groupBy: jest.fn().mockResolvedValue([]),
    },
    contractDetails: {
      groupBy: jest.fn().mockResolvedValue([]),
    },
    rfpCategoryOption: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    organisationCategory: {
      updateMany: jest.fn(),
      upsert: jest.fn(),
      groupBy: jest.fn().mockResolvedValue([]),
    },
    $transaction: jest.fn((run: (tx: unknown) => Promise<unknown>) => run(db)),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [
        VendorsService,
        { provide: PrismaService, useValue: db },
        {
          provide: VendorOnboardNotificationService,
          useValue: { notifyVendorOnboard: jest.fn() },
        },
        {
          provide: NdaNotificationService,
          useValue: {
            notifyOrganisationNdaUploaded: jest.fn(),
            notifyVendorNdaUploaded: jest.fn(),
            notifyVendorNdaRejected: jest.fn(),
          },
        },
      ],
    }).compile();
    service = module.get(VendorsService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    db.organisations.findMany.mockResolvedValue([]);
    db.contractDetails.groupBy.mockResolvedValue([]);
  });

  it('soft-deletes by setting isActive false', async () => {
    const id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    db.organisations.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id });
    db.organisations.update.mockResolvedValue({ id });

    const result = await service.delete(id, 'actor-1');

    expect(db.organisations.update).toHaveBeenCalledWith({
      where: { id },
      data: {
        isActive: false,
        updatedBy: 'actor-1',
        updatedAt: expect.any(Date),
      },
    });
    expect(result.success).toBe(true);
  });

  it('reactivates inactive vendor', async () => {
    const id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    db.organisations.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id });
    db.organisations.update.mockResolvedValue({ id });

    const result = await service.reactivate(id, 'actor-1');

    expect(db.organisations.update).toHaveBeenCalledWith({
      where: { id },
      data: {
        isActive: true,
        updatedBy: 'actor-1',
        updatedAt: expect.any(Date),
      },
    });
    expect(result.success).toBe(true);
  });

  it('throws when soft-deleting missing active vendor', async () => {
    db.organisations.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    await expect(
      service.delete('cccccccc-cccc-cccc-cccc-cccccccccccc', 'actor-1'),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it('lists with status and search filters', async () => {
    db.organisations.findMany.mockResolvedValue([]);
    db.organisations.count.mockResolvedValue(0);

    await service.findAll({
      status: 'active',
      search: 'acme',
      page: '1',
      pageSize: '10',
    });

    expect(db.organisations.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isActive: true,
          OR: expect.any(Array),
        }),
      }),
    );
  });

  it('search vendor matches organisationType for browse-style queries', async () => {
    db.organisations.findMany.mockResolvedValue([]);
    db.organisations.count.mockResolvedValue(0);

    await service.findAll({
      status: 'active',
      search: 'vendor',
      page: '1',
      pageSize: '5',
    });

    const call = db.organisations.findMany.mock.calls.at(-1)?.[0];
    expect(call.where.OR).toBeUndefined();
    expect(call.where.AND).toBeUndefined();
  });

  it('search vendor acme matches acme token only', async () => {
    db.organisations.findMany.mockResolvedValue([]);
    db.organisations.count.mockResolvedValue(0);

    await service.findAll({
      status: 'active',
      search: 'vendor acme',
      page: '1',
      pageSize: '5',
    });

    const call = db.organisations.findMany.mock.calls.at(-1)?.[0];
    expect(call.where.OR).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          organisationName: { contains: 'acme', mode: 'insensitive' },
        }),
      ]),
    );
  });

  it('lists only active category options with pagination', async () => {
    db.rfpCategoryOption.findMany.mockResolvedValue([{ id: 'category-1', name: 'IT' }]);
    db.rfpCategoryOption.count.mockResolvedValue(1);

    const result = await service.categoryOptions({ page: '2', pageSize: '5' });

    expect(db.rfpCategoryOption.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true }, skip: 5, take: 5 }),
    );
    expect(result.items).toEqual([{ id: 'category-1', name: 'IT' }]);
  });

  it('replaces vendor categories through the join table and clears legacy type', async () => {
    const id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    const categoryId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    db.organisations.findUnique.mockResolvedValue({
      id,
      organisationCode: 'ACME',
      email: 'acme@example.com',
      contactPersonName: 'Alice',
      linkedUserProfileId: null,
    });
    db.rfpCategoryOption.findMany.mockResolvedValue([{ id: categoryId }]);

    await service.update(id, { categoryIds: [categoryId] }, 'actor-1');

    expect(db.organisations.update).toHaveBeenCalledWith({
      where: { id },
      data: expect.objectContaining({ organisationType: null }),
    });
    expect(db.organisationCategory.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organisationId: id,
          rfpCategoryId: { notIn: [categoryId] },
        }),
        data: expect.objectContaining({ isActive: false }),
      }),
    );
    expect(db.organisationCategory.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organisationId_rfpCategoryId: {
            organisationId: id,
            rfpCategoryId: categoryId,
          },
        },
      }),
    );
  });

  it('statistics groups by industry via Prisma groupBy', async () => {
    db.organisations.count.mockResolvedValue(10);
    db.organisations.groupBy = jest.fn().mockResolvedValue([
      { industry: 'Logistics', _count: { _all: 4 } },
      { industry: 'Technology', _count: { _all: 6 } },
    ]);

    const result = await service.getStatistics({
      groupBy: 'industry',
      status: 'active',
    });

    expect(result.total).toBe(10);
    expect(result.groupBy).toBe('industry');
    expect(result.buckets).toEqual([
      expect.objectContaining({ industry: 'Technology', count: 6 }),
      expect.objectContaining({ industry: 'Logistics', count: 4 }),
    ]);
  });

  it('statistics groups linked categories and counts uncategorised vendors', async () => {
    const categoryId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    db.organisations.count.mockResolvedValueOnce(3).mockResolvedValueOnce(1);
    db.organisationCategory.groupBy.mockResolvedValue([
      { rfpCategoryId: categoryId, _count: { _all: 2 } },
    ]);
    db.rfpCategoryOption.findMany.mockResolvedValue([{ id: categoryId, name: 'IT' }]);

    const result = await service.getStatistics({ groupBy: 'organisationType' });

    expect(result.buckets).toEqual([
      expect.objectContaining({ id: categoryId, type: 'IT', count: 2 }),
      expect.objectContaining({ id: null, type: null, count: 1 }),
    ]);
    expect(db.organisationCategory.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ by: ['rfpCategoryId'] }),
    );
  });

  it('completeness aggregate returns missing percentages', async () => {
    db.organisations.count
      .mockResolvedValueOnce(100) // total
      .mockResolvedValueOnce(20) // website missing
      .mockResolvedValueOnce(50) // linkedin missing
      .mockResolvedValueOnce(10) // logo missing
      .mockResolvedValueOnce(5) // geo missing
      .mockResolvedValueOnce(0) // industry missing
      .mockResolvedValueOnce(0); // type missing

    const result = await service.getCompleteness({ status: 'active' });

    expect(result).toEqual(
      expect.objectContaining({
        total: 100,
        website: expect.objectContaining({ present: 80, missing: 20 }),
        linkedin: expect.objectContaining({ present: 50, missing: 50 }),
        industry: expect.objectContaining({ present: 100, missing: 0 }),
        organisationType: expect.objectContaining({ present: 100, missing: 0 }),
      }),
    );
  });
});
