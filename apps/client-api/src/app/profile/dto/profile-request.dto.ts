/**
 * Avatar file metadata for profile update.
 */
export interface UpdateProfileAvatarDto {
  fileKey: string;
  originalFileName?: string;
  contentType?: string;
  sizeBytes?: number;
}

/**
 * Request payload for updating the signed-in user's profile.
 * Only include fields that should change; omit unchanged fields.
 */
export interface UpdateProfileDto {
  firstName?: string;
  lastName?: string;
  phone?: string;
  /** Set null to clear the current avatar. */
  avatar?: UpdateProfileAvatarDto | null;
  /** Set null / empty to clear. */
  delegateUserId?: string | null;
  /** Required when `delegateUserId` is set. */
  delegateUserType?: 'always' | 'until' | null;
  /** YYYY-MM-DD — required when type is `until`. */
  delegateFrom?: string | null;
  /** YYYY-MM-DD — required when type is `until`. */
  delegateTo?: string | null;
  /**
   * Soft toggle: keep user/dates when false.
   * Defaults to true when omitted and a delegate user is set.
   */
  delegateIsActive?: boolean;
}

/**
 * Request body for `POST /profile/presign-upload`.
 */
export interface PresignProfileUploadDto {
  filename: string;
  contentType: string;
  purpose?: 'avatar' | 'document';
}

/**
 * Request body for `POST /profile/change-password`.
 */
export interface ChangePasswordDto {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}
