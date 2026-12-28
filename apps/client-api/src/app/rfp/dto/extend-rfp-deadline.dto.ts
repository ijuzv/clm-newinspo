export class ExtendRfpDeadlineRequestDto {
  submissionDeadline!: string;
}

export type ExtendRfpDeadlineResponseDto = {
  id: string;
  status: string;
  submissionDeadline: string;
  message: string;
};
