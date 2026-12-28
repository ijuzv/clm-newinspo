import type { FormBuilderInitial } from './form-builder-initial.js';
import {
  CONTRACT_FORM_TYPE,
  EVALUATION_FORM_TYPE,
  PROPOSALS_FORM_TYPE,
  RFP_FORM_TYPE,
} from './form-catalog.js';
import { createDefaultContractFields } from './default-contract-fields.js';
import { createDefaultEvaluationFields } from './default-evaluation-fields.js';
import { createDefaultProposalFields } from './default-proposal-fields.js';
import { createDefaultRfpFields } from './default-rfp-fields.js';
import { migrateToGridLayout } from './form-layout.js';
import { withPageSizeDefaults } from './form-page-sizes.js';
import { DEFAULT_SETTINGS } from './form-types.js';

/** New form / clear — contract type with the static default field set. */
export function createEmptyFormBuilder(): FormBuilderInitial {
  const settings = withPageSizeDefaults({
    ...DEFAULT_SETTINGS,
    layoutMode: 'grid',
    columnCount: 2,
  });
  return {
    formId: '',
    title: '',
    description: '',
    approverId: '',
    formType: CONTRACT_FORM_TYPE,
    status: 'submitted',
    fields: migrateToGridLayout(createDefaultContractFields(), settings),
    settings,
  };
}

/** New RFP form - static default RFP field set. */
export function createRfpFormBuilder(): FormBuilderInitial {
  const settings = withPageSizeDefaults({
    ...DEFAULT_SETTINGS,
    layoutMode: 'grid',
    columnCount: 2,
  });
  return {
    formId: '',
    title: '',
    description: '',
    approverId: '',
    formType: RFP_FORM_TYPE,
    status: 'submitted',
    fields: migrateToGridLayout(createDefaultRfpFields(), settings),
    settings,
  };
}

/** New Proposals form — static default proposal field set. */
export function createProposalsFormBuilder(): FormBuilderInitial {
  const settings = withPageSizeDefaults({
    ...DEFAULT_SETTINGS,
    layoutMode: 'grid',
    columnCount: 2,
  });
  return {
    formId: '',
    title: '',
    description: '',
    approverId: '',
    formType: PROPOSALS_FORM_TYPE,
    status: 'submitted',
    fields: migrateToGridLayout(createDefaultProposalFields(), settings),
    settings,
  };
}

/** New Evaluation form — static default evaluation field set. */
export function createEvaluationFormBuilder(): FormBuilderInitial {
  const settings = withPageSizeDefaults({
    ...DEFAULT_SETTINGS,
    layoutMode: 'grid',
    columnCount: 2,
  });
  return {
    formId: '',
    title: '',
    description: '',
    approverId: '',
    formType: EVALUATION_FORM_TYPE,
    status: 'submitted',
    fields: migrateToGridLayout(createDefaultEvaluationFields(), settings),
    settings,
  };
}
