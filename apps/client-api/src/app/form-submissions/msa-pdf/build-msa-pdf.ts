import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
  type PDFImage,
} from 'pdf-lib';
import { buildMsaClauseBlocks } from './msa-clauses.js';
import { MSA_EMPTY_VALUE } from './format-msa-field-value.js';
import {
  blank,
  type MsaEngagement,
  type MsaParty,
  type MsaSignerBlock,
} from './msa-parties.js';
import { tryPresignedDownloadUrl } from '../../common/s3-presign.helper.js';

export type MsaPdfFieldLine = {
  label: string;
  value: string;
};

export type BuildMsaPdfInput = {
  /** Platform (CLM) logo URL from tenant branding / file key. */
  platformLogoUrl?: string | null;
  /** Vendor organisation logo URL / file key. */
  vendorLogoUrl?: string | null;
  contractCode?: string | null;
  agreementDate: string;
  serviceProvider: MsaParty;
  customer: MsaParty;
  onsiteLocation?: string | null;
  fieldLines?: MsaPdfFieldLine[];
  engagement?: MsaEngagement;
  /** Workflow e-sign levels / roles that must sign. */
  signers: MsaSignerBlock[];
};

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 54;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const FOOTER_Y = 36;
const INK = rgb(0.08, 0.08, 0.1);
const MUTED = rgb(0.35, 0.35, 0.38);
const ACCENT = rgb(0.12, 0.25, 0.55);

function safeText(text: string): string {
  return text.replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '-');
}

function wrapLines(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const safe = safeText(text);
  const paragraphs = safe.split(/\n/);
  const out: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > maxWidth && line) {
        out.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

async function tryEmbedLogo(
  doc: PDFDocument,
  logoUrl: string | null | undefined,
): Promise<PDFImage | null> {
  const raw = logoUrl?.trim();
  if (!raw) return null;
  // Skip Heroicon-style name tokens stored on some logoUrl columns.
  if (!/^https?:\/\//i.test(raw) && !raw.includes('/') && !raw.includes('.')) {
    return null;
  }
  try {
    let buf: Uint8Array | null = null;
    if (/^https?:\/\//i.test(raw)) {
      const res = await fetch(raw, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) return null;
      buf = new Uint8Array(await res.arrayBuffer());
    } else {
      // S3 object key — best-effort via short-lived download URL.
      const url = await tryPresignedDownloadUrl(raw);
      if (!url) return null;
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) return null;
      buf = new Uint8Array(await res.arrayBuffer());
    }
    if (!buf || buf.byteLength < 24 || buf.byteLength > 2_000_000) return null;
    if (buf[0] === 0x89) return await doc.embedPng(buf);
    if (buf[0] === 0xff) return await doc.embedJpg(buf);
    try {
      return await doc.embedPng(buf);
    } catch {
      return await doc.embedJpg(buf);
    }
  } catch {
    return null;
  }
}

/** Drawn logo placeholder helpers — MSA document icon removed (platform + vendor only). */
function drawEmbeddedLogo(
  page: PDFPage,
  logo: PDFImage,
  x: number,
  yBottom: number,
  maxW: number,
  maxH: number,
): number {
  const scale = Math.min(maxW / logo.width, maxH / logo.height);
  const w = logo.width * scale;
  const h = logo.height * scale;
  page.drawImage(logo, { x, y: yBottom, width: w, height: h });
  return h;
}

/**
 * Builds a Letter-size Software Mind–style MSA + Schedule 1 SOW PDF.
 */
export async function buildMsaPdfBytes(
  input: BuildMsaPdfInput,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const platformLogo = await tryEmbedLogo(doc, input.platformLogoUrl);
  const vendorLogo = await tryEmbedLogo(doc, input.vendorLogoUrl);

  const code = (input.contractCode ?? '').trim() || 'DRAFT';
  const sp = input.serviceProvider;
  const customer = input.customer;
  const engagement = input.engagement ?? {};
  const scopeLines = (input.fieldLines ?? []).filter(
    (l) => l.value?.trim() && l.value.trim() !== MSA_EMPTY_VALUE,
  );
  const signers = input.signers ?? [];

  type Ctx = { page: PDFPage; y: number };
  const pages: PDFPage[] = [];
  let ctx: Ctx = {
    page: doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]),
    y: PAGE_HEIGHT - MARGIN,
  };
  pages.push(ctx.page);

  const ensureSpace = (need: number) => {
    if (ctx.y - need >= MARGIN + 24) return;
    ctx.page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    pages.push(ctx.page);
    ctx.y = PAGE_HEIGHT - MARGIN;
  };

  const drawText = (
    text: string,
    size: number,
    useBold = false,
    opts?: { indent?: number; gapAfter?: number; align?: 'left' | 'center' },
  ) => {
    const f = useBold ? bold : font;
    const indent = opts?.indent ?? 0;
    const maxW = CONTENT_WIDTH - indent;
    const lines = wrapLines(text, f, size, maxW);
    for (const line of lines) {
      ensureSpace(size + 5);
      if (line) {
        let x = MARGIN + indent;
        if (opts?.align === 'center') {
          const w = f.widthOfTextAtSize(line, size);
          x = (PAGE_WIDTH - w) / 2;
        }
        ctx.page.drawText(line, { x, y: ctx.y, size, font: f, color: INK });
      }
      ctx.y -= size + 3;
    }
    ctx.y -= opts?.gapAfter ?? 4;
  };

  const drawSigner = (signer: MsaSignerBlock) => {
    ensureSpace(78);
    drawText(signer.partyLabel, 11, true, { gapAfter: 8 });
    drawText('By: _______________________________', 10, false, { gapAfter: 6 });
    drawText(`Print Name: ${blank(signer.name, 28)}`, 10, false, {
      gapAfter: 6,
    });
    drawText(`Title / Role: ${blank(signer.title, 28)}`, 10, false, {
      gapAfter: 6,
    });
    if (signer.email) {
      drawText(`Email: ${signer.email}`, 10, false, { gapAfter: 10 });
    } else {
      ctx.y -= 6;
    }
  };

  // —— Header: platform (left) | vendor (right) ——
  const logoMaxH = 40;
  const logoMaxW = 120;
  const headerBottom = ctx.y - logoMaxH;

  const drawLogoOrPlaceholder = (
    logo: PDFImage | null,
    x: number,
    label: string,
    placeholder: string,
  ) => {
    if (logo) {
      drawEmbeddedLogo(ctx.page, logo, x, headerBottom, logoMaxW, logoMaxH);
    } else {
      ctx.page.drawRectangle({
        x,
        y: headerBottom,
        width: 40,
        height: 40,
        borderColor: MUTED,
        borderWidth: 0.8,
      });
      ctx.page.drawText(placeholder, {
        x: x + 8,
        y: headerBottom + 14,
        size: 11,
        font: bold,
        color: ACCENT,
      });
    }
    ctx.page.drawText(label, {
      x,
      y: headerBottom - 10,
      size: 7,
      font,
      color: MUTED,
    });
  };

  drawLogoOrPlaceholder(platformLogo, MARGIN, 'Platform', 'CLM');
  drawLogoOrPlaceholder(
    vendorLogo,
    PAGE_WIDTH - MARGIN - logoMaxW,
    'Vendor',
    'VND',
  );
  ctx.y = headerBottom - 22;

  drawText('MASTER SERVICE AGREEMENT', 16, true, {
    align: 'center',
    gapAfter: 14,
  });
  drawText(`Reference: ${code}`, 9, false, { align: 'center', gapAfter: 12 });

  drawText(
    `This Master Service Agreement (the "Agreement") is made on the ${blank(input.agreementDate, 16)} between:`,
    10,
    false,
    { gapAfter: 10 },
  );

  drawText(
    `${blank(sp.legalName)}, a company incorporated under laws of ${blank(sp.incorporationLaw)} whose registered office is at: ${blank(sp.address, 40)}.`,
    10,
    false,
    { gapAfter: 6 },
  );
  drawText('hereinafter referred to as "Service Provider",', 10, false, {
    gapAfter: 10,
  });
  drawText('and', 10, false, { gapAfter: 10 });
  drawText(
    `${blank(customer.legalName)}, a company incorporated under laws of ${blank(customer.incorporationLaw)} whose registered office is at: ${blank(customer.address, 40)}, on behalf of itself and its affiliates, company registration number: ${blank(customer.registrationNumber)}, Tax Identification Number: ${blank(customer.taxId)},`,
    10,
    false,
    { gapAfter: 6 },
  );
  drawText('hereinafter referred to as the "Customer".', 10, false, {
    gapAfter: 12,
  });

  for (const block of buildMsaClauseBlocks({
    serviceProvider: sp,
    customer,
    onsiteLocation: input.onsiteLocation,
  })) {
    if (block.kind === 'heading') {
      ensureSpace(28);
      ctx.y -= 6;
      drawText(block.text, 11, true, { gapAfter: 8 });
    } else if (block.kind === 'bullet') {
      drawText(block.text, 10, false, { indent: 12, gapAfter: 6 });
    } else {
      drawText(block.text, 10, false, { gapAfter: 6 });
    }
  }

  // —— Engagement (useful SOW fields, in-MSA) ——
  ensureSpace(40);
  ctx.y -= 6;
  drawText('ENGAGEMENT DETAILS', 11, true, { gapAfter: 8 });
  if (engagement.purpose) {
    drawText(`Purpose: ${engagement.purpose}`, 10, false, { gapAfter: 4 });
  }
  drawText(
    `Period: ${blank(engagement.startDate)} to ${blank(engagement.endDate)}`,
    10,
    false,
    { gapAfter: 4 },
  );
  if (engagement.department) {
    drawText(`Department: ${engagement.department}`, 10, false, { gapAfter: 4 });
  }
  if (engagement.fees) {
    drawText(`Fees / contract value: ${engagement.fees}`, 10, false, {
      gapAfter: 4,
    });
  }
  if (engagement.supplierContact) {
    drawText(`Supplier contact: ${engagement.supplierContact}`, 10, false, {
      gapAfter: 4,
    });
  }
  if (engagement.customerContact) {
    drawText(`Customer contact: ${engagement.customerContact}`, 10, false, {
      gapAfter: 4,
    });
  }
  ctx.y -= 4;
  drawText('Form details / scope:', 10, true, { gapAfter: 6 });
  if (scopeLines.length === 0) {
    drawText('No additional form answers were provided.', 10, false, {
      gapAfter: 8,
    });
  } else {
    for (const line of scopeLines) {
      drawText(`${line.label}: ${line.value}`, 10, false, { gapAfter: 4 });
    }
  }

  // —— Signature blocks (workflow e-sign levels only) ——
  ensureSpace(40);
  ctx.y -= 10;
  drawText('SIGNATURES', 12, true, { gapAfter: 6 });
  drawText(
    'Signatories below are based on the published active workflow for this form type (roles / levels).',
    9,
    false,
    { gapAfter: 12 },
  );

  if (signers.length === 0) {
    drawText(
      'No active published workflow levels were found for this form type.',
      10,
      false,
      { gapAfter: 8 },
    );
  } else {
    for (const s of signers) drawSigner(s);
  }

  // —— Footers ——
  const total = pages.length;
  for (let i = 0; i < pages.length; i += 1) {
    const page = pages[i]!;
    page.drawText('CONFIDENTIAL', {
      x: MARGIN,
      y: FOOTER_Y,
      size: 8,
      font: bold,
      color: MUTED,
    });
    const mid = safeText(code);
    const midW = font.widthOfTextAtSize(mid, 8);
    page.drawText(mid, {
      x: (PAGE_WIDTH - midW) / 2,
      y: FOOTER_Y,
      size: 8,
      font,
      color: MUTED,
    });
    const pageLabel = `Page ${i + 1} of ${total}`;
    const w = font.widthOfTextAtSize(pageLabel, 8);
    page.drawText(pageLabel, {
      x: PAGE_WIDTH - MARGIN - w,
      y: FOOTER_Y,
      size: 8,
      font,
      color: MUTED,
    });
  }

  return doc.save();
}
