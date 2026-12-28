export type VendorStatus = 'active' | 'inactive';

export type VendorLogoUploadDto = {
  fileKey: string;
  originalFileName?: string | null;
  contentType?: string | null;
  sizeBytes?: number | null;
};

export type CreateVendorDto = {
  organisationName: string;
  /** Required on create — A–Z, max 10 (validated in service). */
  organisationCode: string;
  legalName?: string | null;
  tradeName?: string | null;
  categoryIds?: string[];
  industry?: string | null;
  description?: string | null;
  /** Set to upload meta to replace; null to clear; omit to leave unchanged. */
  logo?: VendorLogoUploadDto | null;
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

export type UpdateVendorDto = Partial<CreateVendorDto>;
