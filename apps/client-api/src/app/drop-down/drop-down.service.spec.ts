import type { PrismaService } from '@clm/client-database';
import { DropDownService } from './drop-down.service.js';

describe('DropDownService RFP category options', () => {
  const db = {
    rfpCategoryOption: { findMany: jest.fn() },
    organisations: { findMany: jest.fn() },
  };
  const service = new DropDownService(db as unknown as PrismaService);

  beforeEach(() => jest.clearAllMocks());

  it('lists only active categories using their code as the form value', async () => {
    db.rfpCategoryOption.findMany.mockResolvedValue([
      { id: 'category-1', name: 'IT & Software', code: 'it_software' },
    ]);

    await expect(service.listRfpCategories()).resolves.toEqual([
      { id: 'category-1', label: 'IT & Software', value: 'it_software' },
    ]);
    expect(db.rfpCategoryOption.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true } }),
    );
  });

  it('marks only active links to the selected category as preferred', async () => {
    const categoryId = '00000000-0000-0000-0000-000000000001';
    db.organisations.findMany.mockResolvedValue([
      {
        id: 'vendor-1',
        organisationName: 'Preferred',
        organisationCode: 'preferred',
        verified: 'Approved',
        organisationCategory: [{ id: 'link-1' }],
      },
      {
        id: 'vendor-2',
        organisationName: 'Other',
        organisationCode: 'other',
        verified: null,
        organisationCategory: [],
      },
    ]);

    await expect(service.listVendors(categoryId)).resolves.toEqual([
      {
        id: 'vendor-1',
        label: 'Preferred',
        value: 'preferred',
        preferred: true,
        verified: true,
      },
      {
        id: 'vendor-2',
        label: 'Other',
        value: 'other',
        preferred: false,
        verified: false,
      },
    ]);
    expect(db.organisations.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isActive: true },
        select: expect.objectContaining({
          organisationCategory: {
            where: { rfpCategoryId: categoryId, isActive: true },
            select: { id: true },
          },
        }),
      }),
    );
  });
});
