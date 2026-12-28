import {
  VENDOR_NOTIFICATION_TEMPLATE_CODE,
  type VendorNotificationTemplateCode,
} from '../workflow-notifications/template-codes.js';

/** Which vendor mail to send after a tenant admin NDA upload. Null skips the send. */
export function organisationNdaNotifyCode(input: {
  hadPriorNda: boolean;
  activeVendorCount: number;
}): VendorNotificationTemplateCode | null {
  if (input.activeVendorCount <= 0) return null;
  return input.hadPriorNda
    ? VENDOR_NOTIFICATION_TEMPLATE_CODE.ORGANISATION_NDA_UPDATED
    : VENDOR_NOTIFICATION_TEMPLATE_CODE.ORGANISATION_NDA_UPLOADED;
}

/** Tenant admin is notified only on the vendor's first signed NDA. */
export function shouldNotifyVendorNdaUpload(hadSignedNda: boolean): boolean {
  return !hadSignedNda;
}
