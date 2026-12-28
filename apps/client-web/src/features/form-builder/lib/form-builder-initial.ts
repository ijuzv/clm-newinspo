import { resolveFormType, isProposalsFormType } from './form-catalog.js';
import { applyDefaultLockFlags } from './apply-default-lock-flags.js';
import { applyProposalFieldDefaults } from './default-proposal-fields.js';
import {
  defaultLabelPosition,
  parseSchema,
  type FormField,
  type FormSettings,
} from './form-types.js';

export interface FormBuilderInitial {
  formId: string;
  title: string;
  description: string;
  approverId: string;
  formType: string;
  status: string;
  fields: FormField[];
  settings: FormSettings;
}

/** Match New Form defaults when API omits labelPosition (or legacy floating). */
function normalizeField(field: FormField): FormField {
  const labelPosition =
    !field.labelPosition || field.labelPosition === 'floating'
      ? defaultLabelPosition(field.type)
      : field.labelPosition;

  const legacy = field as FormField & {
    showItems?: boolean;
    buisnessLogic?: boolean;
  };

  return {
    ...field,
    labelPosition,
    showInList: field.showInList ?? legacy.showItems,
    businessLogic: field.businessLogic ?? legacy.buisnessLogic,
  };
}

export function formToBuilderInitial(form: {
  id: string;
  title: string;
  description: string | null;
  approver_id: string | null;
  form_type?: string | null;
  status: string;
  schema: unknown;
}): FormBuilderInitial {
  const {
    fields,
    settings,
    formType: schemaFormType,
  } = parseSchema(form.schema);
  const formType = resolveFormType(
    form.schema,
    form.form_type ?? schemaFormType,
  );
  let nextFields = isProposalsFormType(formType)
    ? applyProposalFieldDefaults(fields)
    : fields;
  nextFields = applyDefaultLockFlags(nextFields, formType);
  return {
    formId: form.id,
    title: form.title,
    description: form.description ?? '',
    approverId: form.approver_id ?? '',
    formType,
    status: form.status,
    fields: nextFields.map(normalizeField),
    settings,
  };
}
