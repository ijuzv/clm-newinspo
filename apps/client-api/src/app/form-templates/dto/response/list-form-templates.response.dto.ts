import type {
  FormSchemaDto,
  FormTemplateStatus,
} from '../request/save-form-template.request.dto.js';

export class ListFormTemplateItemResponseDto {
  id!: string;
  title!: string;
  description!: string | null;
  status!: FormTemplateStatus | string;
  form_type!: string;
  schema!: FormSchemaDto;
  created_at!: string;
  updated_at!: string;
  owner_id!: string | null;
  /** Display name from creator userProfiles (first + last). */
  created_by_name!: string | null;
  form_code!: string;
  version!: number;
  /** Mapped published workflow setup id, if any. */
  workflow_id!: string | null;
  /** Mapped published workflow setup name, if any. */
  workflow_name!: string | null;
  /** Mapped workflow last updated (proxy for mapped date). */
  workflow_mapped_at!: string | null;
}

export class ListFormTemplatesResponseDto {
  data!: ListFormTemplateItemResponseDto[];
  total!: number;
  page!: number;
  limit!: number;
}
