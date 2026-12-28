import {
  buildTenantFeaturesSaveRequest,
  type TenantFeaturesSaveRequest,
} from './features-save-request.js';
import type { TenantFeatureCatalog } from './feature-catalog.js';

function assert(cond: boolean, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const sample: TenantFeatureCatalog = {
  features: [
    {
      id: 'contracts',
      name: 'Contracts',
      description: 'Contract lifecycle',
      enabled: true,
      modules: [
        {
          id: 'contracts.core',
          name: 'Core',
          enabled: true,
          permissions: [
            { id: 'contracts.core.create', name: 'Create', enabled: true },
            { id: 'contracts.core.delete', name: 'Delete', enabled: false },
          ],
        },
      ],
    },
  ],
};

const body: TenantFeaturesSaveRequest = buildTenantFeaturesSaveRequest(
  'acme',
  sample,
);

assert(body.tenantSlug === 'acme', 'tenantSlug');
assert(body.features.length === 1, 'features length');
assert(body.features[0].code === 'contracts', 'feature code');
assert(
  body.features[0].modules[0].permissions[1].enabled === false,
  'perm off',
);
console.log('features-save-request ok', JSON.stringify(body));
