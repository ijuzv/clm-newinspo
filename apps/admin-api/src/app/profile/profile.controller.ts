import { Body, Controller, Get, Patch } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ProfileService } from './profile.service.js';
import type { UpdateProfileDto } from './profile.dto.js';

@Controller('profile')
export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  @Get()
  getProfile(@Session() session: UserSession) {
    return this.profile.getProfile(session);
  }

  @Patch()
  updateProfile(
    @Session() session: UserSession,
    @Body() body: UpdateProfileDto,
  ) {
    return this.profile.updateProfile(session, body);
  }
}
