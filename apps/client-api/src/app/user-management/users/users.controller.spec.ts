import { Test } from '@nestjs/testing';
import { PrismaService } from '@clm/client-database';
import { PermissionsGuard } from '../../common/permissions.guard.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

jest.mock('better-auth/crypto', () => ({
  hashPassword: jest.fn().mockResolvedValue('hashed'),
}));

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

describe('UsersController', () => {
  let controller: UsersController;
  const service = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    options: jest.fn(),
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
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: service },
        { provide: PrismaService, useValue: db },
      ],
    })
      .overrideGuard(PermissionsGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(UsersController);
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
    service.findOne.mockResolvedValue({ id: 'usr_1' });
    await expect(controller.findOne('usr_1')).resolves.toEqual({ id: 'usr_1' });
    expect(service.findOne).toHaveBeenCalledWith('usr_1');
  });

  it('delegates create with actor', async () => {
    const body = {
      firstName: 'Sam',
      lastName: 'Lee',
      employeeId: 'E1',
      email: 'sam@acme.com',
      phone: '123',
    };
    service.create.mockResolvedValue({
      success: true,
      message: 'User created successfully.',
    });
    await expect(controller.create(body, session)).resolves.toEqual({
      success: true,
      message: 'User created successfully.',
    });
    expect(service.create).toHaveBeenCalledWith(body, 'profile_admin');
  });

  it('delegates update with actor', async () => {
    const body = { firstName: 'Sam' };
    service.update.mockResolvedValue({
      success: true,
      message: 'User updated successfully.',
    });
    await expect(controller.update('usr_1', body, session)).resolves.toEqual({
      success: true,
      message: 'User updated successfully.',
    });
    expect(service.update).toHaveBeenCalledWith('usr_1', body, 'profile_admin');
  });
});
