import type {
  ProposalClarificationDocument,
  ProposalClarificationItem,
} from '../api/proposals-clarifications-api.js';

export type ClarificationCategoryGroup = {
  categoryId: string;
  categoryName: string;
  documents: ProposalClarificationDocument[];
};

/** Unique categories that appear on clarification docs (vendor Q + proposal). */
export function accumulateClarificationCategories(
  vendorQuestions: ProposalClarificationItem[],
  proposalClarifications: ProposalClarificationItem[],
): ClarificationCategoryGroup[] {
  const byId = new Map<string, ClarificationCategoryGroup>();

  for (const item of [...vendorQuestions, ...proposalClarifications]) {
    for (const doc of item.documents ?? []) {
      const categoryId = doc.categoryId?.trim();
      if (!categoryId) continue;
      const existing = byId.get(categoryId);
      if (existing) {
        existing.documents.push(doc);
        continue;
      }
      byId.set(categoryId, {
        categoryId,
        categoryName: doc.categoryName?.trim() || categoryId,
        documents: [doc],
      });
    }
  }

  return [...byId.values()].sort((a, b) =>
    a.categoryName.localeCompare(b.categoryName, undefined, {
      sensitivity: 'base',
    }),
  );
}
