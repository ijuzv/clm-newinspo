import { Test } from '@nestjs/testing';
import { PrismaService } from '@clm/client-database';
import { ApiError } from '../common/api-error.js';
import { ROLE_CODES } from '../../common/constants.js';
import { RolesService } from './roles.service.js';

describe('RolesService', () => {
  let service: RolesService;
  const db = {
    role: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    component: {
      count: jest.fn(),
      findMany: jest.fn(),
    },
    rolePermission: {
      createMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [RolesService, { provide: PrismaService, useValue: db }],
    }).compile();
    service = module.get(RolesService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns paginated role list', async () => {
    const id = '22222222-2222-2222-2222-222222222222';
    db.role.findMany.mockResolvedValue([
      {
        id,
        name: 'Manager',
        code: 'manager',
        description: null,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        _count: { rolePermissions: 3 },
      },
    ]);
    db.role.count.mockResolvedValue(1);
    db.component.count.mockResolvedValue(12);

    const result = await service.findAll({ page: '1' });
    expect(result.total).toBe(1);
    expect(result.items[0]).toMatchObject({
      id,
      permissionCount: 3,
      status: 'active',
    });
    expect(db.role.findMany.mock.calls[0][0].where.code).toEqual({
      notIn: ['admin', 'vendor', 'reporting_manager', 'delegate_user'],
    });
  });

  it('blocks updating admin role', async () => {
    const id = '11111111-1111-1111-1111-111111111111';
    db.role.findUnique.mockResolvedValue({ id, code: ROLE_CODES.ADMIN });

    try {
      await service.update(id, { name: 'x' }, 'actor_1');
      fail('Expected service.update to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ code: 'SYSTEM_ROLE_PROTECTED' });
    }
  });

  it('hides vendor, reporting manager, and delegate from detail', async () => {
    db.role.findUnique.mockResolvedValue({
      id: '33333333-3333-3333-3333-333333333333',
      code: ROLE_CODES.REPORTING_MANAGER,
      rolePermissions: [],
    });

    try {
      await service.findOne('33333333-3333-3333-3333-333333333333');
      fail('Expected service.findOne to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ code: 'ENTITY_NOT_FOUND' });
    }
  });

  it('creates role and mappings', async () => {
    const roleId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    const permId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    const moduleId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
    db.role.findUnique.mockResolvedValue(null);
    db.role.create.mockResolvedValue({ id: roleId });
    db.component.findMany.mockResolvedValue([{ id: permId, moduleId }]);

    const result = await service.create(
      { name: 'Ops', permissionIds: [permId] },
      'actor_1',
    );
    expect(db.role.create).toHaveBeenCalled();
    expect(db.rolePermission.createMany).toHaveBeenCalled();
    expect(result).toEqual({
      success: true,
      message: 'Role created successfully.',
    });
  });
});
