import type { SearchHit, SearchHitKind } from './global-search-hits.js';

export type SearchSection = {
  kind: SearchHitKind;
  title: string;
  hits: SearchHit[];
};

const SECTION_ORDER: SearchHitKind[] = [
  'contract',
  'rfp',
  'proposal',
  'vendor',
  'user',
  'page',
];

/** Group flat hits into labeled sections (contracts → rfps → proposals → …). */
export function groupSearchHits(
  hits: SearchHit[],
  titles: Partial<Record<SearchHitKind, string>>,
): SearchSection[] {
  const byKind = new Map<SearchHitKind, SearchHit[]>();
  for (const hit of hits) {
    const list = byKind.get(hit.kind) ?? [];
    list.push(hit);
    byKind.set(hit.kind, list);
  }

  return SECTION_ORDER.flatMap((kind) => {
    const sectionHits = byKind.get(kind);
    if (!sectionHits?.length) return [];
    return [
      {
        kind,
        title: titles[kind] ?? kind,
        hits: sectionHits,
      },
    ];
  });
}
