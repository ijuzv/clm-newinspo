export type GuideCopyRow = {
  id: string;
  status: string;
  isActive: boolean;
};

/** Published, active collections are the only rows copied to a tenant. */
export function collectionsToCopy<T extends GuideCopyRow>(rows: T[]): T[] {
  return rows.filter((row) => row.isActive && row.status === 'published');
}

/** Tenant rows missing from the published set are deactivated. */
export function idsToDeactivate(
  existingIds: string[],
  copyIds: string[],
): string[] {
  const keep = new Set(copyIds);
  return existingIds.filter((id) => !keep.has(id));
}

export type ArticleContent = {
  title: string;
  summary: string | null;
  moduleCode?: string | null;
  blocks: { blockType: string; sortOrder: number; body: string | null; config: unknown }[];
};

/** Key-sorted JSON so jsonb key order and undefined fields never count as an edit. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

function contentOf(article: ArticleContent) {
  return {
    title: article.title,
    summary: article.summary ?? null,
    moduleCode: article.moduleCode ?? null,
    blocks: [...article.blocks]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((block) => ({
        blockType: block.blockType,
        body: block.body ?? null,
        config: block.config ?? {},
      })),
  };
}

export type CollectionContent = {
  title: string;
  description: string | null;
  sortOrder: number;
};

/** Title or description edits bump the collection version; sort order alone does not. */
export function collectionVersionChanged(
  before: CollectionContent,
  after: CollectionContent,
): boolean {
  return before.title !== after.title || (before.description ?? null) !== (after.description ?? null);
}

/** Anything tenants can see: version-worthy edits plus ordering. */
export function collectionChanged(before: CollectionContent, after: CollectionContent): boolean {
  return collectionVersionChanged(before, after) || before.sortOrder !== after.sortOrder;
}

/** A new article starts at version 1; an existing one bumps only when its content differs. */
export function articleChanged(before: ArticleContent | null, after: ArticleContent): boolean {
  if (!before) return false;
  return canonical(contentOf(before)) !== canonical(contentOf(after));
}
