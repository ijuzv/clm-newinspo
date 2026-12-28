import type { FormTemplateStatus } from '../request/save-form-template.request.dto.js';

export class SaveFormTemplateResponseDto {
  id!: string;
  formCode!: string;
  title!: string;
  status!: FormTemplateStatus;
  version!: number;
  formTypeId!: string;
  formTypeCode!: string;
  message!: string;
}
