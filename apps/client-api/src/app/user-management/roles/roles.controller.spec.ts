import { Test } from '@nestjs/testing';
import { PrismaService } from '@clm/client-database';
import { RolesController } from './roles.controller.js';
import { RolesService } from './roles.service.js';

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

describe('RolesController', () => {
  let controller: RolesController;
  const service = {
    findAll: jest.fn(),
    findOne: jest.fn(),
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
      controllers: [RolesController],
      providers: [
        { provide: RolesService, useValue: service },
        { provide: PrismaService, useValue: db },
      ],
    }).compile();

    controller = module.get(RolesController);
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

  it('delegates findOne', async () => {
    const id = '33333333-3333-3333-3333-333333333333';
    service.findOne.mockResolvedValue({ id });
    await expect(controller.findOne(id)).resolves.toEqual({ id });
    expect(service.findOne).toHaveBeenCalledWith(id);
  });

  it('delegates create', async () => {
    const body = { name: 'Manager' };
    service.create.mockResolvedValue({
      success: true,
      message: 'Role created successfully.',
    });
    await expect(controller.create(body, session)).resolves.toEqual({
      success: true,
      message: 'Role created successfully.',
    });
    expect(service.create).toHaveBeenCalledWith(body, 'profile_admin');
  });

  it('delegates update', async () => {
    const body = { description: 'Updated' };
    const id = '11111111-1111-1111-1111-111111111111';
    service.update.mockResolvedValue({
      success: true,
      message: 'Role updated successfully.',
    });
    await expect(controller.update(id, body, session)).resolves.toEqual({
      success: true,
      message: 'Role updated successfully.',
    });
    expect(service.update).toHaveBeenCalledWith(id, body, 'profile_admin');
  });
});
