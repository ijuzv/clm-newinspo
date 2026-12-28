export const INVITE_RFP_VENDORS_TYPE = {
  CONTINUE: 'continue',
  EXTEND_AND_INVITE: 'extend_and_invite',
} as const;

export type InviteRfpVendorsType =
  (typeof INVITE_RFP_VENDORS_TYPE)[keyof typeof INVITE_RFP_VENDORS_TYPE];

export class InviteRfpVendorsRequestDto {
  type!: InviteRfpVendorsType;
  submissionDeadline?: string;
}

export type InviteRfpVendorsResponseDto = {
  id: string;
  status: string;
  submissionDeadline: string | null;
  invitationsMovedToInvited: number;
  inviteEmailsSent: number;
  message: string;
};
