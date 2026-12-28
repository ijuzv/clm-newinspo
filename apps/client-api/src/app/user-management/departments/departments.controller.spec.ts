import { Test } from '@nestjs/testing';
import { PrismaService } from '@clm/client-database';
import { DepartmentsController } from './departments.controller.js';
import { DepartmentsService } from './departments.service.js';

jest.mock('@thallesp/nestjs-better-auth', () => ({
  Session: () => () => undefined,
}));

jest.mock('../../common/permissions.guard.js', () => ({
  PermissionsGuard: jest.fn().mockImplementation(() => ({
    canActivate: () => true,
  })),
}));

const session = {
  user: { id: 'auth_1', email: 'admin@acme.com', name: 'Admin' },
} as never;

describe('DepartmentsController', () => {
  let controller: DepartmentsController;
  const service = {
    findAll: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  };
  const db = {
    userProfile: {
      findUnique: jest.fn().mockResolvedValue({ id: 'profile_admin' }),
    },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [DepartmentsController],
      providers: [
        { provide: DepartmentsService, useValue: service },
        { provide: PrismaService, useValue: db },
      ],
    }).compile();

    controller = module.get(DepartmentsController);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    db.userProfile.findUnique.mockResolvedValue({ id: 'profile_admin' });
  });

  it('delegates findAll', async () => {
    service.findAll.mockResolvedValue({ items: [] });
    await expect(controller.findAll({ page: '1' })).resolves.toEqual({
      items: [],
    });
    expect(service.findAll).toHaveBeenCalledWith({ page: '1' });
  });

  it('delegates create', async () => {
    const body = { name: 'HR', code: 'HR' };
    service.create.mockResolvedValue({
      success: true,
      message: 'Department created successfully.',
    });
    await expect(controller.create(body, session)).resolves.toEqual({
      success: true,
      message: 'Department created successfully.',
    });
    expect(service.create).toHaveBeenCalledWith(body, 'profile_admin');
  });

  it('delegates update', async () => {
    const body = { status: 'inactive' };
    const id = '11111111-1111-1111-1111-111111111111';
    service.update.mockResolvedValue({
      success: true,
      message: 'Department updated successfully.',
    });
    await expect(controller.update(id, body, session)).resolves.toEqual({
      success: true,
      message: 'Department updated successfully.',
    });
    expect(service.update).toHaveBeenCalledWith(id, body, 'profile_admin');
  });
});
