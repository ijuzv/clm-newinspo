export type ClarificationDirectionKey =
  | 'vendor_to_owner'
  | 'owner_to_vendor'
  | 'evaluator_to_vendor';

export function isVendorSenderType(senderType: string): boolean {
  return senderType.toUpperCase() === 'VENDOR';
}

export function isOpenClarificationStatus(status: string): boolean {
  const key = status.toUpperCase();
  return key === 'OPEN' || key === 'PENDING_RESPONSE';
}

/** Minimal slate border for clarification cards (no status left stripe). */
export function clarificationCardToneClass(_status: string): string {
  return 'border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-950/20';
}

/** First message is the question; first reply from the other party is the response. */
export function splitClarificationMessages<
  T extends { senderType: string },
>(messages: T[] | undefined): { question: T | undefined; response: T | null } {
  const list = messages ?? [];
  const question = list[0];
  if (!question) return { question: undefined, response: null };
  const askedByVendor = isVendorSenderType(question.senderType);
  const response =
    list.find(
      (m, i) => i > 0 && isVendorSenderType(m.senderType) !== askedByVendor,
    ) ?? null;
  return { question, response };
}

export function clarificationDirection(
  firstSenderType: string | undefined,
): ClarificationDirectionKey {
  const key = (firstSenderType ?? '').toUpperCase();
  if (key === 'VENDOR') return 'vendor_to_owner';
  if (key === 'APPROVER') return 'evaluator_to_vendor';
  return 'owner_to_vendor';
}

/** Map stored document direction to the message sender side. */
export function documentMatchesSender(
  direction: string | null | undefined,
  senderType: string,
): boolean {
  const d = (direction ?? '').toLowerCase();
  const vendor = isVendorSenderType(senderType);
  if (d === 'vendor_to_requestor' || d === 'vendor_to_evaluator') return vendor;
  if (d === 'requestor_to_vendor' || d === 'evaluator_to_vendor') return !vendor;
  return false;
}

/**
 * Documents for a message bubble. All docs for a sender side attach to the
 * first message of that side (API has direction, not messageId).
 * Docs with missing/unknown direction attach to the first message only.
 */
export function documentsForMessageIndex<T extends { direction?: string | null }>(
  documents: T[] | undefined,
  messages: { senderType: string }[],
  index: number,
): T[] {
  const list = documents ?? [];
  const msg = messages[index];
  if (!msg || !list.length) return [];

  const matchedByDirection = list.filter((d) =>
    documentMatchesSender(d.direction, msg.senderType),
  );
  const firstOfSide = messages.findIndex(
    (m) => isVendorSenderType(m.senderType) === isVendorSenderType(msg.senderType),
  );
  if (matchedByDirection.length) {
    return firstOfSide === index ? matchedByDirection : [];
  }

  // No direction metadata — show everything on the opening message.
  if (index !== 0) return [];
  const anyMatched = list.some((d) =>
    messages.some((m) => documentMatchesSender(d.direction, m.senderType)),
  );
  return anyMatched ? [] : list;
}

export function unassignedClarificationDocuments<
  T extends { direction?: string | null },
>(documents: T[] | undefined, messages: { senderType: string }[]): T[] {
  const list = documents ?? [];
  if (!messages.length) return list;
  return list.filter(
    (d) => !messages.some((m) => documentMatchesSender(d.direction, m.senderType)),
  );
}
