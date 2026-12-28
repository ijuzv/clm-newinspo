/**
 * Active department/role assignment on the signed-in profile.
 */
export interface ProfileAssignmentResponseDto {
  departmentId: string;
  departmentName: string;
  roleId: string;
  roleName: string;
  roleCode: string;
}

/**
 * Navigation module under a feature.
 */
export interface ProfileNavModuleResponseDto {
  id: string;
  name: string;
  code: string;
  pageUrl: string | null;
  logoUrl: string | null;
}

/**
 * Navigation feature with nested modules.
 */
export interface ProfileNavFeatureResponseDto {
  id: string;
  name: string;
  code: string;
  modules: ProfileNavModuleResponseDto[];
}

/**
 * Signed-in user profile details.
 */
export interface ProfileDetailsResponseDto {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  employeeId: string | null;
  phone: string | null;
  status: 'active' | 'inactive';
  primaryManagerId: string | null;
  secondaryManagerId: string | null;
  primaryManagerName: string | null;
  secondaryManagerName: string | null;
  /** Presigned download URL for the active avatar, when available. */
  avatarUrl: string | null;
  delegateUserId: string | null;
  delegateUserName: string | null;
  /** `always` | `until`, or null when unset. */
  delegateUserType: 'always' | 'until' | null;
  /** YYYY-MM-DD when type is `until`. */
  delegateFrom: string | null;
  /** YYYY-MM-DD when type is `until`. */
  delegateTo: string | null;
  /** Soft flag on `delegateUserMapping.isActive`; false when unset. */
  delegateIsActive: boolean;
  /** True until a vendor changes the provisioned password. */
  mustChangePassword: boolean;
  /** `internal` employee vs `external` vendor portal account. */
  userAccountType: 'internal' | 'external';
}

/**
 * Full profile envelope returned by GET/PATCH `/api/profile`.
 */
export interface ProfileResponseDto {
  profile: ProfileDetailsResponseDto;
  assignments: ProfileAssignmentResponseDto[];
  permissions: string[];
  navigation: ProfileNavFeatureResponseDto[];
  /** Tenant platform defaults (theme/language/date-time/branding fallbacks). */
  platformDefaults: {
    theme: 'light' | 'dark' | 'system';
    language: string;
    dateFormat: string;
    timeFormat: string;
    websiteTitle: string | null;
    logoPreviewUrl: string | null;
    darkLogoPreviewUrl: string | null;
    primaryColor: string;
    secondaryColor: string;
  };
  /** Plan seat + blob usage for dashboard / soft warnings. */
  capacity: ProfileCapacityResponseDto;
}

/** Tenant plan usage snapshot. */
export interface ProfileCapacityResponseDto {
  storage: {
    /** Plan quota in GB. */
    total: number;
    /** Used storage in GB (3 decimal places; 10 MB ≈ 0.01). */
    used: number;
    /** Remaining storage in GB (3 decimal places). */
    available: number;
    documents: number;
    isStorageCapacityHave: boolean;
  };
  users: {
    /** Plan seat quota. */
    total: number;
    /** Active internal seats used. */
    used: number;
    available: number;
    isUserCanAdd: boolean;
  };
}

/**
 * Response for `POST /profile/presign-upload`.
 */
export interface PresignProfileUploadResponseDto {
  uploadUrl: string;
  fileKey: string;
}
