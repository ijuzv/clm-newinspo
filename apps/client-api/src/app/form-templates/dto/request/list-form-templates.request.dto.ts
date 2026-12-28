export type FormTemplateListStatus =
  | 'draft'
  | 'submitted'
  | 'published'
  | 'inactive'
  | 'working';

export class ListFormTemplatesRequestDto {
  status?: FormTemplateListStatus;
  /** 1-based page; defaults to 1. */
  page?: number | string;
  /** Page size; defaults to 9, max 100. */
  limit?: number | string;
}
