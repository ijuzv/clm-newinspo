export type FormTemplateStatus = 'draft' | 'submitted' | 'published';

export type FormTemplateListStatus = FormTemplateStatus | 'inactive' | 'working';

export type SaveFormTemplateBody = {
  title: string;
  description?: string | null;
  schema: {
    fields: unknown[];
    settings: unknown;
    formType?: string;
  };
  approver_id?: string | null;
  form_type: string;
  status: FormTemplateStatus;
};

export type SaveFormTemplateResult = {
  id: string;
  formCode: string;
  title: string;
  status: FormTemplateStatus;
  version: number;
  formTypeId: string;
  formTypeCode: string;
  message: string;
};

export type FormTemplateListItem = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  form_type: string;
  form_code: string;
  version: number;
  created_at: string;
  updated_at?: string;
  owner_id: string;
  created_by_name?: string | null;
  /** Mapped published workflow setup id, if any. */
  workflow_id?: string | null;
  /** Mapped published workflow setup name, if any. */
  workflow_name?: string | null;
  /** Mapped workflow last updated (proxy for mapped date). */
  workflow_mapped_at?: string | null;
};

export type GetFormTemplateResult = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  form_type: string;
  schema: unknown;
  created_at: string;
  owner_id: string | null;
  form_code: string;
  version: number;
  approver_id: string | null;
};
