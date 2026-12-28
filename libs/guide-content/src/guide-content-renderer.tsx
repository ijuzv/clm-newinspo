import type { CSSProperties } from 'react';
import type { GuideBlock, GuideBlockConfig, GuideFile } from './types.js';
import { sanitizeGuideHtml, videoEmbedUrl } from './sanitize.js';
import { GUIDE_RICHTEXT_CSS } from './richtext-styles.js';

const SPACING: Record<string, string> = {
  sm: '0.5rem',
  md: '1rem',
  lg: '2rem',
};

const CALLOUT: Record<string, { bg: string; border: string; label: string }> = {
  info: { bg: '#eff6ff', border: '#93c5fd', label: 'Info' },
  tip: { bg: '#f0fdf4', border: '#86efac', label: 'Tip' },
  warning: { bg: '#fffbeb', border: '#fcd34d', label: 'Warning' },
};

function layoutStyle(config: GuideBlockConfig): CSSProperties {
  const align = config.align ?? 'left';
  return {
    textAlign: align,
    marginTop: SPACING[config.spacing ?? 'md'] ?? SPACING.md,
    marginBottom: SPACING[config.spacing ?? 'md'] ?? SPACING.md,
  };
}

function fileHref(file: GuideFile | undefined): string | null {
  const url = file?.url?.trim();
  if (!url || url.toLowerCase().startsWith('javascript:')) return null;
  return url;
}

function RichHtml({ html }: { html: string }) {
  return (
    <div
      className="guide-richtext"
      dangerouslySetInnerHTML={{ __html: sanitizeGuideHtml(html) }}
    />
  );
}

function BlockView({ block }: { block: GuideBlock }) {
  const config = block.config ?? {};
  const style = layoutStyle(config);

  if (block.blockType === 'richtext') {
    return (
      <div style={style}>
        <RichHtml html={block.body ?? ''} />
      </div>
    );
  }

  if (block.blockType === 'callout') {
    const tone = CALLOUT[config.tone ?? 'info'] ?? CALLOUT.info;
    return (
      <aside
        style={{
          ...style,
          background: tone.bg,
          borderInlineStart: `4px solid ${tone.border}`,
          borderRadius: '0.75rem',
          padding: '0.875rem 1rem',
        }}
      >
        <p style={{ margin: '0 0 0.35rem', fontSize: '0.75rem', fontWeight: 700 }}>
          {tone.label}
        </p>
        <RichHtml html={block.body ?? ''} />
      </aside>
    );
  }

  if (block.blockType === 'separator') {
    const mode = config.style ?? 'line';
    return (
      <div style={style} role={mode === 'space' ? undefined : 'separator'}>
        {mode === 'space' ? null : (
          <hr style={{ border: 0, borderTop: '1px solid #e5e7eb', margin: 0 }} />
        )}
      </div>
    );
  }

  if (block.blockType === 'image') {
    const src = fileHref(config.file);
    const alt = config.alt?.trim() || config.file?.originalFileName || 'Guide image';
    const frame: CSSProperties = {
      ...style,
      display: 'flex',
      flexDirection: 'column',
      alignItems:
        config.align === 'center'
          ? 'center'
          : config.align === 'right'
            ? 'flex-end'
            : 'flex-start',
    };
    const img = src ? (
      <img
        src={src}
        alt={alt}
        style={{ maxWidth: '100%', height: 'auto', borderRadius: '0.75rem' }}
      />
    ) : (
      <p style={{ margin: 0 }}>{alt}</p>
    );
    const linked =
      config.href && !config.href.toLowerCase().startsWith('javascript:') ? (
        <a href={config.href} target="_blank" rel="noopener noreferrer">
          {img}
        </a>
      ) : (
        img
      );
    return (
      <figure style={frame}>
        {linked}
        {config.caption ? (
          <figcaption style={{ marginTop: '0.4rem', fontSize: '0.875rem' }}>
            {config.caption}
          </figcaption>
        ) : null}
      </figure>
    );
  }

  if (block.blockType === 'video') {
    const embed = config.source === 'url' ? videoEmbedUrl(config.url) : null;
    const fileUrl = config.source === 'file' ? fileHref(config.file) : null;
    return (
      <figure style={style}>
        {embed ? (
          <iframe
            src={embed}
            title={config.caption || 'Guide video'}
            style={{
              width: '100%',
              aspectRatio: '16 / 9',
              border: 0,
              borderRadius: '0.75rem',
            }}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : fileUrl ? (
          <video
            controls
            src={fileUrl}
            style={{ width: '100%', borderRadius: '0.75rem' }}
          >
            <track kind="captions" />
          </video>
        ) : (
          <p style={{ margin: 0 }}>{config.caption || 'Video'}</p>
        )}
        {config.caption ? (
          <figcaption style={{ marginTop: '0.4rem', fontSize: '0.875rem' }}>
            {config.caption}
          </figcaption>
        ) : null}
      </figure>
    );
  }

  if (block.blockType === 'file') {
    const files = config.files ?? [];
    return (
      <ul style={{ ...style, listStyle: 'none', padding: 0 }}>
        {files.map((file) => {
          const href = fileHref(file);
          const label = file.label?.trim() || file.originalFileName;
          return (
            <li key={file.fileKey} style={{ marginBottom: '0.5rem' }}>
              {href ? (
                <a href={href} download={file.originalFileName}>
                  {label}
                </a>
              ) : (
                <span>{label}</span>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  return null;
}

function groupRows(blocks: GuideBlock[]): GuideBlock[][] {
  const rows: GuideBlock[][] = [];
  let index = 0;
  const ordered = [...blocks].sort((a, b) => a.sortOrder - b.sortOrder);
  while (index < ordered.length) {
    const current = ordered[index];
    const next = ordered[index + 1];
    if (current.config?.width === 'half' && next?.config?.width === 'half') {
      rows.push([current, next]);
      index += 2;
    } else {
      rows.push([current]);
      index += 1;
    }
  }
  return rows;
}

export function GuideContentRenderer({ blocks }: { blocks: GuideBlock[] }) {
  const rows = groupRows(blocks);
  return (
    <div className="guide-article" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
      <style>{GUIDE_RICHTEXT_CSS}</style>
      {rows.map((row) =>
        row.length === 1 ? (
          <BlockView key={row[0].id} block={row[0]} />
        ) : (
          <div
            key={`${row[0].id}-${row[1].id}`}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(16rem, 1fr))',
              gap: '1rem',
            }}
          >
            {row.map((block) => (
              <BlockView key={block.id} block={block} />
            ))}
          </div>
        ),
      )}
    </div>
  );
}
