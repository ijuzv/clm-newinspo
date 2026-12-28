import { createHash } from 'node:crypto';

export type GuideChunkDraft = {
  blockId: string;
  chunkIndex: number;
  chunkKind: 'richtext' | 'callout' | 'image_description';
  content: string;
  contentHash: string;
};

export function stripGuideHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildGuideChunkDrafts(
  blocks: Array<{
    id: string;
    blockType: string;
    sortOrder: number;
    body: string | null;
    config: unknown;
  }>,
): GuideChunkDraft[] {
  const ordered = [...blocks].sort((a, b) => a.sortOrder - b.sortOrder);
  const drafts: GuideChunkDraft[] = [];
  let index = 0;
  for (const block of ordered) {
    let kind: GuideChunkDraft['chunkKind'] | null = null;
    let raw = '';
    if (block.blockType === 'richtext' || block.blockType === 'callout') {
      kind = block.blockType;
      raw = block.body ?? '';
    } else if (block.blockType === 'image') {
      const config = block.config as { description?: unknown } | null;
      const description =
        typeof config?.description === 'string' ? config.description : '';
      if (!description.trim()) continue;
      kind = 'image_description';
      raw = description;
    } else {
      continue;
    }
    const content =
      kind === 'image_description' ? raw.trim() : stripGuideHtml(raw);
    if (!content) continue;
    drafts.push({
      blockId: block.id,
      chunkIndex: index,
      chunkKind: kind,
      content,
      contentHash: createHash('sha256').update(content).digest('hex'),
    });
    index += 1;
  }
  return drafts;
}
