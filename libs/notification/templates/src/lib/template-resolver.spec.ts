import { NotificationChannelType } from '@clm/notification-core';
import { TemplateResolverService, type ITemplateProvider } from './template-resolver.service.js';
import { registerTemplate } from './template-registry.js';

describe('TemplateResolverService (3-Tier Generic & Pluggable)', () => {
  let service: TemplateResolverService;

  beforeEach(() => {
    service = new TemplateResolverService();
    registerTemplate({
      key: 'tenant.contract.submitted',
      subject: 'Contract Submitted: {{contractName}}',
      title: 'Contract Submitted',
      body: 'Contract {{contractName}} was submitted by {{submitter}}.',
    });
  });

  it('should resolve from generic ITemplateProvider when available', async () => {
    const mockProvider: ITemplateProvider = {
      getTemplate: jest.fn().mockResolvedValue({
        eventCode: 'user.welcome',
        subject: 'Welcome to {{appName}}, {{userName}}!',
        body: 'Your workspace {{workspaceName}} is ready.',
        actionLabel: 'Get Started',
        actionUrlPattern: 'https://app.com/login',
        isDefault: true,
      }),
      getBranding: jest.fn().mockResolvedValue({
        companyName: 'Universal Microservice',
        logoUrl: 'https://cdn.app.com/logo.png',
      }),
    };

    const res = await service.resolveTemplate(
      'user.welcome',
      NotificationChannelType.EMAIL,
      { appName: 'CloudPlatform', userName: 'Alex', workspaceName: 'Production' },
      mockProvider,
    );

    expect(res.subject).toBe('Welcome to CloudPlatform, Alex!');
    expect(res.body).toBe('Your workspace Production is ready.');
    expect(res.html).toContain('Universal Microservice');
    expect(mockProvider.getTemplate).toHaveBeenCalledWith('user.welcome', expect.any(Object));
  });

  it('should resolve from Legacy DB Target when using findTemplate', async () => {
    const mockDbTarget = {
      findTemplate: jest.fn().mockResolvedValue({
        subject: 'Custom Subject for {{contractName}}',
        body: 'Custom body for {{contractName}}',
        actionLabel: 'View NDA',
        actionUrlPattern: '/contracts/{{contractId}}',
        isDefault: false,
      }),
    };

    const res = await service.resolveTemplate(
      'contract.submitted',
      NotificationChannelType.IN_APP,
      { contractName: 'Master Services Agreement.pdf', contractId: '123' },
      mockDbTarget,
    );

    expect(res.subject).toBe('Custom Subject for Master Services Agreement.pdf');
    expect(res.body).toBe('Custom body for Master Services Agreement.pdf');
    expect(mockDbTarget.findTemplate).toHaveBeenCalledWith('contract.submitted');
  });

  it('should fallback to Tier 3 (Codebase Catalog) when provider returns null', async () => {
    const mockDbTarget = {
      findTemplate: jest.fn().mockResolvedValue(null),
    };

    const res = await service.resolveTemplate(
      'tenant.contract.submitted',
      NotificationChannelType.IN_APP,
      { contractName: 'Vendor Agreement', submitter: 'Jane Doe' },
      mockDbTarget,
    );

    expect(res.subject).toBe('Contract Submitted: Vendor Agreement');
    expect(res.body).toBe('Contract Vendor Agreement was submitted by Jane Doe.');
  });
});
