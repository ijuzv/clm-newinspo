type StatBlock = { blockType: string; body?: string | null };

const MEDIA_BLOCKS = new Set(['image', 'video', 'file']);
const TEXT_BLOCKS = new Set(['richtext', 'callout']);
const WORDS_PER_MINUTE = 200;

export function hasMedia(blocks: StatBlock[]): boolean {
  return blocks.some((block) => MEDIA_BLOCKS.has(block.blockType));
}

/** ponytail: tag-stripping word count; entities like &nbsp; count as words. */
export function readingMinutes(blocks: StatBlock[]): number {
  const words = blocks
    .filter((block) => TEXT_BLOCKS.has(block.blockType))
    .map((block) => (block.body ?? '').replace(/<[^>]*>/g, ' '))
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

export function latestDate(dates: Date[]): Date {
  return new Date(Math.max(...dates.map((date) => date.getTime())));
}
