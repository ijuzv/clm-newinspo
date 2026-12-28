import { Test } from '@nestjs/testing';
import { PrismaService } from '@clm/client-database';
import { ApiError } from '../common/api-error.js';
import { WelcomeNotificationService } from '../../welcome-notifications/welcome-notification.service.js';
import { UsersService } from './users.service.js';

jest.mock('better-auth/crypto', () => ({
  hashPassword: jest.fn().mockResolvedValue('hashed'),
}));

describe('UsersService', () => {
  let service: UsersService;
  const db = {
    authUser: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    userProfile: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    userMapping: {
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    authAccount: {
      create: jest.fn(),
    },
    tenant: {
      update: jest.fn(),
      findFirst: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };

  const welcomeNotifications = {
    notifyNewUser: jest.fn().mockResolvedValue(undefined),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: db },
        {
          provide: WelcomeNotificationService,
          useValue: welcomeNotifications,
        },
      ],
    }).compile();
    service = module.get(UsersService);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    welcomeNotifications.notifyNewUser.mockResolvedValue(undefined);
    db.$transaction.mockImplementation(
      async (callback: (tx: typeof db) => unknown) => callback(db),
    );
    // No tenant row => seat reserve is a no-op (unlimited / unprovisioned).
    db.$queryRaw.mockResolvedValue([]);
    db.tenant.update.mockResolvedValue({});
  });

  it('returns paginated users', async () => {
    db.userProfile.findMany.mockResolvedValue([
      {
        id: 'usr_1',
        firstName: 'Sam',
        lastName: 'Lee',
        employeeId: 'E1',
        email: 'sam@acme.com',
        phone: '123',
        isActive: true,
        primaryManagerId: null,
        secondaryManagerId: null,
        createdAt: new Date(),
        userMappings: [
          {
            isActive: true,
            department: { name: 'HR' },
            role: { name: 'Manager' },
          },
        ],
      },
    ]);
    db.userProfile.count.mockResolvedValue(1);

    const result = await service.findAll({ page: '1' });
    expect(result.total).toBe(1);
    expect(result.items[0]).toMatchObject({
      id: 'usr_1',
      status: 'active',
      departmentNames: ['HR'],
    });
    expect(db.userProfile.findMany.mock.calls[0][0].where).toMatchObject({
      userAccountType: { not: 'external' },
      NOT: {
        userMappings: {
          some: {
            role: { code: { in: ['vendor', 'admin'] } },
          },
        },
      },
    });
  });

  it('keeps vendor, reporting manager, and delegate mappings when updating assignments', async () => {
    db.userProfile.findUnique.mockResolvedValue({
      id: 'usr_1',
      email: 'sam@acme.com',
      firstName: 'Sam',
      lastName: 'Lee',
      employeeId: 'E1',
      phone: '123',
      primaryManagerId: null,
      secondaryManagerId: null,
      isActive: true,
      userAccountType: 'internal',
    });
    db.userMapping.deleteMany.mockResolvedValue({ count: 1 });
    db.userMapping.createMany.mockResolvedValue({ count: 1 });

    await service.update(
      'usr_1',
      {
        assignments: [
          {
            departmentId: '11111111-1111-1111-1111-111111111111',
            roleIds: ['22222222-2222-2222-2222-222222222222'],
          },
        ],
      },
      'actor_1',
    );

    expect(db.userMapping.deleteMany).toHaveBeenCalledWith({
      where: {
        userId: 'usr_1',
        role: {
          code: {
            notIn: ['admin', 'vendor', 'reporting_manager', 'delegate_user'],
          },
        },
      },
    });
  });

  it('throws when create email already exists', async () => {
    db.authUser.findUnique.mockResolvedValue({ id: 'existing' });
    try {
      await service.create(
        {
          firstName: 'Sam',
          lastName: 'Lee',
          employeeId: 'E1',
          email: 'sam@acme.com',
          phone: '123',
        },
        'actor_1',
      );
      fail('Expected service.create to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ code: 'EMAIL_ALREADY_EXISTS' });
    }
  });

  it('rejects email change on update', async () => {
    db.userProfile.findUnique.mockResolvedValue({
      id: 'usr_1',
      email: 'sam@acme.com',
      firstName: 'Sam',
      lastName: 'Lee',
      employeeId: 'E1',
      phone: '123',
      primaryManagerId: null,
      secondaryManagerId: null,
      isActive: true,
      userAccountType: 'internal',
    });
    try {
      await service.update(
        'usr_1',
        { email: 'other@acme.com' },
        'actor_1',
      );
      fail('Expected service.update to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ code: 'VALIDATION_ERROR' });
    }
  });

  it('creates user and returns status response without temporary password', async () => {
    db.authUser.findUnique.mockResolvedValue(null);
    db.userProfile.findUnique.mockResolvedValue(null);
    db.authUser.create.mockResolvedValue(undefined);
    db.authAccount.create.mockResolvedValue(undefined);
    db.userProfile.create.mockResolvedValue({ id: 'profile_1' });
    db.userMapping.createMany.mockResolvedValue(undefined);
    const result = await service.create(
      {
        firstName: 'Sam',
        lastName: 'Lee',
        employeeId: 'E1',
        email: 'sam@acme.com',
        phone: '123',
        assignments: [
          {
            departmentId: '11111111-1111-1111-1111-111111111111',
            roleIds: ['22222222-2222-2222-2222-222222222222'],
          },
        ],
      },
      'actor_1',
    );

    expect(db.$transaction).toHaveBeenCalled();
    expect(db.userProfile.create.mock.invocationCallOrder[0]).toBeLessThan(
      db.authUser.create.mock.invocationCallOrder[0],
    );
    expect(db.userProfile.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          employeeId: 'E1',
          isActive: true,
        }),
      }),
    );
    expect(result.success).toBe(true);
    expect(result.message).toBe('User created successfully.');
    expect(result).not.toHaveProperty('temporaryPassword');
    expect(welcomeNotifications.notifyNewUser).toHaveBeenCalledWith({
      profileId: 'profile_1',
      email: 'sam@acme.com',
      firstName: 'Sam',
      lastName: 'Lee',
    });
  });

  it('stores null employeeId and requires an assignment on create', async () => {
    db.authUser.findUnique.mockResolvedValue(null);
    try {
      await service.create(
        {
          firstName: 'Sam',
          lastName: 'Lee',
          employeeId: '  ',
          email: 'sam@acme.com',
          phone: '123',
          assignments: [],
        },
        'actor_1',
      );
      fail('Expected service.create to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ code: 'VALIDATION_ERROR' });
    }

    db.userProfile.create.mockResolvedValue({ id: 'profile_1' });
    db.authUser.create.mockResolvedValue(undefined);
    db.authAccount.create.mockResolvedValue(undefined);
    db.userMapping.createMany.mockResolvedValue(undefined);
    await service.create(
      {
        firstName: 'Sam',
        lastName: 'Lee',
        email: 'sam2@acme.com',
        phone: '123',
        assignments: [
          {
            departmentId: '11111111-1111-1111-1111-111111111111',
            roleIds: ['22222222-2222-2222-2222-222222222222'],
          },
        ],
      },
      'actor_1',
    );
    expect(db.userProfile.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ employeeId: null, isActive: true }),
      }),
    );
  });
});
