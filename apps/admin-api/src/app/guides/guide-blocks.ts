import { ApiError } from '../common/api-error.js';

const BLOCK_TYPES = [
  'richtext',
  'image',
  'video',
  'file',
  'separator',
  'callout',
] as const;

type GuideBlockType = (typeof BLOCK_TYPES)[number];

type GuideFile = {
  fileKey: string;
  originalFileName: string;
  contentType: string;
  sizeBytes: number;
  label?: string;
};

type GuideBlockConfig = {
  width?: 'full' | 'half';
  align?: 'left' | 'center' | 'right';
  spacing?: 'sm' | 'md' | 'lg';
  alt?: string;
  caption?: string;
  href?: string;
  /** Ask AI embed text (mermaid / image description); not shown in guide readers. */
  description?: string;
  tone?: 'info' | 'tip' | 'warning';
  style?: 'line' | 'space' | 'both';
  source?: 'file' | 'url';
  url?: string;
  file?: GuideFile;
  files?: GuideFile[];
};

function isGuideBlockType(value: string): value is GuideBlockType {
  return (BLOCK_TYPES as readonly string[]).includes(value);
}

function videoEmbedUrl(raw: string | undefined): string | null {
  const value = raw?.trim() ?? '';
  const youtube =
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/i.exec(
      value,
    );
  if (youtube?.[1]) return youtube[1];
  const vimeo = /vimeo\.com\/(?:video\/)?(\d+)/i.exec(value);
  return vimeo?.[1] ?? null;
}

export type GuideBlockInput = {
  id?: string;
  blockType: string;
  sortOrder?: number;
  body?: string | null;
  config?: GuideBlockConfig;
};

export type NormalizedGuideBlock = {
  id: string;
  blockType: GuideBlockType;
  sortOrder: number;
  body: string | null;
  config: GuideBlockConfig;
};

const WIDTHS = new Set(['full', 'half']);
const ALIGNS = new Set(['left', 'center', 'right']);
const SPACINGS = new Set(['sm', 'md', 'lg']);
const TONES = new Set(['info', 'tip', 'warning']);
const SEPARATORS = new Set(['line', 'space', 'both']);

function layout(config: GuideBlockConfig | undefined): GuideBlockConfig {
  const width = config?.width;
  const align = config?.align;
  const spacing = config?.spacing;
  return {
    width: width && WIDTHS.has(width) ? width : 'full',
    align: align && ALIGNS.has(align) ? align : 'left',
    spacing: spacing && SPACINGS.has(spacing) ? spacing : 'md',
  };
}

function fileOf(value: GuideFile | undefined, label: string): GuideFile {
  const fileKey = value?.fileKey?.trim();
  if (!fileKey) {
    throw new ApiError('VALIDATION_ERROR', `${label} needs an uploaded file.`);
  }
  return {
    fileKey,
    originalFileName: value?.originalFileName?.trim() || 'file',
    contentType: value?.contentType?.trim() || 'application/octet-stream',
    sizeBytes: Number.isFinite(value?.sizeBytes) ? Number(value?.sizeBytes) : 0,
    label: value?.label?.trim() || undefined,
  };
}

export function normalizeGuideBlocks(
  blocks: GuideBlockInput[] | undefined,
): NormalizedGuideBlock[] {
  return (blocks ?? []).map((block, index) => {
    if (!isGuideBlockType(block.blockType)) {
      throw new ApiError('VALIDATION_ERROR', 'Unknown guide block type.');
    }
    const base = layout(block.config);
    const id = block.id?.trim() || crypto.randomUUID();
    const sortOrder = Number.isFinite(block.sortOrder) ? Number(block.sortOrder) : index;
    const body = block.body?.trim() ? block.body : null;

    if (block.blockType === 'richtext') {
      return { id, blockType: block.blockType, sortOrder, body, config: base };
    }
    if (block.blockType === 'callout') {
      const tone = block.config?.tone;
      return {
        id,
        blockType: block.blockType,
        sortOrder,
        body,
        config: { ...base, tone: tone && TONES.has(tone) ? tone : 'info' },
      };
    }
    if (block.blockType === 'separator') {
      const style = block.config?.style;
      return {
        id,
        blockType: block.blockType,
        sortOrder,
        body: null,
        config: {
          ...base,
          style: style && SEPARATORS.has(style) ? style : 'line',
        },
      };
    }
    if (block.blockType === 'image') {
      const alt = block.config?.alt?.trim();
      if (!alt) {
        throw new ApiError('VALIDATION_ERROR', 'An image needs alt text.');
      }
      const description = block.config?.description?.trim() || undefined;
      return {
        id,
        blockType: block.blockType,
        sortOrder,
        body: null,
        config: {
          ...base,
          alt,
          caption: block.config?.caption?.trim() || undefined,
          href: block.config?.href?.trim() || undefined,
          ...(description ? { description } : {}),
          file: fileOf(block.config?.file, 'Image'),
        },
      };
    }
    if (block.blockType === 'video') {
      const source = block.config?.source === 'url' ? 'url' : 'file';
      const caption = block.config?.caption?.trim() || undefined;
      if (source === 'url') {
        const url = block.config?.url?.trim() ?? '';
        if (!videoEmbedUrl(url)) {
          throw new ApiError(
            'VALIDATION_ERROR',
            'Video URL must be a YouTube or Vimeo link.',
          );
        }
        return {
          id,
          blockType: block.blockType,
          sortOrder,
          body: null,
          config: { ...base, source, url, caption },
        };
      }
      return {
        id,
        blockType: block.blockType,
        sortOrder,
        body: null,
        config: { ...base, source, caption, file: fileOf(block.config?.file, 'Video') },
      };
    }
    const files = (block.config?.files ?? []).map((file) => fileOf(file, 'File'));
    if (files.length === 0) {
      throw new ApiError('VALIDATION_ERROR', 'A file block needs at least one file.');
    }
    return {
      id,
      blockType: 'file',
      sortOrder,
      body: null,
      config: { ...base, files },
    };
  });
}

export function slugifyGuideTitle(title: string): string {
  const base = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 180);
  return base || 'guide';
}
