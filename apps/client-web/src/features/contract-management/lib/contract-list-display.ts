import type { ListFormSubmissionItem } from '../../form-builder/api/form-submissions-api.js';

/** Human-readable contract code for list/table UI (`formSubmissionsCode`). */
export function contractSubmissionCode(
  item: Pick<ListFormSubmissionItem, 'formSubmissionsCode'>,
): string {
  return item.formSubmissionsCode?.trim() || '—';
}
