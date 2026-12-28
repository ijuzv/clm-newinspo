export type TestAdminRow = {
  id: string;
  task: string;
  category: string;
  priority: string;
  status: string;
  createdAt: string;
  updatedAt: string;
};

export const TEST_ADMIN_FIXTURE: TestAdminRow[] = [
  {
    id: 'tadm_seed001',
    task: 'Onboard acme tenant in ap-southeast-2',
    category: 'client',
    priority: 'high',
    status: 'open',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'tadm_seed002',
    task: 'Deploy dev-apsoutheast2-acme-clm stack',
    category: 'stack',
    priority: 'high',
    status: 'in_progress',
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  },
  {
    id: 'tadm_seed003',
    task: 'Enable beta feature flags for globex',
    category: 'flag',
    priority: 'normal',
    status: 'open',
    createdAt: '2026-01-03T00:00:00.000Z',
    updatedAt: '2026-01-03T00:00:00.000Z',
  },
  {
    id: 'tadm_seed004',
    task: 'Sync metadata schema for client-web',
    category: 'metadata',
    priority: 'low',
    status: 'done',
    createdAt: '2026-01-04T00:00:00.000Z',
    updatedAt: '2026-01-04T00:00:00.000Z',
  },
  {
    id: 'tadm_seed005',
    task: 'Review prod admin DB backup policy',
    category: 'ops',
    priority: 'normal',
    status: 'open',
    createdAt: '2026-01-05T00:00:00.000Z',
    updatedAt: '2026-01-05T00:00:00.000Z',
  },
];
