import type { TFunction } from 'i18next';
import type {
  ContractAiFinding,
  FormSubmissionSummary,
  SupportingDocumentItem,
} from '../types.js';
import { formatAppDate } from '../../../lib/datetime/format-app-date.js';
import {
  DOC_PROCESSING_ERROR_CODES,
  supportingDocumentNotice,
} from './supporting-document-notice.js';

function formatLongDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const formatted = formatAppDate(value);
  return formatted === '—' ? null : formatted;
}

/** Purpose line — same facts as API, labels via frontend i18n (like other contract sections). */
export function buildAiPurposeText(
  t: TFunction,
  _language: string,
  title: string,
  summary: FormSubmissionSummary,
): string {
  const displayTitle = title.trim() || t('contracts:aiPurpose.defaultTitle');
  const dept = summary.departmentName?.trim();
  const vendor = summary.vendorName?.trim();
  const value = summary.contractValue?.trim();
  const start = formatLongDate(summary.contractStartDate);
  const end = formatLongDate(summary.contractEndDate);

  const under = dept
    ? t('contracts:aiPurpose.createdUnderDept', { department: dept })
    : t('contracts:aiPurpose.created');

  let body = `${displayTitle}${under}`;
  if (vendor) body += t('contracts:aiPurpose.vendor', { vendor });
  if (value) body += t('contracts:aiPurpose.value', { value });

  if (start && end) {
    body += t('contracts:aiPurpose.effectiveRange', { start, end });
  } else if (start) {
    body += t('contracts:aiPurpose.effectiveFrom', { start });
  } else if (end) {
    body += t('contracts:aiPurpose.effectiveUntil', { end });
  }

  return `${body}.`;
}

/** Risk finding — translate by code; English API message is fallback only. */
export function formatAiFindingText(
  t: TFunction,
  finding: ContractAiFinding,
): string {
  const key = `contracts:aiFindings.${finding.code}`;
  const params = finding.params ?? {};
  const translated = t(key, {
    ...params,
    defaultValue: '',
  });
  if (translated) return translated;
  return finding.message;
}

function supportingDocLine(
  t: TFunction,
  doc: Pick<
    SupportingDocumentItem,
    'fileName' | 'summary' | 'status' | 'processingError'
  >,
): string {
  const notice = supportingDocumentNotice(t, doc);
  const summary = doc.summary?.trim();
  if (summary) return `• ${doc.fileName}: ${summary}`;
  if (notice) return `• ${doc.fileName}: ${notice}`;
  return `• ${doc.fileName}`;
}

/** Structured supporting-doc list — same i18n path as the AI Summary drawer. */
export function formatSupportingDocumentsProse(
  t: TFunction,
  title: string,
  docs: SupportingDocumentItem[] | null | undefined,
): string {
  const list = docs ?? [];
  const displayTitle = title.trim() || t('contracts:aiPurpose.defaultTitle');
  if (!list.length) {
    return t('contracts:supportingDocumentsAsk.empty', { title: displayTitle });
  }

  const lines = [
    t('contracts:supportingDocumentsAsk.heading', { title: displayTitle }),
    '',
  ];
  for (const doc of list) {
    lines.push(supportingDocLine(t, doc));
    lines.push('');
  }
  while (lines.length && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines.join('\n');
}

/**
 * Ask AI returns English earlyText from the API; swap UI phrases via i18n
 * (same pattern as formatAiFindingText — English source, locale at render).
 */
export function localizeSupportingDocumentProse(
  text: string | null | undefined,
  t: TFunction,
): string {
  if (!(text ?? '').trim()) return text ?? '';

  let out = text ?? '';
  for (const code of DOC_PROCESSING_ERROR_CODES) {
    const en = t(`contracts:docProcessingErrors.${code}`, {
      lng: 'en',
      defaultValue: '',
    });
    const localized = t(`contracts:docProcessingErrors.${code}`, {
      defaultValue: '',
    });
    if (en && localized && en !== localized) {
      out = out.split(en).join(localized);
    }
  }

  out = out.replace(
    /^Supporting documents for (.+):?\n+/m,
    (_, title: string) =>
      `${t('contracts:supportingDocumentsAsk.heading', { title })}\n\n`,
  );
  out = out.replace(
    /^المستندات الداعمة لـ (.+):?\n+/m,
    (_, title: string) =>
      `${t('contracts:supportingDocumentsAsk.heading', { title })}\n\n`,
  );
  out = out.replace(
    /^(.+) has no supporting documents on file\.$/m,
    (_, title: string) =>
      t('contracts:supportingDocumentsAsk.empty', { title }),
  );
  out = out.replace(
    /^(.+) لا يحتوي على مستندات داعمة\.$/m,
    (_, title: string) =>
      t('contracts:supportingDocumentsAsk.empty', { title }),
  );

  return out;
}
