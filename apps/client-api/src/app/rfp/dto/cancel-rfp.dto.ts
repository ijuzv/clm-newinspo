export class CancelRfpRequestDto {
  type!: string;
  comments!: string;
  tabType!: string;
}

export type CancelRfpResponseDto = {
  id: string;
  status: string;
  message: string;
};
