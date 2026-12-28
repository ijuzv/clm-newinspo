import { Module } from '@nestjs/common';
import { PrismaService } from '@clm/client-database';
import { DelegateNotificationsModule } from '../delegate-notifications/delegate-notifications.module.js';
import { ProfileController } from './profile.controller.js';
import { ProfileService } from './profile.service.js';

@Module({
  imports: [DelegateNotificationsModule],
  controllers: [ProfileController],
  providers: [PrismaService, ProfileService],
})
export class ProfileModule {}
