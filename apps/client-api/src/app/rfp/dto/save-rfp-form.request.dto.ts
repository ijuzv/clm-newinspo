export type SaveRfpFormAttachmentDto = {
  fileKey: string;
  fieldKey?: string;
  originalFileName?: string;
  contentType?: string;
  sizeBytes?: number;
};

export class SaveRfpFormRequestDto {
  formTemplateId!: string;
  payload!: Record<string, unknown>;
  attachments?: SaveRfpFormAttachmentDto[];
}
