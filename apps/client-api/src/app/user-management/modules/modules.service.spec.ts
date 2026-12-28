import { Test } from '@nestjs/testing';
import { PrismaService } from '@clm/client-database';
import { ModulesService } from './modules.service.js';

describe('ModulesService', () => {
  let service: ModulesService;
  const db = {
    module: {
      findMany: jest.fn(),
      count: jest.fn(),
    },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [ModulesService, { provide: PrismaService, useValue: db }],
    }).compile();
    service = module.get(ModulesService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('maps modules into paginated response', async () => {
    const id = '11111111-1111-1111-1111-111111111111';
    db.module.findMany.mockResolvedValue([
      {
        id,
        featureId: null,
        name: 'Contracts',
        code: 'contracts',
        description: null,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        feature: null,
      },
    ]);
    db.module.count.mockResolvedValue(1);

    const result = await service.findAll({ page: '1' });
    expect(result.total).toBe(1);
    expect(result.items[0]).toMatchObject({
      id,
      code: 'contracts',
      status: 'active',
    });
  });
});
