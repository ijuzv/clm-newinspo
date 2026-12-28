export const GUIDE_BLOCK_TYPES = [
  'richtext',
  'image',
  'video',
  'file',
  'separator',
  'callout',
] as const;

export type GuideBlockType = (typeof GUIDE_BLOCK_TYPES)[number];

export type GuideBlockWidth = 'full' | 'half';
export type GuideBlockAlign = 'left' | 'center' | 'right';
export type GuideBlockSpacing = 'sm' | 'md' | 'lg';
export type GuideCalloutTone = 'info' | 'tip' | 'warning';
export type GuideSeparatorStyle = 'line' | 'space' | 'both';
export type GuideVideoSource = 'file' | 'url';

export type GuideFile = {
  fileKey: string;
  originalFileName: string;
  contentType: string;
  sizeBytes: number;
  label?: string;
  /** Filled on read with a short-lived download URL. */
  url?: string | null;
};

export type GuideBlockConfig = {
  width?: GuideBlockWidth;
  align?: GuideBlockAlign;
  spacing?: GuideBlockSpacing;
  alt?: string;
  caption?: string;
  /** Ask AI only — mermaid or image description; not shown in guide UI. */
  description?: string;
  href?: string;
  tone?: GuideCalloutTone;
  style?: GuideSeparatorStyle;
  source?: GuideVideoSource;
  url?: string;
  file?: GuideFile;
  files?: GuideFile[];
};

export type GuideBlock = {
  id: string;
  blockType: GuideBlockType;
  sortOrder: number;
  body: string | null;
  config: GuideBlockConfig;
};

export function isGuideBlockType(value: string): value is GuideBlockType {
  return (GUIDE_BLOCK_TYPES as readonly string[]).includes(value);
}
