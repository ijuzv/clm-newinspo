import type { FormField } from './form-types.js';

const FLAGS = {
  required: true,
  showInList: true,
  businessLogic: true,
  locked: true,
  labelPosition: 'top' as const,
};

/**
 * Evaluation form type seed — feedback richtext only (plus standard header).
 */
export function createDefaultEvaluationFields(): FormField[] {
  return [
    {
      id: 'evl-form-header',
      type: 'formheader',
      label: '',
      subtitle: '',
      metaText: '',
      imageUrl: '',
      darkImageUrl: '',
      colSpan: 2,
    },
    {
      id: 'evl-proposal-feedback',
      type: 'richtext',
      label: 'Proposal feedback',
      fieldKey: 'proposal_feedback',
      colSpan: 2,
      ...FLAGS,
    },
  ];
}

/** ponytail: guard seed shape — fails in DEV if defaults drift */
if ((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV) {
  const fields = createDefaultEvaluationFields();
  console.assert(
    fields.length === 2 &&
      fields[0]?.type === 'formheader' &&
      fields[0]?.locked !== true &&
      fields[1]?.id === 'evl-proposal-feedback' &&
      fields[1]?.type === 'richtext' &&
      fields[1]?.locked === true &&
      fields.every((f) => f.type !== 'evaluationCriteria'),
    'default evaluation fields drifted',
  );
}
