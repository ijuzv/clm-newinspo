import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '@clm/client-database';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { ActorPermissionsService } from '../common/actor-permissions.service.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { ApiError } from '../user-management/common/api-error.js';
import { NotificationTemplatesService } from './notification-templates.service.js';

describe('NotificationTemplatesService', () => {
  let service: NotificationTemplatesService;

  const moduleId = '66666666-6666-6666-6666-666666666666';
  const profileId = '11111111-1111-1111-1111-111111111111';

  const db = {
    notificationTemplates: {
      create: jest.fn(),
      update: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    notificationTemplateTypes: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    userProfile: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
    },
    module: {
      findMany: jest.fn(),
    },
  };

  const actorPermissions = {
    resolveForProfile: jest.fn(),
  };

  const session = {
    user: { email: 'actor@example.com', id: 'auth_user', name: 'Actor' },
  } as UserSession;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [
        NotificationTemplatesService,
        { provide: PrismaService, useValue: db },
        { provide: ActorPermissionsService, useValue: actorPermissions },
      ],
    }).compile();
    service = module.get(NotificationTemplatesService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    db.userProfile.findFirst.mockResolvedValue({ id: profileId });
    db.userProfile.findUnique.mockResolvedValue({ id: profileId });
    actorPermissions.resolveForProfile.mockResolvedValue({
      permissions: [
        PERMISSIONS.VIEW_CONTRACT_PAGE,
        PERMISSIONS.VIEW_RFP_PAGE,
        PERMISSIONS.VIEW_USER_PAGE,
        PERMISSIONS.VIEW_VENDOR_PAGE,
      ],
      isAdmin: false,
    });
    db.module.findMany.mockResolvedValue([{ id: moduleId }]);
  });

  it('soft-deletes by setting isActive false and updatedBy', async () => {
    const id = '22222222-2222-2222-2222-222222222222';
    db.notificationTemplates.findFirst.mockResolvedValue({
      id,
      notificationTemplateTypes: { moduleId },
    });
    db.notificationTemplates.update.mockResolvedValue({ id });

    const result = await service.delete(id, session);

    expect(db.notificationTemplates.update).toHaveBeenCalledWith({
      where: { id },
      data: {
        isActive: false,
        updatedBy: profileId,
      },
    });
    expect(result).toEqual({
      message: 'Notification template deleted successfully',
    });
  });

  it('throws NotFoundException when soft-deleting a missing template', async () => {
    db.notificationTemplates.findFirst.mockResolvedValue(null);

    await expect(
      service.delete('33333333-3333-3333-3333-333333333333', session),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(db.notificationTemplates.update).not.toHaveBeenCalled();
  });

  it('forbids delete when template module is not allowed', async () => {
    db.notificationTemplates.findFirst.mockResolvedValue({
      id: '22222222-2222-2222-2222-222222222222',
      notificationTemplateTypes: {
        moduleId: '99999999-9999-9999-9999-999999999999',
      },
    });

    await expect(
      service.delete('22222222-2222-2222-2222-222222222222', session),
    ).rejects.toBeInstanceOf(ApiError);
    expect(db.notificationTemplates.update).not.toHaveBeenCalled();
  });

  it('lists with templateTypeId/isActive/search filters and pagination', async () => {
    const typeId = '44444444-4444-4444-4444-444444444444';
    const row = {
      id: '55555555-5555-5555-5555-555555555555',
      name: 'Welcome Email',
      subject: 'Hello',
      message: '<p>Hi</p>',
      isActive: true,
      createdBy: profileId,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedBy: profileId,
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
      triggerType: 'automatic',
      notificationTemplateTypes: {
        id: typeId,
        name: 'Approved',
        code: 'approved',
        notificationParams: null,
        moduleId,
        modules: { id: moduleId, name: 'Contracts' },
      },
      userProfiles_notificationTemplates_createdByTouserProfiles: {
        firstName: 'Ada',
        lastName: 'Lovelace',
      },
      userProfiles_notificationTemplates_updatedByTouserProfiles: {
        firstName: 'Grace',
        lastName: 'Hopper',
      },
    };
    db.notificationTemplateTypes.findFirst.mockResolvedValue({
      id: typeId,
      moduleId,
    });
    db.notificationTemplates.findMany.mockResolvedValue([row]);
    db.notificationTemplates.count.mockResolvedValue(21);

    const result = await service.list(
      {
        page: '2',
        limit: '5',
        search: 'Welcome',
        typeId,
        active: 'true',
        moduleId,
        sortBy: 'name',
        sortDirection: 'asc',
      },
      session,
    );

    expect(db.notificationTemplates.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          templateTypeId: typeId,
          isActive: true,
          notificationTemplateTypes: { moduleId },
          name: { contains: 'Welcome', mode: 'insensitive' },
        },
        skip: 5,
        take: 5,
        orderBy: { name: 'asc' },
      }),
    );
    expect(result).toMatchObject({
      total: 21,
      page: 2,
      limit: 5,
    });
    expect(result.data).toHaveLength(1);
    expect(result.data[0]).toMatchObject({
      id: row.id,
      name: 'Welcome Email',
      type: {
        id: typeId,
        name: 'Approved',
        code: 'approved',
        module: { id: moduleId, name: 'Contracts' },
      },
      active: true,
      createdById: row.createdBy,
      createdByName: 'Ada Lovelace',
      updatedById: row.updatedBy,
      updatedByName: 'Grace Hopper',
      triggerType: 'Automatic',
      lastUsedAt: null,
    });
  });

  it('forbids list when filtered moduleId is not allowed', async () => {
    await expect(
      service.list(
        { moduleId: '99999999-9999-9999-9999-999999999999' },
        session,
      ),
    ).rejects.toBeInstanceOf(ApiError);
    expect(db.notificationTemplates.findMany).not.toHaveBeenCalled();
  });

  it('returns active types grouped by module for dropdown', async () => {
    const items = [
      {
        id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        name: 'Approved',
        code: 'approved',
        notificationParams:
          '"{{contract_id}}", "{{vendor_name}}", "{{action_link}}"',
        moduleId,
        modules: { id: moduleId, name: 'Contracts' },
      },
      {
        id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        name: 'Rejected',
        code: 'rejected',
        notificationParams: '"{{contract_id}}", "{{reason}}"',
        moduleId,
        modules: { id: moduleId, name: 'Contracts' },
      },
    ];
    db.notificationTemplateTypes.findMany.mockResolvedValue(items);

    const result = await service.getTypeDropdown(session);

    expect(db.notificationTemplateTypes.findMany).toHaveBeenCalledWith({
      where: { isActive: true, moduleId: { in: [moduleId] } },
      select: {
        id: true,
        name: true,
        code: true,
        notificationParams: true,
        moduleId: true,
        modules: { select: { id: true, name: true } },
      },
      orderBy: [{ modules: { name: 'asc' } }, { name: 'asc' }],
    });
    expect(result).toEqual({
      message: 'Retrieved notification template types',
      data: [
        {
          module: { id: moduleId, name: 'Contracts' },
          types: [
            {
              id: items[0]!.id,
              name: 'Approved',
              code: 'approved',
              parameters: ['contract_id', 'vendor_name', 'action_link'],
              module: { id: moduleId, name: 'Contracts' },
            },
            {
              id: items[1]!.id,
              name: 'Rejected',
              code: 'rejected',
              parameters: ['contract_id', 'reason'],
              module: { id: moduleId, name: 'Contracts' },
            },
          ],
        },
      ],
    });
  });

  it('maps API typeId/active/Automatic onto Prisma templateTypeId/isActive/automatic', async () => {
    const typeId = '44444444-4444-4444-4444-444444444444';
    db.notificationTemplateTypes.findFirst.mockResolvedValue({
      id: typeId,
      moduleId,
    });
    db.notificationTemplates.findFirst.mockResolvedValue(null);
    db.notificationTemplates.create.mockResolvedValue({ id: 'new' });

    await service.create(
      {
        name: 'Approval mail',
        typeId,
        subject: 'Subject',
        message: '<p>Body</p>',
        triggerType: 'Automatic',
        active: true,
      },
      session,
    );

    expect(db.notificationTemplates.create).toHaveBeenCalledWith({
      data: {
        name: 'Approval mail',
        templateTypeId: typeId,
        subject: 'Subject',
        message: '<p>Body</p>',
        triggerType: 'automatic',
        isActive: true,
        createdBy: profileId,
        updatedBy: profileId,
      },
      select: { id: true },
    });
  });
});
