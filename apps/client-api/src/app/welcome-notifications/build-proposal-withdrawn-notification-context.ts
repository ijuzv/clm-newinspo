/** Placeholders for DB template code `proposal_withdrawn`. */
export function buildProposalWithdrawnNotificationContext(input: {
  recipientName: string;
  vendorName: string;
  rfpName: string;
  rfpNumber: string | null;
  withdrawReason: string;
}): Record<string, unknown> {
  const rfpLabel =
    input.rfpNumber?.trim() || input.rfpName.trim() || 'RFP';
  return {
    recipient_name: input.recipientName.trim(),
    vendor_name: input.vendorName.trim(),
    rfp_name: input.rfpName.trim(),
    rfp_number: input.rfpNumber?.trim() ?? '',
    rfp_label: rfpLabel,
    withdraw_reason: input.withdrawReason.trim(),
  };
}
