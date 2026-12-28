import { Test } from '@nestjs/testing';
import { PrismaService } from '@clm/client-database';
import { ModulesController } from './modules.controller.js';
import { ModulesService } from './modules.service.js';

jest.mock('@thallesp/nestjs-better-auth', () => ({
  Session: () => () => undefined,
}));

jest.mock('../../common/permissions.guard.js', () => ({
  PermissionsGuard: jest.fn().mockImplementation(() => ({
    canActivate: () => true,
  })),
}));

describe('ModulesController', () => {
  let controller: ModulesController;
  const service = {
    findAll: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ModulesController],
      providers: [
        { provide: ModulesService, useValue: service },
        { provide: PrismaService, useValue: {} },
      ],
    }).compile();

    controller = module.get(ModulesController);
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
