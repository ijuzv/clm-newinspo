import type {
  FormSchemaDto,
  FormTemplateStatus,
} from '../request/save-form-template.request.dto.js';

/** Full form detail for submit/preview (GET /api/form-templates/:id). Reuses FormSchemaDto. */
export class GetFormTemplateResponseDto {
  id!: string;
  title!: string;
  description!: string | null;
  status!: FormTemplateStatus | string;
  form_type!: string;
  schema!: FormSchemaDto;
  created_at!: string;
  owner_id!: string | null;
  form_code!: string;
  version!: number;
  approver_id!: string | null;
}
