import { Test } from '@nestjs/testing';
import { PrismaService } from '@clm/client-database';
import { PermissionsController } from './permissions.controller.js';
import { PermissionsService } from './permissions.service.js';

jest.mock('@thallesp/nestjs-better-auth', () => ({
  Session: () => () => undefined,
}));

jest.mock('../../common/permissions.guard.js', () => ({
  PermissionsGuard: jest.fn().mockImplementation(() => ({
    canActivate: () => true,
  })),
}));

describe('PermissionsController', () => {
  let controller: PermissionsController;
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
      controllers: [PermissionsController],
      providers: [
        { provide: PermissionsService, useValue: service },
        { provide: PrismaService, useValue: db },
      ],
    }).compile();

    controller = module.get(PermissionsController);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('delegates findAll', async () => {
    service.findAll.mockResolvedValue({ items: [] });
    await expect(controller.findAll({ page: '1' })).resolves.toEqual({
      items: [],
    });
    expect(service.findAll).toHaveBeenCalledWith({ page: '1' });
  });
});
