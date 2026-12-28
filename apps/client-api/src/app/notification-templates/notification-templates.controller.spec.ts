import { Test } from '@nestjs/testing';
import {
  NotificationTemplatesController,
  NotificationTemplateTypesController,
} from './notification-templates.controller.js';
import { NotificationTemplatesService } from './notification-templates.service.js';

jest.mock('@thallesp/nestjs-better-auth', () => ({
  Session: () => () => undefined,
}));

jest.mock('../common/permissions.guard.js', () => ({
  PermissionsGuard: jest.fn().mockImplementation(() => ({
    canActivate: () => true,
  })),
}));

const session = {
  user: { id: 'auth_1', email: 'admin@acme.com', name: 'Admin' },
} as never;

describe('NotificationTemplatesController', () => {
  let controller: NotificationTemplatesController;
  const service = {
    create: jest.fn(),
    list: jest.fn(),
    getById: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [NotificationTemplatesController],
      providers: [{ provide: NotificationTemplatesService, useValue: service }],
    }).compile();

    controller = module.get(NotificationTemplatesController);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('delegates create', async () => {
    const body = {
      name: 'Welcome',
      subject: 'Hello',
      message: 'Body',
      triggerType: 'automatic',
      notificationTemplateTypeId: '11111111-1111-1111-1111-111111111111',
    };
    service.create.mockResolvedValue({
      message: 'Notification template created successfully',
    });
    await expect(controller.create(body as never, session)).resolves.toEqual({
      message: 'Notification template created successfully',
    });
    expect(service.create).toHaveBeenCalledWith(body, session);
  });

  it('delegates list', async () => {
    service.list.mockResolvedValue({ items: [], total: 0 });
    await expect(
      controller.list({ page: 1 } as never, session),
    ).resolves.toEqual({
      items: [],
      total: 0,
    });
    expect(service.list).toHaveBeenCalledWith({ page: 1 }, session);
  });

  it('delegates getById', async () => {
    const id = '22222222-2222-2222-2222-222222222222';
    service.getById.mockResolvedValue({ id, name: 'Welcome' });
    await expect(controller.getById(id, session)).resolves.toEqual({
      id,
      name: 'Welcome',
    });
    expect(service.getById).toHaveBeenCalledWith(id, session);
  });

  it('delegates update', async () => {
    const id = '22222222-2222-2222-2222-222222222222';
    const body = { name: 'Updated' };
    service.update.mockResolvedValue({
      message: 'Notification template updated successfully',
    });
    await expect(
      controller.update(id, body as never, session),
    ).resolves.toEqual({
      message: 'Notification template updated successfully',
    });
    expect(service.update).toHaveBeenCalledWith(id, body, session);
  });

  it('delegates remove', async () => {
    const id = '22222222-2222-2222-2222-222222222222';
    service.delete.mockResolvedValue({
      message: 'Notification template deleted successfully',
    });
    await expect(controller.remove(id, session)).resolves.toEqual({
      message: 'Notification template deleted successfully',
    });
    expect(service.delete).toHaveBeenCalledWith(id, session);
  });
});

describe('NotificationTemplateTypesController', () => {
  let controller: NotificationTemplateTypesController;
  const service = {
    getTypeDropdown: jest.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [NotificationTemplateTypesController],
      providers: [{ provide: NotificationTemplatesService, useValue: service }],
    }).compile();

    controller = module.get(NotificationTemplateTypesController);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('delegates getDropdown', async () => {
    service.getTypeDropdown.mockResolvedValue({
      items: [{ id: '1', name: 'Email' }],
    });
    await expect(controller.getDropdown(session)).resolves.toEqual({
      items: [{ id: '1', name: 'Email' }],
    });
    expect(service.getTypeDropdown).toHaveBeenCalledWith(session, {
      excludeUsed: undefined,
      keepTypeId: undefined,
    });
  });
});
