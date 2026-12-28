import type { OrganizationFeedbackBundle } from './vendor-sentiment.types.js';
import { toDisplayValue } from './field-response.js';

const OMIT_TYPES = new Set(['signature']);
const REDACT_TYPES = new Set(['email', 'phone']);

const DECORATIVE_TYPES = new Set([
  'section',
  'header',
  'formheader',
  'paragraph',
  'separator',
  'accordion',
  'stepper',
  'banner',
  'alert',
  'button',
  'formula',
  'total',
  'approver',
  'reviewer',
]);

/** Strip PII and decorative fields before any LLM call. */
export function redactBundleForLlm(
  bundle: OrganizationFeedbackBundle,
): OrganizationFeedbackBundle {
  return {
    meta: bundle.meta,
    vendors: bundle.vendors.map((vendor) => ({
      ...vendor,
      vendorContext: {
        vendorId: vendor.vendorContext.vendorId,
        vendorName: vendor.vendorContext.vendorName,
        contractId: vendor.vendorContext.contractId,
        contractReference: vendor.vendorContext.contractReference,
        expiryDate: vendor.vendorContext.expiryDate,
        daysUntilExpiry: vendor.vendorContext.daysUntilExpiry,
        contractValueRange: vendor.vendorContext.contractValueRange,
      },
      submissions: vendor.submissions.map((sub) => ({
        submissionId: sub.submissionId,
        submittedAt: sub.submittedAt,
        submitter: {
          submitterId: sub.submitter.submitterId,
          displayName: sub.submitter.displayName,
          jobTitle: sub.submitter.jobTitle,
          department: sub.submitter.department,
        },
        responses: sub.responses
          .filter(
            (r) => !DECORATIVE_TYPES.has(r.type) && !OMIT_TYPES.has(r.type),
          )
          .map((r) => {
            if (REDACT_TYPES.has(r.type)) {
              return {
                fieldKey: r.fieldKey,
                type: r.type,
                label: r.label,
                value: '[REDACTED]',
                displayValue: '[REDACTED]',
                redacted: true,
              };
            }
            if (r.type === 'file') {
              const meta = Array.isArray(r.value)
                ? (
                    r.value as { name?: string; size?: number; type?: string }[]
                  ).map((f) => ({ name: f.name, size: f.size, type: f.type }))
                : null;
              return {
                ...r,
                value: meta,
                displayValue: toDisplayValue(r.type, r.value),
              };
            }
            return { ...r, displayValue: toDisplayValue(r.type, r.value) };
          }),
      })),
    })),
  };
}
