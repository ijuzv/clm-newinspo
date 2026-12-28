import type { GetRfpFormDetailResult } from '../api/rfp-form-api.js';

function isEmpty(value: unknown): boolean {
  return value == null || value === '';
}

function setIfMissing(
  payload: Record<string, unknown>,
  key: string,
  value: unknown,
): void {
  if (!isEmpty(payload[key])) return;
  if (isEmpty(value)) return;
  payload[key] = value;
}

/** GET /rfp/:id/detail returns `details` + typed sections, not flat `payload`. */
export function buildPayloadFromRfpDetail(
  detail: GetRfpFormDetailResult,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};

  for (const row of detail.details) {
    if (row.fieldKey) payload[row.fieldKey] = row.value;
  }

  const s = detail.summary;
  setIfMissing(payload, 'rfp_name', s.rfpName);
  setIfMissing(payload, 'rfp_category', s.rfpCategory);
  setIfMissing(payload, 'rfp_type', s.rfpType);
  setIfMissing(payload, 'rfp_priority', s.priority);
  setIfMissing(payload, 'description', s.description);
  setIfMissing(payload, 'department', s.department);
  setIfMissing(payload, 'budget_type', s.budgetType);
  setIfMissing(payload, 'maximum_budget', s.maximumBudget);
  setIfMissing(payload, 'currency', s.currency);
  setIfMissing(payload, 'requestor_name', s.requesterName);
  setIfMissing(payload, 'requestor_email', s.requesterEmail);
  if (payload.payment_includes_tax == null && s.taxIncluded != null) {
    payload.payment_includes_tax = s.taxIncluded ? 'yes' : 'no';
  }
  if (
    payload.include_evaluation_criteria == null &&
    s.isEvaluationCriteriaEnabled != null
  ) {
    payload.include_evaluation_criteria = s.isEvaluationCriteriaEnabled
      ? 'true'
      : 'false';
  }

  const req = detail.requirements;
  setIfMissing(payload, 'scope_of_work', req.scopeOfWork);
  setIfMissing(payload, 'business_requirements', req.businessRequirements);
  setIfMissing(payload, 'expected_deliverables', req.expectedDeliverables);
  setIfMissing(payload, 'required_services', req.requiredServices);
  setIfMissing(payload, 'expected_outcomes', req.expectedOutcomes);

  const tl = detail.timeline;
  setIfMissing(payload, 'submission_start_date', tl.submissionStartDate);
  setIfMissing(payload, 'submission_deadline', tl.submissionDeadline);
  setIfMissing(payload, 'vendor_question_deadline', tl.evaluationStartDate);

  if (!payload.evaluation_criteria && detail.evaluationCriteria.length) {
    payload.evaluation_criteria = {
      rows: detail.evaluationCriteria.map((c) => ({
        id: c.id,
        criteria: c.criteria ?? '',
        description: c.description ?? '',
        weight: c.weight ?? '',
        score: c.score ?? '',
      })),
    };
  }

  if (!payload.vendor && detail.invitations.length) {
    payload.vendor = detail.invitations.map((i) => ({
      id: i.vendorId,
      code: i.code,
      name: i.name,
    }));
  }

  const byFieldKey = new Map<string, GetRfpFormDetailResult['attachments']>();
  for (const attachment of detail.attachments) {
    if (attachment.kind !== 'field' || !attachment.fieldKey) continue;
    const list = byFieldKey.get(attachment.fieldKey) ?? [];
    list.push(attachment);
    byFieldKey.set(attachment.fieldKey, list);
  }
  for (const [fieldKey, files] of byFieldKey) {
    if (!isEmpty(payload[fieldKey])) continue;
    payload[fieldKey] = files.map((a) => ({
      attachmentId: a.id,
      path: '',
      name: a.originalFileName ?? '',
      size: 0,
      type: '',
      downloadUrl: a.downloadUrl,
    }));
  }

  return payload;
}
