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

export type ProfileAssignment = {
  mappingId: string;
  roleId: string;
  roleCode: string;
  roleName: string;
  effectiveFrom: string;
  effectiveTo: string | null;
};

export type ProfileDetails = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  isActive: boolean;
};

export type ProfileResponse = {
  profile: ProfileDetails;
  assignments: ProfileAssignment[];
  permissions: string[];
  navigation: ProfileNavFeature[];
};

export type UpdateProfileRequest = {
  firstName?: string;
  lastName?: string;
  phone?: string | null;
  avatarUrl?: string | null;
};
