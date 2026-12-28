export type ProfileNavModuleResponseDto = {
  id: string;
  name: string;
  code: string;
  pageUrl: string | null;
  logoUrl: string | null;
};

export type ProfileNavFeatureResponseDto = {
  id: string;
  name: string;
  code: string;
  modules: ProfileNavModuleResponseDto[];
};

export type ProfileAssignmentDto = {
  mappingId: string;
  roleId: string;
  roleCode: string;
  roleName: string;
  effectiveFrom: string;
  effectiveTo: string | null;
};

export type ProfileDetailsDto = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  isActive: boolean;
};

export type ProfileResponseDto = {
  profile: ProfileDetailsDto;
  assignments: ProfileAssignmentDto[];
  permissions: string[];
  navigation: ProfileNavFeatureResponseDto[];
};

export type UpdateProfileDto = {
  firstName?: string;
  lastName?: string;
  phone?: string | null;
  avatarUrl?: string | null;
};
