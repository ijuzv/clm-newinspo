import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import type {
  ChangePasswordDto,
  PresignProfileUploadDto,
  PresignProfileUploadResponseDto,
  ProfileResponseDto,
  UpdateProfileDto,
} from './dto/index.js';
import { ProfileService } from './profile.service.js';

/**
 * Signed-in user profile REST endpoints.
 *
 * Global API prefix is `api`, so routes are under `/api/profile`.
 * Authentication is required (Better Auth global guard).
 */
@Controller('profile')
export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  /**
   * Loads the current user's profile, assignments, permissions, and nav tree.
   *
   * @route GET `/api/profile`
   */
  @Get()
  get(@Session() session: UserSession): Promise<ProfileResponseDto> {
    return this.profile.getProfile(session);
  }

  /**
   * Presign a PUT URL for uploading the signed-in user's avatar.
   *
   * @route POST `/api/profile/presign-upload`
   */
  @Post('presign-upload')
  presignUpload(
    @Body() body: PresignProfileUploadDto,
  ): Promise<PresignProfileUploadResponseDto> {
    return this.profile.presignUpload(body);
  }

  /**
   * Vendor-only password change. Clears `mustChangePassword` after success.
   *
   * @route POST `/api/profile/change-password`
   */
  @Post('change-password')
  changePassword(
    @Session() session: UserSession,
    @Body() body: ChangePasswordDto,
  ): Promise<ProfileResponseDto> {
    return this.profile.changePassword(session, body);
  }

  /**
   * Updates the current user's editable profile fields (identity + delegation).
   *
   * @route PATCH `/api/profile`
   */
  @Patch()
  update(
    @Session() session: UserSession,
    @Body() body: UpdateProfileDto,
  ): Promise<ProfileResponseDto> {
    return this.profile.updateProfile(session, body);
  }
}
