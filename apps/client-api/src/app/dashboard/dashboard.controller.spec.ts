import { Test } from '@nestjs/testing';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';

jest.mock('@thallesp/nestjs-better-auth', () => ({
  Session: () => () => undefined,
}));

jest.mock('../common/permissions.guard.js', () => ({
  PermissionsGuard: jest.fn().mockImplementation(() => ({
    canActivate: () => true,
  })),
}));

describe('DashboardController', () => {
  let controller: DashboardController;
  const service = {
    getOverview: jest.fn(),
    getSummary: jest.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [DashboardController],
      providers: [{ provide: DashboardService, useValue: service }],
    }).compile();

    controller = module.get(DashboardController);
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('delegates overview with days query', async () => {
    const overview = { rangeDays: 30, kpis: {} };
    service.getOverview.mockResolvedValue(overview);
    const session = { user: { email: 'a@b.com' } } as never;
    await expect(controller.getOverview(session, '90')).resolves.toEqual(
      overview,
    );
    expect(service.getOverview).toHaveBeenCalledWith(session, '90');
  });

  it('delegates summary with session', async () => {
    const summary = {
      contracts_lifecycle: [],
      repository: [],
      rfp_management: [],
      proposal_management: [],
    };
    const session = { user: { email: 'a@b.com' } } as never;
    service.getSummary.mockResolvedValue(summary);
    await expect(controller.getSummary(session)).resolves.toEqual(summary);
    expect(service.getSummary).toHaveBeenCalledWith(session);
  });
});
