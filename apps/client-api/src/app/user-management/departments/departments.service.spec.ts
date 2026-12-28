import { Test } from '@nestjs/testing';
import { PrismaService } from '@clm/client-database';
import { DepartmentsService } from './departments.service.js';

describe('DepartmentsService', () => {
  let service: DepartmentsService;
  const db = {
    department: {
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [DepartmentsService, { provide: PrismaService, useValue: db }],
    }).compile();
    service = module.get(DepartmentsService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns paginated departments', async () => {
    const id = '11111111-1111-1111-1111-111111111111';
    db.department.findMany.mockResolvedValue([
      {
        id,
        name: 'HR',
        code: 'HR',
        description: null,
        isActive: true,
        isSystemDepartment: false,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);
    db.department.count.mockResolvedValue(1);

    const result = await service.findAll({ page: '1', pageSize: '10' });
    expect(db.department.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ isSystemDepartment: false }),
      }),
    );
    expect(result.total).toBe(1);
    expect(result.items[0]).toMatchObject({ id, status: 'active' });
  });

  it('creates a department with generated code from name', async () => {
    db.department.findUnique.mockResolvedValue(null);
    db.department.create.mockResolvedValue(undefined);

    const result = await service.create(
      { name: 'Legal Ops', description: 'Legal' },
      'actor_1',
    );
    expect(db.department.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: 'Legal Ops',
          code: 'legal_ops',
        }),
      }),
    );
    expect(result).toEqual({
      success: true,
      message: 'Department created successfully.',
    });
  });

  it('rejects create when generated code already exists', async () => {
    db.department.findUnique.mockResolvedValue({ id: 'existing' });

    await expect(service.create({ name: 'Legal Ops' }, 'actor_1')).rejects.toMatchObject({
      code: 'CODE_ALREADY_EXISTS',
    });
    expect(db.department.create).not.toHaveBeenCalled();
  });

  it('updates department without changing code', async () => {
    const id = '11111111-1111-1111-1111-111111111111';
    db.department.findUnique.mockResolvedValue({ id, code: 'legal_ops' });
    db.department.update.mockResolvedValue(undefined);

    await service.update(id, { name: 'Legal Operations' }, 'actor_1');
    expect(db.department.update).toHaveBeenCalledWith({
      where: { id },
      data: expect.not.objectContaining({ code: expect.anything() }),
    });
  });
});
