/**
 * Wraps notification body in a dark, catchy email shell (table-based for Outlook).
 * Structure inspired by modern SaaS mail: brand row → card → body → footer.
 * Body content is unchanged; only the chrome is branded.
 */

const BRAND = 'CLM';

/** Dark CLM palette — hex only (email clients ignore CSS vars). */
const C = {
  canvas: '#0b0a12',
  canvasMid: '#12101c',
  card: '#16141f',
  cardLift: '#1c1928',
  line: '#2a2640',
  brand: '#818cf8',
  brandHot: '#6366f1',
  brandDeep: '#4f46e5',
  ink: '#f1f5f9',
  inkSoft: '#c4c9d4',
  muted: '#8b92a5',
  faint: '#6b7280',
  btn: '#6366f1',
  btnText: '#ffffff',
} as const;

const FONT =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const CTA_LABEL = 'Review contract';
const LOGIN_CTA_LABEL = 'Sign in';
const REGISTRATION_CTA_LABEL = 'Complete registration';

function isLoginUrl(url: string): boolean {
  try {
    const path = new URL(url).pathname.replace(/\/+$/, '') || '/';
    return path === '/login' || path === '/sign-in';
  } catch {
    return /\/(?:login|sign-in)(?:[/?#]|$)/i.test(url);
  }
}

function isTenantRegistrationUrl(url: string): boolean {
  try {
    const u = new URL(url);
    if (/\/tenants\/[^/]+\/edit\/?$/i.test(u.pathname)) return true;
    const redirect = u.searchParams.get('redirect') ?? '';
    return /\/tenants\/[^/]+\/edit\/?$/i.test(redirect);
  } catch {
    return /\/tenants\/[^/]+\/edit/i.test(url);
  }
}

function ctaLabelForUrl(url: string): string {
  if (isTenantRegistrationUrl(url)) return REGISTRATION_CTA_LABEL;
  if (isLoginUrl(url)) return LOGIN_CTA_LABEL;
  return CTA_LABEL;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function looksLikeHtml(value: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

function isFullDocument(value: string): boolean {
  return /^\s*<(!DOCTYPE|html[\s>])/i.test(value);
}

function emailCtaButton(url: string, label = CTA_LABEL): string {
  const safeHref = escapeHtml(url);
  const safeLabel = escapeHtml(label);
  return (
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:12px 0;">` +
    `<tr><td style="border-radius:6px;background-color:${C.btn};">` +
    `<a href="${safeHref}" style="display:inline-block;padding:8px 16px;font-family:${FONT};font-size:13px;font-weight:600;color:${C.btnText};text-decoration:none;border-radius:6px;">${safeLabel}</a>` +
    `</td></tr></table>`
  );
}

type LinkifyOptions = {
  /** Wins over the default "Review contract" / login / registration labels. */
  label?: string;
  /** Leave URLs as links. Do not turn them into buttons. */
  hideButtons?: boolean;
};

function buttonLabelForUrl(url: string, opts?: LinkifyOptions): string | null {
  if (opts?.hideButtons) return null;
  const explicit = opts?.label?.trim();
  if (explicit) return explicit;
  return ctaLabelForUrl(url);
}

/** Login / bare http(s) URLs → labeled CTA button. */
function linkifyBareUrls(html: string, opts?: LinkifyOptions): string {
  const withLoginAnchors = html.replace(
    /<a\b[^>]*href\s*=\s*["'](https?:\/\/[^"']+)["'][^>]*>[\s\S]*?<\/a>/gi,
    (full, href: string) => {
      const url = href.replace(/[),.;]+$/, '');
      const label = buttonLabelForUrl(url, opts);
      if (!label) return full;
      if (!opts?.label && !isLoginUrl(url)) return full;
      return emailCtaButton(url, label);
    },
  );
  return withLoginAnchors.replace(
    /(?<!href\s*=\s*["'])(https?:\/\/[^\s<"']+)/gi,
    (url) => {
      const clean = url.replace(/[),.;]+$/, '');
      const label = buttonLabelForUrl(clean, opts);
      if (!label) return clean;
      return emailCtaButton(clean, label);
    },
  );
}

/** Plain text → paragraphs / line breaks; bare http(s) URLs become buttons. */
function plainToHtml(plain: string, opts?: LinkifyOptions): string {
  const escaped = escapeHtml(plain.trim());
  if (!escaped) return '';

  const withLinks = escaped.replace(/(https?:\/\/[^\s<]+)/g, (url) => {
    const clean = url.replace(/[),.;]+$/, '');
    const label = buttonLabelForUrl(clean, opts);
    if (!label) return clean;
    return emailCtaButton(clean, label);
  });

  return withLinks
    .split(/\n{2,}/)
    .map(
      (block) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:24px;color:${C.inkSoft};">${block.replace(/\n/g, '<br>')}</p>`,
    )
    .join('');
}

const P_STYLE = `margin:0 0 14px;font-size:15px;line-height:24px;color:${C.inkSoft};`;

/**
 * Rich-text editors emit nested lists that email clients indent unevenly.
 * Flatten to left-aligned paragraphs and drop empty list items.
 */
export function normalizeEmailHtml(html: string, opts?: LinkifyOptions): string {
  let out = html.trim();
  if (!out) return '';

  out = out.replace(
    /<li\b[^>]*>\s*(?:<br\s*\/?>|&nbsp;|\u00a0|\s)*<\/li>/gi,
    '',
  );
  out = out.replace(/<(ul|ol)\b[^>]*>\s*<\/\1>/gi, '');

  out = out.replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (_m, inner: string) => {
    let n = 0;
    return String(inner).replace(
      /<li\b[^>]*>([\s\S]*?)<\/li>/gi,
      (_li, content: string) => {
        n += 1;
        const text = stripOuterBlock(content).trim();
        if (!text) return '';
        return `<p style="${P_STYLE}">${n}. ${text}</p>`;
      },
    );
  });

  out = out.replace(/<ul\b[^>]*>([\s\S]*?)<\/ul>/gi, (_m, inner: string) => {
    return String(inner).replace(
      /<li\b[^>]*>([\s\S]*?)<\/li>/gi,
      (_li, content: string) => {
        const text = stripOuterBlock(content).trim();
        if (!text) return '';
        return `<p style="${P_STYLE}">• ${text}</p>`;
      },
    );
  });

  out = out.replace(/<div\b[^>]*>([\s\S]*?)<\/div>/gi, (_m, inner: string) => {
    const text = String(inner).trim();
    if (!text || text === '<br>' || text === '<br/>' || text === '<br />') {
      return `<p style="${P_STYLE}">&nbsp;</p>`;
    }
    return `<p style="${P_STYLE}">${text}</p>`;
  });

  // Force readable text on dark card even if the editor left bare / dark-colored tags.
  out = out.replace(/<p(\s[^>]*)?>/gi, (m) => {
    if (/style=/i.test(m)) {
      return m.replace(
        /style=(["'])([\s\S]*?)\1/i,
        (_s, q, styles: string) => {
          let next = String(styles)
            .replace(/color\s*:[^;]+;?/gi, '')
            .replace(/;\s*$/, '');
          next = next
            ? `${next};color:${C.inkSoft};`
            : `color:${C.inkSoft};`;
          return `style=${q}${next}${q}`;
        },
      );
    }
    return `<p style="${P_STYLE}">`;
  });

  // Common editor wrappers that hardcode black/near-black.
  out = out.replace(
    /(<(?:span|strong|em|b|i)\b[^>]*style=(["']))([\s\S]*?)\2/gi,
    (full, prefix: string, _q: string, styles: string) => {
      if (!/color\s*:/i.test(styles)) return full;
      const cleaned = styles
        .replace(/color\s*:[^;]+;?/gi, '')
        .replace(/;\s*;/g, ';')
        .replace(/^\s*;\s*|\s*;\s*$/g, '');
      const next = cleaned
        ? `${cleaned};color:${C.inkSoft}`
        : `color:${C.inkSoft}`;
      return `${prefix}${next}${_q}`;
    },
  );

  return linkifyBareUrls(out, opts);
}

function stripOuterBlock(html: string): string {
  const trimmed = html.trim();
  const m = trimmed.match(/^<(p|div)\b[^>]*>([\s\S]*)<\/\1>$/i);
  return m ? m[2]!.trim() : trimmed;
}

export type WrapEmailHtmlOptions = {
  title?: string;
  brand?: string;
  actionLabel?: string;
  actionUrl?: string;
  /** Template has no button. Do not invent "Review contract". */
  hideActionButton?: boolean;
  /** Put the shell button immediately above "Regards,". */
  ctaBeforeSignoff?: boolean;
  /** Body already has the button. Do not append another. */
  skipShellCta?: boolean;
  logoUrl?: string;
  headerHtml?: string;
  footerHtml?: string;
};

/** Insert the shell button above the sign-off. Falls back to the end if there is none. */
function insertCtaBeforeSignoff(html: string, cta: string): string {
  const match = /<p\b[^>]*>\s*(?:<[^>]+>\s*)*Regards\b/i.exec(html);
  if (!match) return html + cta;
  return html.slice(0, match.index) + cta + html.slice(match.index);
}

export function wrapEmailHtml(
  body: string,
  options?: WrapEmailHtmlOptions,
): string {
  const raw = (body ?? '').trim();
  if (!raw) return '';
  if (isFullDocument(raw)) return raw;

  const brand = options?.brand?.trim() || BRAND;
  const title = options?.title?.trim();
  const logoUrl = options?.logoUrl?.trim();
  const actionUrl = options?.actionUrl?.trim();
  const hideActionButton = options?.hideActionButton === true;
  const skipShellCta = options?.skipShellCta === true;
  const ctaBeforeSignoff = options?.ctaBeforeSignoff === true;
  const explicitLabel = options?.actionLabel?.trim();
  const actionLabel =
    explicitLabel ||
    (hideActionButton
      ? ''
      : actionUrl
        ? ctaLabelForUrl(actionUrl)
        : CTA_LABEL);
  const linkify: LinkifyOptions = {
    label: explicitLabel,
    hideButtons: hideActionButton,
  };
  const headerHtml = options?.headerHtml?.trim();
  const footerHtml = options?.footerHtml?.trim();
  const inner = looksLikeHtml(raw)
    ? normalizeEmailHtml(raw, linkify)
    : plainToHtml(raw, linkify);

  const preheader = title
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${escapeHtml(title)}</div>`
    : '';

  const heading = title
    ? `<h1 style="margin:0 0 18px;font-size:22px;line-height:30px;font-weight:700;color:${C.ink};letter-spacing:-0.01em;">${escapeHtml(title)}</h1>`
    : '';

  const brandMark = logoUrl
    ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(brand)}" width="120" style="display:block;max-width:120px;height:auto;border:0;" />`
    : `<span style="display:inline-block;width:10px;height:10px;margin-right:10px;border-radius:3px;background-color:${C.brandHot};background-image:linear-gradient(135deg,${C.brand} 0%,${C.brandDeep} 100%);vertical-align:middle;"></span><span style="vertical-align:middle;">${escapeHtml(brand)}</span>`;

  // Body may already linkify the same actionUrl — only one CTA.
  const alreadyHasAction =
    Boolean(actionUrl) &&
    inner.includes(`href="${escapeHtml(actionUrl!)}"`);
  const shellCta =
    !hideActionButton &&
    !skipShellCta &&
    actionUrl &&
    /^https?:\/\//i.test(actionUrl) &&
    !alreadyHasAction
      ? emailCtaButton(actionUrl, actionLabel)
      : '';
  const innerWithCta =
    shellCta && ctaBeforeSignoff
      ? insertCtaBeforeSignoff(inner, shellCta)
      : inner;
  const trailingCta = shellCta && !ctaBeforeSignoff ? shellCta : '';

  const headerBlock = headerHtml
    ? `<tr><td class="fluid-padding" style="padding:0 8px 16px 8px;font-family:${FONT};">${headerHtml}</td></tr>`
    : '';

  const footerBlock = footerHtml
    ? footerHtml
    : `<p style="margin:0;font-size:12px;line-height:18px;color:${C.faint};">This message was sent by ${escapeHtml(brand)}. Please do not reply directly to this email.</p>`;

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<title>${escapeHtml(title || `${brand} Notification`)}</title>
<!--[if mso]>
<noscript>
<xml>
<o:OfficeDocumentSettings>
<o:PixelsPerInch>96</o:PixelsPerInch>
</o:OfficeDocumentSettings>
</xml>
</noscript>
<![endif]-->
<style>
  body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
  table,td{mso-table-lspace:0pt;mso-table-rspace:0pt;}
  body{margin:0;padding:0;width:100%!important;background-color:${C.canvas};}
  @media only screen and (max-width:600px){
    .email-container{width:100%!important;}
    .fluid-padding{padding-left:20px!important;padding-right:20px!important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:${C.canvas};">
${preheader}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${C.canvas};background-image:linear-gradient(165deg,${C.canvas} 0%,${C.canvasMid} 48%,#0f0e18 100%);">
<tr>
<td align="center" style="padding:40px 16px;">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" class="email-container" style="width:600px;max-width:600px;">

    <!-- Brand -->
    <tr>
      <td align="left" style="padding:0 8px 24px 8px;font-family:${FONT};font-size:18px;font-weight:700;color:${C.ink};letter-spacing:-0.02em;">
        ${brandMark}
      </td>
    </tr>
    ${headerBlock}

    <!-- Card -->
    <tr>
      <td style="background-color:${C.card};border-radius:16px;border:1px solid ${C.line};box-shadow:0 0 0 1px rgba(99,102,241,0.12),0 18px 50px rgba(0,0,0,0.45);">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td style="padding:0;background-color:${C.brandHot};background-image:linear-gradient(90deg,${C.brandDeep} 0%,${C.brandHot} 45%,${C.brand} 100%);height:3px;font-size:0;line-height:0;border-radius:16px 16px 0 0;">&nbsp;</td>
          </tr>
          <tr>
            <td class="fluid-padding" style="padding:32px 40px 36px 40px;font-family:${FONT};background-color:${C.card};background-image:linear-gradient(180deg,${C.cardLift} 0%,${C.card} 56px);">
              ${heading}
              <div style="font-size:15px;line-height:24px;color:${C.inkSoft};text-align:left;">${innerWithCta}</div>
              ${trailingCta}
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td class="fluid-padding" align="center" style="padding:28px 40px;font-family:${FONT};">
        ${footerBlock}
      </td>
    </tr>

  </table>
</td>
</tr>
</table>
</body>
</html>`;
}
