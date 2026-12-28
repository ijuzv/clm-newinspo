import type { NdaVerification } from '../nda-verification.js';
import type { VendorStatus } from './vendor-request.dto.js';

export type VendorListItemDto = {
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
  /** Vendor signed NDA review: empty, Approved, or Rejected. */
  verified: NdaVerification;
  createdAt: Date;
  updatedAt: Date;
};

export type VendorDetailDto = {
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
  /** Presigned download URL when logoId points at an active attachment. */
  logoUrl: string | null;
  /** Vendor signed NDA attachment id (null until vendor uploads, or after rejection). */
  fileAttachmentId: string | null;
  /** Upload time of the current signed NDA file. Null when no signed file is stored. */
  ndaUploadedAt: Date | null;
  verified: NdaVerification;
  /** Reason stored when an admin rejects the signed NDA. */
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
  createdAt: Date;
  updatedAt: Date;
};

export type VendorMutationResponseDto = {
  success: boolean;
  message: string;
  id?: string;
};
