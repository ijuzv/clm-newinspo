export type VendorStatus = 'active' | 'inactive';

/** Empty until an admin approves or rejects the signed NDA. */
export type NdaVerification = 'Approved' | 'Rejected' | null;

export function isNdaApproved(
  verified: string | null | undefined,
): boolean {
  return verified === 'Approved';
}

export type VendorListItem = {
  id: string;
  organisationCode: string;
  organisationName: string;
  contactPersonName: string | null;
  primaryContactName?: string | null;
  email: string | null;
  primaryEmail?: string | null;
  phone: string | null;
  countryId: string | null;
  countryName: string | null;
  organisationType: string | null;
  industry: string | null;
  status: VendorStatus;
  verified: NdaVerification;
  updatedAt: string;
};

export type VendorDetail = {
  id: string;
  organisationCode: string;
  organisationName: string;
  legalName: string | null;
  tradeName: string | null;
  organisationType: string | null;
  categories: Array<{ id: string; name: string }>;
  industry: string | null;
  description: string | null;
  logoId: string | null;
  logoUrl: string | null;
  fileAttachmentId: string | null;
  /** Upload time of the current signed NDA. Null when none is stored. */
  ndaUploadedAt: string | null;
  verified: NdaVerification;
  rejectComments: string | null;
  email: string | null;
  primaryEmail?: string | null;
  phone: string | null;
  contactPersonName: string | null;
  primaryContactName?: string | null;
  secondaryContactName?: string | null;
  secondaryEmail?: string | null;
  ownRecord?: boolean;
  alternatePhone: string | null;
  fax: string | null;
  websiteUrl: string | null;
  linkedinUrl: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  landmark: string | null;
  zipCode: string | null;
  countryId: string | null;
  countryName: string | null;
  stateId: string | null;
  stateName: string | null;
  cityId: string | null;
  cityName: string | null;
  status: VendorStatus;
  createdAt: string;
  updatedAt: string;
};

export type VendorListParams = {
  page?: number;
  pageSize?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: string;
  status?: string;
  countryId?: string;
  organisationType?: string;
  industry?: string;
  /** Limit search to organisation identity fields, excluding contact details. */
  searchMode?: 'ui' | 'ai';
};

export type VendorLogoUpload = {
  fileKey: string;
  originalFileName?: string | null;
  contentType?: string | null;
  sizeBytes?: number | null;
};

export type VendorWriteBody = {
  organisationName: string;
  legalName?: string | null;
  tradeName?: string | null;
  categoryIds?: string[];
  industry?: string | null;
  description?: string | null;
  /** Set to upload meta to replace; null to clear; omit to leave unchanged. */
  logo?: VendorLogoUpload | null;
  email?: string | null;
  primaryEmail?: string | null;
  phone?: string | null;
  contactPersonName?: string | null;
  primaryContactName?: string | null;
  secondaryContactName?: string | null;
  secondaryEmail?: string | null;
  alternatePhone?: string | null;
  fax?: string | null;
  websiteUrl?: string | null;
  linkedinUrl?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  landmark?: string | null;
  zipCode?: string | null;
  countryId?: string | null;
  stateId?: string | null;
  cityId?: string | null;
  status?: VendorStatus;
};

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  ownVendorOnly?: boolean;
};

export type MutationStatusResponse = {
  success: boolean;
  message: string;
  id?: string;
};

export type OrganisationNda = {
  id: string;
  fileAttachmentId: string;
  originalFileName: string | null;
  fileType: string | null;
  downloadUrl: string | null;
  previewUrl: string | null;
  createdAt: string;
};

export type OrganisationNdaUploadBody = {
  fileKey: string;
  originalFileName?: string | null;
  fileType?: string | null;
  sizeInBytes?: number | null;
};

export type VendorNda = {
  organisationId: string;
  fileAttachmentId: string;
  originalFileName: string | null;
  fileType: string | null;
  downloadUrl: string | null;
  previewUrl: string | null;
  verified: NdaVerification;
};
