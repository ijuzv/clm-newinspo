import {
  applyVendorProposalPermissionGate,
  buildNavigation,
  ProfileService,
} from './profile.service.js';
import { PERMISSIONS } from '../common/permissions.constants.js';
import { hashPassword, verifyPassword } from 'better-auth/crypto';

jest.mock('better-auth/crypto', () => ({
  hashPassword: jest.fn().mockResolvedValue('hashed-new'),
  verifyPassword: jest.fn().mockResolvedValue(true),
}));

function navRow(code: string, moduleCode = 'proposals') {
  return {
    component: { code, isActive: true },
    module: {
      id: `m-${moduleCode}`,
      name: moduleCode,
      code: moduleCode,
      isActive: true,
      order: 1,
      pageUrl: `/${moduleCode}`,
      logoUrl: null,
      feature: {
        id: 'f1',
        name: 'General',
        code: 'general',
        isActive: true,
        order: 1,
      },
    },
  };
}

describe('applyVendorProposalPermissionGate', () => {
  const rows = [
    navRow(PERMISSIONS.VIEW_PROPOSALS_PAGE),
    navRow(PERMISSIONS.VIEW_PROPOSAL_VENDOR_LIST),
    navRow(PERMISSIONS.CREATE_PROPOSAL_SUBMISSION),
    navRow(PERMISSIONS.EDIT_PROPOSAL_SUBMISSION),
    navRow(PERMISSIONS.SUBMIT_PROPOSAL_SUBMISSION),
    navRow(PERMISSIONS.VIEW_VENDOR_PAGE, 'vendor'),
  ];

  it('returns rows unchanged for non-vendor users', () => {
    expect(
      applyVendorProposalPermissionGate(rows, {
        isVendor: false,
        hasProposal: false,
      }),
    ).toBe(rows);
  });

  it('returns rows unchanged when vendor has at least one proposal', () => {
    expect(
      applyVendorProposalPermissionGate(rows, {
        isVendor: true,
        hasProposal: true,
      }),
    ).toBe(rows);
  });

  it('strips gated proposal permissions when vendor has no proposals', () => {
    const filtered = applyVendorProposalPermissionGate(rows, {
      isVendor: true,
      hasProposal: false,
    });
    expect(filtered.map((row) => row.component.code)).toEqual([
      PERMISSIONS.VIEW_VENDOR_PAGE,
    ]);
  });
});

describe('buildNavigation', () => {
  it('groups modules under features and dedupes modules', () => {
    const nav = buildNavigation([
      {
        component: { code: 'a_page', isActive: true },
        module: {
          id: 'm1',
          name: 'Contracts',
          code: 'contract',
          isActive: true,
          order: 2,
          pageUrl: '/contracts',
          logoUrl: 'DocumentTextIcon',
          feature: {
            id: 'f1',
            name: 'General',
            code: 'general',
            isActive: true,
            order: 2,
          },
        },
      },
      {
        component: { code: 'a_page', isActive: true },
        module: {
          id: 'm1',
          name: 'Contracts',
          code: 'contract',
          isActive: true,
          order: 2,
          pageUrl: '/contracts',
          logoUrl: 'DocumentTextIcon',
          feature: {
            id: 'f1',
            name: 'General',
            code: 'general',
            isActive: true,
            order: 2,
          },
        },
      },
      {
        component: { code: 'b_tab', isActive: true },
        module: {
          id: 'm2',
          name: 'Users',
          code: 'user-management',
          isActive: true,
          order: 1,
          pageUrl: '/user-management',
          logoUrl: 'UsersIcon',
          feature: {
            id: 'f2',
            name: 'Admin',
            code: 'admin',
            isActive: true,
            order: 1,
          },
        },
      },
    ]);

    expect(nav).toEqual([
      {
        id: 'f2',
        name: 'Admin',
        code: 'admin',
        modules: [
          {
            id: 'm2',
            name: 'Users',
            code: 'user-management',
            pageUrl: '/user-management',
            logoUrl: 'UsersIcon',
          },
        ],
      },
      {
        id: 'f1',
        name: 'General',
        code: 'general',
        modules: [
          {
            id: 'm1',
            name: 'Contracts',
            code: 'contract',
            pageUrl: '/contracts',
            logoUrl: 'DocumentTextIcon',
          },
        ],
      },
    ]);
  });

  it('places modules without a feature under an ungrouped bucket', () => {
    const nav = buildNavigation([
      {
        component: { code: 'x_page', isActive: true },
        module: {
          id: 'm3',
          name: 'Inbox',
          code: 'inbox',
          isActive: true,
          order: 1,
          pageUrl: '/inbox',
          logoUrl: 'InboxIcon',
          feature: null,
        },
      },
    ]);

    expect(nav).toEqual([
      {
        id: '_ungrouped',
        name: 'Modules',
        code: '_ungrouped',
        modules: [
          {
            id: 'm3',
            name: 'Inbox',
            code: 'inbox',
            pageUrl: '/inbox',
            logoUrl: 'InboxIcon',
          },
        ],
      },
    ]);
  });
});

describe('ProfileService.getProfile vendor proposal gating', () => {
  const session = {
    user: { id: 'auth_vendor', email: 'vendor@acme.com', name: 'Vendor' },
  } as never;

  const proposalsModule = {
    id: 'm-proposals',
    code: 'proposals',
    name: 'Proposals',
    isActive: true,
    order: 1,
    pageUrl: '/proposals',
    logoUrl: null,
    feature: {
      id: 'f1',
      code: 'general',
      name: 'General',
      isActive: true,
      order: 1,
    },
  };

  const vendorProfile = {
    id: 'vendor-p1',
    email: 'vendor@acme.com',
    firstName: 'V',
    lastName: 'Vendor',
    employeeId: null,
    phone: null,
    isActive: true,
    avatarAttachmentId: null,
    primaryManagerId: null,
    secondaryManagerId: null,
    primaryManager: null,
    secondaryManager: null,
    delegateMappingsOwned: [],
    userMappings: [
      {
        roleId: 'role-vendor',
        departmentId: 'dept-1',
        department: { id: 'dept-1', name: 'Vendor' },
        role: { id: 'role-vendor', name: 'Vendor', code: 'vendor' },
      },
    ],
  };

  const rolePermissionRows = [
    {
      component: {
        id: 'c1',
        code: PERMISSIONS.VIEW_PROPOSALS_PAGE,
        name: 'View Proposals',
        isActive: true,
      },
      module: proposalsModule,
    },
    {
      component: {
        id: 'c2',
        code: PERMISSIONS.CREATE_PROPOSAL_SUBMISSION,
        name: 'Create Proposal',
        isActive: true,
      },
      module: proposalsModule,
    },
  ];

  const db = {
    userProfile: { findFirst: jest.fn() },
    rolePermission: { findMany: jest.fn() },
    organisations: { findFirst: jest.fn() },
    proposalSubmissions: { count: jest.fn() },
    fileAttachments: {
      findFirst: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(0),
    },
    platformSettings: {
      findFirst: jest.fn().mockResolvedValue({
        platformTheme: 'system',
        language: 'en',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: 'HH:mm',
        websiteTitle: null,
        logoId: null,
        darkLogoId: null,
        primaryColor: '#4f46e5',
        secondaryColor: '#3200b4',
      }),
    },
    tenant: {
      findFirst: jest.fn().mockResolvedValue({
        userSeats: 100,
        usedUserSeats: 50,
        blobStorageGb: 100,
        usedBlobStorageBytes: 0n,
      }),
    },
  };

  const service = new ProfileService(
    db as never,
    { notifyEnabled: jest.fn(), notifyDisabled: jest.fn() } as never,
    {} as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    db.userProfile.findFirst.mockResolvedValue(vendorProfile);
    db.rolePermission.findMany.mockResolvedValue(rolePermissionRows);
    db.organisations.findFirst.mockResolvedValue({ id: 'org-1' });
    db.fileAttachments.findFirst.mockResolvedValue(null);
    db.platformSettings.findFirst.mockResolvedValue({
      platformTheme: 'system',
      language: 'en',
      dateFormat: 'DD/MM/YYYY',
      timeFormat: 'HH:mm',
      websiteTitle: null,
      logoId: null,
      darkLogoId: null,
      primaryColor: '#4f46e5',
      secondaryColor: '#3200b4',
    });
  });

  it('omits gated proposal permissions when vendor has no proposals', async () => {
    db.proposalSubmissions.count.mockResolvedValue(0);

    const result = await service.getProfile(session);

    expect(result.permissions).toEqual([]);
    expect(result.navigation).toEqual([]);
    expect(result.capacity.users.total).toBe(100);
    expect(result.capacity.users.used).toBe(50);
    expect(result.capacity.users.isUserCanAdd).toBe(true);
    expect(result.capacity.storage.isStorageCapacityHave).toBe(true);
    expect(db.proposalSubmissions.count).toHaveBeenCalledWith({
      where: { vendorId: 'org-1', isActive: true },
    });
  });

  it('keeps proposal permissions when vendor has at least one proposal', async () => {
    db.proposalSubmissions.count.mockResolvedValue(1);

    const result = await service.getProfile(session);

    expect(result.permissions).toEqual([
      PERMISSIONS.CREATE_PROPOSAL_SUBMISSION,
      PERMISSIONS.VIEW_PROPOSALS_PAGE,
    ]);
    expect(result.navigation).toHaveLength(1);
    expect(result.navigation[0]?.modules[0]?.code).toBe('proposals');
  });
});

describe('ProfileService.updateProfile', () => {
  const session = {
    user: { id: 'auth_1', email: 'ada@acme.com', name: 'Ada' },
  } as never;

  const tx = {
    userProfile: { update: jest.fn() },
    authUser: { update: jest.fn() },
    fileAttachments: {
      updateMany: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    tenant: { update: jest.fn() },
    $queryRaw: jest.fn().mockResolvedValue([]),
  };

  const db = {
    userProfile: {
      findFirst: jest.fn(),
    },
    $transaction: jest.fn(async (fn: (t: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
  };

  const delegateNotifications = {
    notifyEnabled: jest.fn().mockResolvedValue(undefined),
    notifyDisabled: jest.fn().mockResolvedValue(undefined),
  };

  let service: ProfileService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ProfileService(
      db as never,
      delegateNotifications as never,
      {} as never,
    );
    tx.fileAttachments.create.mockResolvedValue({
      id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    });
    jest.spyOn(service, 'getProfile').mockResolvedValue({
      profile: {
        id: 'p1',
        firstName: 'Ada',
        lastName: 'Lovelace',
        name: 'Ada Lovelace',
        email: 'ada@acme.com',
        employeeId: 'E1',
        phone: '999',
        status: 'active',
        primaryManagerId: null,
        secondaryManagerId: null,
        primaryManagerName: null,
        secondaryManagerName: null,
        avatarUrl: null,
        delegateUserId: null,
        delegateUserName: null,
        delegateUserType: null,
        delegateFrom: null,
        delegateTo: null,
        delegateIsActive: false,
        mustChangePassword: false,
        userAccountType: 'internal',
      },
      assignments: [],
      permissions: [],
      navigation: [],
      platformDefaults: {
        theme: 'system',
        language: 'en',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: 'HH:mm',
        websiteTitle: null,
        logoPreviewUrl: null,
        darkLogoPreviewUrl: null,
        primaryColor: '#4f46e5',
        secondaryColor: '#3200b4',
      },
      capacity: {
        storage: {
          total: 0,
          used: 0,
          available: 0,
          documents: 0,
          isStorageCapacityHave: true,
        },
        users: {
          total: 0,
          used: 0,
          available: 0,
          isUserCanAdd: true,
        },
      },
    });
  });

  it('updates name and phone then returns refreshed profile', async () => {
    db.userProfile.findFirst.mockResolvedValue({
      id: 'p1',
      email: 'ada@acme.com',
      firstName: 'Old',
      lastName: 'Name',
      delegateMappingsOwned: [],
    });

    await service.updateProfile(session, {
      firstName: 'Ada',
      lastName: 'Lovelace',
      phone: '999',
    });

    expect(tx.userProfile.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'p1' },
        data: expect.objectContaining({
          firstName: 'Ada',
          lastName: 'Lovelace',
          phone: '999',
        }),
      }),
    );
    expect(tx.authUser.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: 'ada@acme.com' },
        data: expect.objectContaining({ name: 'Ada Lovelace' }),
      }),
    );
    expect(service.getProfile).toHaveBeenCalledWith(session);
  });

  it('persists avatar fileAttachments row', async () => {
    process.env.CLIENT_SLUG = 'local';
    db.userProfile.findFirst.mockResolvedValue({
      id: '11111111-1111-1111-1111-111111111111',
      email: 'ada@acme.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
      delegateMappingsOwned: [],
    });

    await service.updateProfile(session, {
      avatar: {
        fileKey: 'local/avatar/id-me.png',
        originalFileName: 'me.png',
        contentType: 'image/png',
        sizeBytes: 1234,
      },
    });

    expect(tx.fileAttachments.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          sourceType: 'user_profile',
          sourceId: '11111111-1111-1111-1111-111111111111',
          kind: 'avatar',
          isActive: true,
        }),
      }),
    );
    expect(tx.fileAttachments.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          sourceType: 'user_profile',
          sourceId: '11111111-1111-1111-1111-111111111111',
          kind: 'avatar',
          fileKey: 'local/avatar/id-me.png',
          originalFileName: 'me.png',
          fileType: 'image/png',
          sizeInBytes: 1234n,
        }),
      }),
    );
    expect(tx.userProfile.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: '11111111-1111-1111-1111-111111111111' },
        data: expect.objectContaining({
          avatarAttachmentId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        }),
      }),
    );
  });

  it('clears avatar when avatar is null', async () => {
    db.userProfile.findFirst.mockResolvedValue({
      id: '11111111-1111-1111-1111-111111111111',
      email: 'ada@acme.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
      delegateMappingsOwned: [],
    });

    await service.updateProfile(session, { avatar: null });

    expect(tx.fileAttachments.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          sourceType: 'user_profile',
          sourceId: '11111111-1111-1111-1111-111111111111',
          kind: 'avatar',
          isActive: true,
        }),
      }),
    );
    expect(tx.userProfile.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: '11111111-1111-1111-1111-111111111111' },
        data: expect.objectContaining({
          avatarAttachmentId: null,
        }),
      }),
    );
  });

  it('rejects empty first name', async () => {
    await expect(
      service.updateProfile(session, { firstName: '  ' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });
});

describe('ProfileService.toDetails delegateIsActive', () => {
  it('exposes inactive mapping with delegateIsActive false', () => {
    const service = new ProfileService({} as never, {} as never, {} as never);
    const details = (
      service as unknown as {
        toDetails: (profile: unknown) => {
          delegateUserId: string | null;
          delegateIsActive: boolean;
        };
      }
    ).toDetails({
      id: 'p1',
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@acme.com',
      employeeId: null,
      phone: null,
      isActive: true,
      primaryManagerId: null,
      secondaryManagerId: null,
      delegateMappingsOwned: [
        {
          delegateUserId: 'd1',
          delegateType: 'always',
          delegatesFrom: new Date('2026-01-01T00:00:00.000Z'),
          delegatesTo: null,
          isActive: false,
          delegateUser: { firstName: 'Sam', lastName: 'Delegate' },
        },
      ],
    });

    expect(details.delegateUserId).toBe('d1');
    expect(details.delegateIsActive).toBe(false);
  });
});

describe('ProfileService.changePassword', () => {
  const session = {
    user: { id: 'auth_vendor', email: 'vendor@acme.com', name: 'Vendor' },
  } as never;

  const tx = {
    authAccount: { update: jest.fn() },
    userProfile: { update: jest.fn() },
  };

  const db = {
    userProfile: { findFirst: jest.fn() },
    authAccount: { findFirst: jest.fn() },
    $transaction: jest.fn(async (fn: (t: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
  };

  let service: ProfileService;

  beforeEach(() => {
    jest.clearAllMocks();
    (verifyPassword as jest.Mock).mockResolvedValue(true);
    (hashPassword as jest.Mock).mockResolvedValue('hashed-new');
    service = new ProfileService(
      db as never,
      { notifyEnabled: jest.fn(), notifyDisabled: jest.fn() } as never,
      {} as never,
    );
    jest.spyOn(service, 'getProfile').mockResolvedValue({
      profile: { id: 'p1', mustChangePassword: false } as never,
      assignments: [],
      permissions: [],
      navigation: [],
      platformDefaults: {
        theme: 'system',
        language: 'en',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: 'HH:mm',
        websiteTitle: null,
        logoPreviewUrl: null,
        darkLogoPreviewUrl: null,
        primaryColor: '#4f46e5',
        secondaryColor: '#3200b4',
      },
      capacity: {
        storage: {
          total: 0,
          used: 0,
          available: 0,
          documents: 0,
          isStorageCapacityHave: true,
        },
        users: {
          total: 0,
          used: 0,
          available: 0,
          isUserCanAdd: true,
        },
      },
    });
    db.userProfile.findFirst.mockResolvedValue({
      id: 'p1',
      userMappings: [{ role: { code: 'vendor' } }],
    });
    db.authAccount.findFirst.mockResolvedValue({
      id: 'acct_1',
      password: 'hashed-old',
    });
  });

  const body = {
    currentPassword: 'vendor123',
    newPassword: 'Vendor1!',
    confirmPassword: 'Vendor1!',
  };

  it('updates hash and clears mustChangePassword', async () => {
    await service.changePassword(session, body);

    expect(verifyPassword).toHaveBeenCalledWith({
      hash: 'hashed-old',
      password: 'vendor123',
    });
    expect(hashPassword).toHaveBeenCalledWith('Vendor1!');
    expect(tx.authAccount.update).toHaveBeenCalledWith({
      where: { id: 'acct_1' },
      data: { password: 'hashed-new', updatedAt: expect.any(Date) },
    });
    expect(tx.userProfile.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { mustChangePassword: false, updatedAt: expect.any(Date) },
    });
    expect(service.getProfile).toHaveBeenCalledWith(session);
  });

  it('rejects when new password matches current', async () => {
    await expect(
      service.changePassword(session, {
        currentPassword: 'Vendor1!',
        newPassword: 'Vendor1!',
        confirmPassword: 'Vendor1!',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('rejects weak passwords', async () => {
    await expect(
      service.changePassword(session, {
        currentPassword: 'vendor123',
        newPassword: 'weakpass',
        confirmPassword: 'weakpass',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('rejects confirm mismatch', async () => {
    await expect(
      service.changePassword(session, {
        ...body,
        confirmPassword: 'Vendor2!',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('rejects non-vendor accounts', async () => {
    db.userProfile.findFirst.mockResolvedValue({
      id: 'p1',
      userMappings: [{ role: { code: 'admin' } }],
    });
    await expect(service.changePassword(session, body)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('rejects incorrect current password', async () => {
    (verifyPassword as jest.Mock).mockResolvedValue(false);
    await expect(service.changePassword(session, body)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
  });
});
