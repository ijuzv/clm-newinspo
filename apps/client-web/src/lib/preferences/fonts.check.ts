/**
 * Client-web font stack: Switzer + Arabic, no Google Fonts / Cormorant / Jakarta.
 * Run: npx tsx apps/client-web/src/lib/preferences/fonts.check.ts
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const css = readFileSync(join(root, 'src/styles.css'), 'utf8');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const main = readFileSync(join(root, 'src/main.tsx'), 'utf8');

assert.equal(css.includes('Cormorant'), false);
assert.equal(css.includes('Geist'), false);
assert.equal(css.includes('Plus Jakarta Sans'), false);
assert.equal(html.includes('fonts.googleapis.com'), false);
assert.equal(html.includes('Cormorant'), false);
assert.match(css, /--font-sans:\s*'Switzer'/);
assert.match(css, /--font-display:\s*'Switzer'/);
assert.match(css, /\/fonts\/switzer\/Switzer-Variable\.woff2/);
assert.match(css, /\/fonts\/switzer\/Switzer-VariableItalic\.woff2/);
assert.match(css, /html\[lang\|='ar'\]/);
assert.match(css, /IBM Plex Sans Arabic/);
assert.match(css, /letter-spacing:\s*0\s*!important/);
assert.equal(main.includes('plus-jakarta-sans'), false);
assert.match(main, /ibm-plex-sans-arabic\/arabic-400\.css/);
assert.equal(
  existsSync(join(root, 'public/fonts/switzer/Switzer-Variable.woff2')),
  true,
);
assert.equal(
  existsSync(join(root, 'public/fonts/switzer/Switzer-VariableItalic.woff2')),
  true,
);
assert.equal(existsSync(join(root, 'public/fonts/switzer/FFL.txt')), true);
