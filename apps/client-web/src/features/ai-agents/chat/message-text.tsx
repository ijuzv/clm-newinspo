/** Render the small Markdown subset returned by Ask AI, including comparisons. */

import { useTranslation } from '@clm/language';
import { localizeSupportingDocumentProse } from '../../contract-management/lib/ai-summary-display.js';

export function StreamingDots() {
  return (
    <span className="clm-ai-agents-typing" role="status" aria-label="Loading">
      <span className="clm-ai-agents-typing-dot" />
      <span className="clm-ai-agents-typing-dot" />
      <span className="clm-ai-agents-typing-dot" />
    </span>
  );
}

/**
 * Unstick glued section heads / bullets / workflow numbers so text wraps inside
 * the summary bubble (no horizontal scroll).
 */
function ensureSummarySectionBreaks(text: string | null | undefined): string {
  let s = (text ?? '').replace(/\r\n/g, '\n').trim();
  if (!s) return s;

  s = s.replace(
    /([.!?])[ \t]+(\*{0,2}(?:Active|Expired|Suspended|Cancelled|Renewal|Amended|Unspecified|Pending|Draft|Executed|My request|My approvals|Team approvals|E-sign approvals|My approved list|MSA Document|Supporting documents|Request and workflow|Contract details|Attachments for)[^*\n]{0,80}?:)/gi,
    '$1\n\n$2',
  );
  s = s.replace(/([.!?])[ \t]+(\*\*[^*\n]+\*\*)/g, '$1\n\n$2');
  s = s.replace(
    /(Attachments for [^\n]+?)[ \t]+(MSA Document|Supporting documents)\b/gi,
    '$1\n\n$2',
  );
  s = s.replace(
    /\b(MSA Document|Supporting documents)[ \t]+(•)/gi,
    '$1\n\n$2',
  );
  s = s.replace(/([.:])[ \t]*•/g, '$1\n\n•');
  s = s.replace(/(\d)[ \t]+•/g, '$1\n\n•');
  s = s.replace(/(The workflow has [^\n.]+ levels:)\s*/i, '$1\n');
  // Model/tool text often emits "1.\nRole — pending". Keep ordinal + step together.
  s = s.replace(/(^|\n)(\d+)\.\s*\n+\s*(?=\S)/g, '$1$2. ');
  // Do not split money like "$2,363,716." (comma preceded by a digit).
  s = s.replace(/(?<!\d),\s*(?=\d{1,2}\.\s+)/g, '\n');
  return s.replace(/\n{3,}/g, '\n\n').trim();
}

function collapseSummaryIntro(text: string | null | undefined): string {
  const src = text ?? '';
  // Prefer a real newline before bullets; also unstick glued "request.• Item".
  // Keep "You have N contracts in …" on one line — but never flatten status
  // section heads like "**Active Contracts:**" into that intro.
  const glued = src.match(/^([\s\S]*?\.)\s*(•[\s\S]*)$/);
  if (glued && !src.includes('\n•') && !src.includes('\n\n•')) {
    const head = glued[1] ?? src;
    const tail = glued[2] ?? '';
    if (!/^You have\b|^Your portfolio has\b/im.test(head.trim())) return src;
    if (head.includes('•') || head.includes('**')) return src;
    if (/\b(?:Active|Expired|Suspended)\s+Contracts?:/i.test(head)) return src;
    const flat = head.replace(/\s*\n+\s*/g, ' ').replace(/ {2,}/g, ' ').trim();
    return `${flat}\n\n${tail.replace(/^\n+/, '').trimStart()}`;
  }

  if (!/^You have\b|^Your portfolio has\b/im.test(src.trim())) return src;

  // Intro ends at a blank line, a markdown section head, or the first bullet.
  const endMatch = src.match(/\n\n|\n(?=\*\*)|\n(?=\s*•)/);
  if (!endMatch || endMatch.index == null) {
    return src.replace(/\s*\n+\s*/g, ' ').replace(/ {2,}/g, ' ').trim();
  }
  const head = src.slice(0, endMatch.index);
  const rest = src.slice(endMatch.index).replace(/^\n+/, '');
  if (head.includes('•')) return src;
  if (/\b(?:Active|Expired|Suspended)\s+Contracts?:/i.test(head)) return src;
  const flat = head.replace(/\s*\n+\s*/g, ' ').replace(/ {2,}/g, ' ').trim();
  return `${flat}\n\n${rest.trimStart()}`;
}

/** Intro on its own line(s); first bullet always starts after a blank line. */
function ensureBulletBreak(text: string | null | undefined): string {
  return (text ?? '')
    .replace(/([.:])[ \t]*•/g, '$1\n\n•')
    .replace(/^([^\n•][^\n]*)\n[ \t]*(•)/m, '$1\n\n$2');
}

function normalizeAskAiText(text: string | null | undefined): string {
  // Display-only safety net if the model glues sections; primary formatting is
  // taught in contract/vendor system prompts + tool summaryProse.
  const src = text ?? '';
  return ensureBulletBreak(
    collapseSummaryIntro(
      ensureSummarySectionBreaks(
        src.replace(
          /^You have \*\*(\d+)\*\*\s+(contracts?)/im,
          (_, count, noun) => `You have **${count}\u00A0${noun}**`,
        ),
      ),
    ),
  );
}

function isSummaryIntroLine(text: string | null | undefined): boolean {
  const trimmed = (text ?? '').trim();
  if (trimmed.includes('•')) return false;
  return /^You have\b|^Your portfolio has\b/im.test(trimmed);
}

function InlineText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={i} className="font-semibold">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
          return (
            <em key={i} className="italic">
              {part.slice(1, -1)}
            </em>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

function tableCells(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return null;
  return trimmed
    .slice(1)
    .replace(/\|\s*$/, '')
    .split('|')
    .map((cell) => cell.trim())
    .filter(Boolean);
}

function isTableDivider(line: string): boolean {
  return /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
}

type TextBlock =
  | { kind: 'text'; text: string }
  | { kind: 'table'; headings: string[]; rows: string[][] };

function parseBlocks(text: string): TextBlock[] {
  const lines = text.split('\n');
  const blocks: TextBlock[] = [];
  let paragraph: string[] = [];
  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ kind: 'text', text: paragraph.join('\n') });
    paragraph = [];
  };

  for (let i = 0; i < lines.length; ) {
    const headings = tableCells(lines[i] ?? '');
    if (!headings || !isTableDivider(lines[i + 1] ?? '')) {
      paragraph.push(lines[i] ?? '');
      i += 1;
      continue;
    }

    flushParagraph();
    const rows: string[][] = [];
    let pendingLabel: string | null = null;
    i += 2;
    while (i < lines.length) {
      const cells = tableCells(lines[i] ?? '');
      if (!cells) break;
      // Some model responses emit a label row then its values on the next row.
      if (cells.length === 1 && headings.length > 1) {
        pendingLabel = cells[0] ?? null;
      } else {
        rows.push(
          pendingLabel
            ? [pendingLabel, ...cells].slice(0, headings.length)
            : cells.slice(0, headings.length),
        );
        pendingLabel = null;
      }
      i += 1;
    }
    blocks.push({ kind: 'table', headings, rows });
  }
  flushParagraph();
  return blocks;
}

export function AgentMessageText({ text }: { text: string | null | undefined }) {
  const { t } = useTranslation();
  const display = normalizeAskAiText(
    localizeSupportingDocumentProse(text ?? '', t),
  );

  return (
    <div className="clm-ai-agents-summary min-w-0 max-w-full space-y-3 break-words text-xs leading-relaxed text-[var(--clm-ink)]">
      {parseBlocks(display).map((block, i) => {
        if (block.kind !== 'text') {
          return (
            <div key={i} className="max-w-full overflow-x-auto rounded-md border border-brand-border">
              <table className="w-full min-w-0 border-collapse text-left sm:min-w-[24rem]">
                <thead className="bg-brand-hover dark:bg-brand-hover">
                  <tr>
                    {block.headings.map((heading, j) => (
                      <th key={j} className="border-b border-brand-border px-2 py-1.5 font-semibold">
                        <InlineText text={heading} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, j) => (
                    <tr key={j} className="border-b border-brand-border last:border-0">
                      {block.headings.map((_, k) => (
                        <td key={k} className="align-top px-2 py-1.5">
                          <InlineText text={row[k] ?? '—'} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        // Split a pure count/portfolio intro from the rest (status section + bullets).
        // Never flatten "**Active Contracts:**" into the intro line.
        const sectionSplit = block.text.match(
          /^((?:You have|Your portfolio has)[^\n]+)(?:\n\n|\n)(?=\*\*|•|[A-Z])([\s\S]+)$/i,
        );
        if (
          sectionSplit &&
          isSummaryIntroLine(sectionSplit[1] ?? '') &&
          !(sectionSplit[1] ?? '').includes('•')
        ) {
          const intro = sectionSplit[1] ?? '';
          const rest = sectionSplit[2] ?? '';
          return (
            <div key={i} className="min-w-0 max-w-full space-y-2">
              <p className="clm-ai-agents-summary-intro whitespace-pre-wrap">
                <InlineText text={intro.trim()} />
              </p>
              <p className="min-w-0 max-w-full whitespace-pre-wrap break-words">
                <InlineText text={rest.trim()} />
              </p>
            </div>
          );
        }

        // Split only a pure count/portfolio intro (no bullets inside) from the bullet list.
        // Never split on the first period inside a bullet — that flattened MSA/supporting lists.
        const bulletSplit = block.text.match(/^([^\n•]*?[.:]\s*)(\n\s*•[\s\S]*)$/);
        if (
          bulletSplit &&
          isSummaryIntroLine(bulletSplit[1] ?? '') &&
          !(bulletSplit[1] ?? '').includes('•')
        ) {
          const intro = bulletSplit[1] ?? '';
          const bullets = bulletSplit[2] ?? '';
          return (
            <div key={i} className="min-w-0 max-w-full space-y-2">
              <p className="clm-ai-agents-summary-intro whitespace-pre-wrap">
                <InlineText text={intro.trim()} />
              </p>
              <p className="min-w-0 max-w-full whitespace-pre-wrap break-words">
                <InlineText text={bullets.trim()} />
              </p>
            </div>
          );
        }

        const introOnly = isSummaryIntroLine(block.text);
        return (
          <p
            key={i}
            className={
              introOnly
                ? 'clm-ai-agents-summary-intro min-w-0 max-w-full whitespace-pre-wrap break-words'
                : 'min-w-0 max-w-full whitespace-pre-wrap break-words'
            }
          >
            <InlineText text={block.text} />
          </p>
        );
      })}
    </div>
  );
}
