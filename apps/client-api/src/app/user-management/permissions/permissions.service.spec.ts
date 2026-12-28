import { Test } from '@nestjs/testing';
import { PrismaService } from '@clm/client-database';
import { PermissionsService } from './permissions.service.js';

describe('PermissionsService', () => {
  let service: PermissionsService;
  const db = {
    component: {
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
    },
    module: {
      findUnique: jest.fn(),
    },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [PermissionsService, { provide: PrismaService, useValue: db }],
    }).compile();
    service = module.get(PermissionsService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns paginated permissions', async () => {
    const id = '44444444-4444-4444-4444-444444444444';
    const moduleId = '22222222-2222-2222-2222-222222222222';
    db.component.findMany.mockResolvedValue([
      {
        id,
        moduleId,
        module: { name: 'Billing' },
        name: 'Invoice Page',
        code: 'invoice_page',
        description: null,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    db.component.count.mockResolvedValue(1);

    const result = await service.findAll({ page: '1' });
    expect(result.total).toBe(1);
    expect(result.items[0]).toMatchObject({
      id,
      moduleName: 'Billing',
      key: 'invoice_page',
      status: 'active',
    });
  });

  it('returns active permissions for role assignment', async () => {
    db.component.findMany.mockResolvedValue([{ id: '1' }]);
    const result = await service.findAllActive();
    expect(db.component.findMany).toHaveBeenCalled();
    expect(result).toEqual([{ id: '1' }]);
  });

  it('creates permission with generated key from module name and type', async () => {
    const moduleId = '22222222-2222-2222-2222-222222222222';
    db.module.findUnique.mockResolvedValue({
      id: moduleId,
      code: 'user-management',
    });
    db.component.findUnique.mockResolvedValue(null);
    db.component.create.mockResolvedValue(undefined);

    await service.create(
      {
        name: 'Users Tab',
        moduleId,
        type: 'tab',
      },
      'actor_1',
    );
    expect(db.component.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          code: 'user-management.users_tab',
        }),
      }),
    );
  });

  it('appends _2 before type suffix when key exists', async () => {
    const moduleId = '22222222-2222-2222-2222-222222222222';
    db.module.findUnique.mockResolvedValue({
      id: moduleId,
      code: 'user-management',
    });
    db.component.findUnique
      .mockResolvedValueOnce({ id: 'existing' })
      .mockResolvedValueOnce(null);
    db.component.create.mockResolvedValue(undefined);

    await service.create({ name: 'Users', moduleId, type: 'tab' }, 'actor_1');
    expect(db.component.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          code: 'user-management.users_2_tab',
        }),
      }),
    );
  });

  it('updates permission without changing key', async () => {
    const id = '44444444-4444-4444-4444-444444444444';
    db.component.findUnique.mockResolvedValue({
      id,
      code: 'user-management.users_tab',
    });
    db.component.update.mockResolvedValue(undefined);

    await service.update(id, { name: 'Users' }, 'actor_1');
    expect(db.component.update).toHaveBeenCalledWith({
      where: { id },
      data: expect.not.objectContaining({ code: expect.anything() }),
    });
  });
});
