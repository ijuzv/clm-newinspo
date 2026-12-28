/**
 * Request body for `POST /form-submissions/presign-upload`.
 */
export class PresignUploadRequestDto {
  filename!: string;
  contentType!: string;
  /**
   * Submissions folder segment: field label or fixed `MSADocument`.
   */
  folder!: string;
  /** When true (MSA upload), only PDF is allowed. */
  pdfOnly?: boolean;
}
