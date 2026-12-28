import { pickLatestOrganisationNda } from './organisation-nda.js';

const older = { id: 'a', createdAt: new Date('2024-01-01T00:00:00Z') };
const newer = { id: 'b', createdAt: new Date('2024-06-01T00:00:00Z') };

console.assert(
  pickLatestOrganisationNda([]) === null,
  'empty → null',
);
console.assert(
  pickLatestOrganisationNda([older])?.id === 'a',
  'single row',
);
console.assert(
  pickLatestOrganisationNda([older, newer])?.id === 'b',
  'latest by createdAt',
);
console.assert(
  pickLatestOrganisationNda([newer, older])?.id === 'b',
  'order-independent',
);

console.log('organisation-nda.check.ts: ok');
