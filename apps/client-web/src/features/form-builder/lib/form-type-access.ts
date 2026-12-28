import { MODULE_PREFIX_PERMISSIONS } from '../../configurations/config-access.js';
import {
  CONTRACT_FORM_TYPE,
  EVALUATION_FORM_TYPE,
  normalizeFormType,
  PROPOSALS_FORM_TYPE,
  RFP_FORM_TYPE,
} from './form-catalog.js';

/** Gated form type codes → module page permissions (reuse config map). */
const FORM_TYPE_PERMISSIONS: Record<string, readonly string[]> = {
  [RFP_FORM_TYPE]: MODULE_PREFIX_PERMISSIONS.rfp,
  [PROPOSALS_FORM_TYPE]: MODULE_PREFIX_PERMISSIONS.proposals,
  [EVALUATION_FORM_TYPE]: MODULE_PREFIX_PERMISSIONS.evaluation,
  [CONTRACT_FORM_TYPE]: MODULE_PREFIX_PERMISSIONS.formsubmissions,
};

/** Ungated types (general, hr, …) always allowed; gated types need canAll(codes). */
export function canSelectFormType(
  formTypeCode: string,
  canAll: (codes: readonly string[]) => boolean,
): boolean {
  const codes =
    FORM_TYPE_PERMISSIONS[normalizeFormType(formTypeCode).toLowerCase()];
  if (!codes) return true;
  return canAll(codes);
}
