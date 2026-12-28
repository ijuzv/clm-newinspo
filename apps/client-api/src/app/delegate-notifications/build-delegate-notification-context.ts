export function buildDelegateNotificationContext(input: {
  ownerName: string | null;
  delegateName: string | null;
  delegateFrom?: string | null;
  delegateTo?: string | null;
  disabledDate?: string | null;
}): Record<string, unknown> {
  return {
    actual_user_name: input.ownerName ?? '',
    delegate_user_name: input.delegateName ?? '',
    start_date: input.delegateFrom ?? '',
    end_date: input.delegateTo ?? '',
    disabled_date: input.disabledDate ?? '',
  };
}
