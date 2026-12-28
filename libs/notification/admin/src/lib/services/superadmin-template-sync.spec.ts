import { SuperAdminTemplateSyncService } from './superadmin-template-sync.service.js';

describe('SuperAdminTemplateSyncService', () => {
  let service: SuperAdminTemplateSyncService;

  beforeEach(() => {
    service = new SuperAdminTemplateSyncService();
  });

  it('should create default system template (isDefault = true) in target tenant DB transaction', async () => {
    const mockTx = {
      notificationTemplateTypes: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'type_101', code: 'contract.submitted' }),
      },
      notificationTemplates: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'tmpl_101', isDefault: true }),
      },
    };

    const mockPrisma = {
      $transaction: jest.fn().mockImplementation((cb) => cb(mockTx)),
    };

    const result = await service.pushDefaultTemplateToTenant(mockPrisma, {
      dbName: 'tenant_acme_db',
      eventCode: 'contract.submitted',
      template: {
        name: 'Contract Submitted Notification',
        subject: 'Contract {{name}} Submitted',
        body: 'Contract {{name}} has been submitted by {{user}}.',
        actionLabel: 'View Contract',
        actionUrlPattern: '/contracts/{{id}}',
      },
    });

    expect(result.success).toBe(true);
    expect(result.actionTaken).toBe('created');
    expect(result.templateId).toBe('tmpl_101');
    expect(mockTx.notificationTemplates.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        isDefault: true,
        eventCode: 'contract.submitted',
        actionLabel: 'View Contract',
      }),
    });
  });

  it('should update existing system default template without affecting custom overrides', async () => {
    const mockTx = {
      notificationTemplateTypes: {
        findUnique: jest.fn().mockResolvedValue({ id: 'type_101', code: 'contract.submitted' }),
      },
      notificationTemplates: {
        findFirst: jest.fn().mockResolvedValue({ id: 'existing_default_id', isDefault: true }),
        update: jest.fn().mockResolvedValue({ id: 'existing_default_id', isDefault: true }),
      },
    };

    const mockPrisma = {
      $transaction: jest.fn().mockImplementation((cb) => cb(mockTx)),
    };

    const result = await service.pushDefaultTemplateToTenant(mockPrisma, {
      dbName: 'tenant_beta_db',
      eventCode: 'contract.submitted',
      template: {
        name: 'Contract Submitted Updated',
        subject: 'Updated Subject {{name}}',
        body: 'Updated body content.',
      },
      forceOverwriteDefaults: true,
    });

    expect(result.success).toBe(true);
    expect(result.actionTaken).toBe('updated');
    expect(mockTx.notificationTemplates.update).toHaveBeenCalledWith({
      where: { id: 'existing_default_id' },
      data: expect.objectContaining({
        subject: 'Updated Subject {{name}}',
      }),
    });
  });
});
