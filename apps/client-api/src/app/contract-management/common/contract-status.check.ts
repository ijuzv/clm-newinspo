import {
  CONTRACT_REPOSITORY_STATUS,
  isContractRepositoryStatus,
  isManualStatusTarget,
} from './contract-status.js';

console.assert(
  isContractRepositoryStatus(CONTRACT_REPOSITORY_STATUS.ACTIVE),
  'active is valid',
);
console.assert(
  isManualStatusTarget(CONTRACT_REPOSITORY_STATUS.SUSPENDED),
  'suspended is manual target',
);
console.assert(
  !isManualStatusTarget(CONTRACT_REPOSITORY_STATUS.EXPIRED),
  'expired is cron-only',
);
console.assert(
  isContractRepositoryStatus(CONTRACT_REPOSITORY_STATUS.AMENDED),
  'amended is valid',
);
