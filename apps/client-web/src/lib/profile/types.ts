export type ProfileAssignment = {
  departmentId: string;
  departmentName: string;
  roleId: string;
  roleName: string;
  roleCode: string;
};

export type ProfileNavModule = {
  id: string;
  name: string;
  code: string;
  pageUrl: string | null;
  logoUrl: string | null;
};

export type ProfileNavFeature = {
  id: string;
  name: string;
  code: string;
  modules: ProfileNavModule[];
};

/** Mirrors API `ProfileDetailsResponseDto`. */
export type ProfileDetails = {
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
  avatarUrl?: string | null;
  userAccountType?: string | null;
  delegateUserId?: string | null;
  delegateUserName?: string | null;
  delegateUserType?: 'always' | 'until' | null;
  delegateFrom?: string | null;
  delegateTo?: string | null;
  delegateIsActive?: boolean;
  mustChangePassword?: boolean;
};

/** Mirrors API `ProfileResponseDto` (GET/PATCH `/profile`). */
export type ProfileResponse = {
  profile: ProfileDetails;
  assignments: ProfileAssignment[];
  permissions: string[];
  navigation: ProfileNavFeature[];
  platformDefaults?: {
    theme: 'light' | 'dark' | 'system';
    language: string;
    dateFormat?: string;
    timeFormat?: string;
    websiteTitle?: string | null;
    logoPreviewUrl?: string | null;
    darkLogoPreviewUrl?: string | null;
    primaryColor?: string;
    secondaryColor?: string;
  };
  capacity?: ProfileCapacity;
};

/** Mirrors API profile `capacity` block. */
export type ProfileCapacity = {
  storage: {
    /** Plan quota in GB. */
    total: number;
    /** Used storage in GB (3 decimal places). */
    used: number;
    available: number;
    documents: number;
    isStorageCapacityHave: boolean;
  };
  users: {
    total: number;
    used: number;
    available: number;
    isUserCanAdd: boolean;
  };
};

/** Mirrors API `UpdateProfileDto` (PATCH `/profile`). */
export type UpdateProfileRequest = {
  firstName?: string;
  lastName?: string;
  phone?: string;
  avatar?: {
    fileKey: string;
    originalFileName?: string;
    contentType?: string;
    sizeBytes?: number;
  } | null;
  delegateUserId?: string | null;
  delegateUserType?: 'always' | 'until' | null;
  delegateFrom?: string | null;
  delegateTo?: string | null;
  delegateIsActive?: boolean;
};
