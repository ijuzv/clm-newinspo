import { Module } from '@nestjs/common';
import { ProfileController } from './profile.controller.js';
import { ProfileService } from './profile.service.js';

@Module({
  controllers: [ProfileController],
  // AdminPrismaService comes from global PermissionsModule
  providers: [ProfileService],
  exports: [ProfileService],
})
export class ProfileModule {}
