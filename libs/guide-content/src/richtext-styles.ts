/** Mirrors the editor surface so stored HTML renders the way it was written, despite Tailwind preflight. */
export const GUIDE_RICHTEXT_CSS = `
.guide-richtext { line-height: 1.625; overflow-wrap: anywhere; word-break: break-word; min-width: 0; }
.guide-richtext * { overflow-wrap: anywhere; word-break: break-word; }
.guide-richtext > :first-child { margin-top: 0; }
.guide-richtext > :last-child { margin-bottom: 0; }
.guide-richtext p { margin: 0.25rem 0; }
.guide-richtext p:empty::before { content: '\\200b'; }
.guide-richtext h1 { margin: 0.5rem 0; font-size: 1.25rem; font-weight: 700; line-height: 1.25; }
.guide-richtext h2 { margin: 0.5rem 0; font-size: 1.125rem; font-weight: 600; line-height: 1.375; }
.guide-richtext h3 { margin: 0.375rem 0; font-size: 1rem; font-weight: 600; line-height: 1.375; }
.guide-richtext ul { list-style: disc; padding-inline-start: 1.25rem; margin: 0.5rem 0; }
.guide-richtext ol { list-style: decimal; padding-inline-start: 1.25rem; margin: 0.5rem 0; }
.guide-richtext li { margin: 0.125rem 0; }
.guide-richtext li p { margin: 0; }
.guide-richtext a { color: #2563eb; text-decoration: underline; }
.guide-richtext strong, .guide-richtext b { font-weight: 700; }
.guide-richtext em, .guide-richtext i { font-style: italic; }
.guide-richtext u { text-decoration: underline; }
.guide-richtext s { text-decoration: line-through; }
.guide-richtext mark { border-radius: 0.125rem; padding: 0 0.125rem; }
.guide-richtext blockquote { margin: 0.5rem 0; padding-inline-start: 0.75rem; border-inline-start: 3px solid #e5e7eb; color: #4b5563; }
.guide-richtext code { font-family: ui-monospace, monospace; font-size: 0.875em; background: #f3f4f6; border-radius: 0.25rem; padding: 0.1rem 0.3rem; }
.guide-richtext pre { margin: 0.5rem 0; padding: 0.75rem; background: #f3f4f6; border-radius: 0.5rem; overflow-x: auto; }
.guide-richtext pre code { background: none; padding: 0; }
.guide-richtext hr { border: 0; border-top: 1px solid #e5e7eb; margin: 0.75rem 0; }
`;
