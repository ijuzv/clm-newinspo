import { Module } from '@nestjs/common';
import { ContractFinanceModule } from './contract-finance/contract-finance.module.js';
import { RepositoryModule } from './repository/repository.module.js';

@Module({
  imports: [ContractFinanceModule, RepositoryModule],
  exports: [RepositoryModule],
})
export class ContractManagementModule {}
