/**
 * ponytail: self-check for attachment id parsing.
 * Run: npx tsx apps/client-api/src/app/documents/parse-attachment-ids.check.ts
 */
import { parseAttachmentIds } from './parse-attachment-ids.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const a = '019f7135-2e57-7630-8cd7-af4f355204c2';
const b = '019f7135-2e57-7630-8cd7-af4f355204c3';

assert(parseAttachmentIds(JSON.stringify([a, b]), null).length === 2, 'json array');
assert(parseAttachmentIds(a, null)[0] === a, 'bare uuid');
assert(parseAttachmentIds(null, a)[0] === a, 'valueAttachmentId');
assert(parseAttachmentIds('not-json', null).length === 0, 'garbage');
console.log('parse-attachment-ids.check.ts ok');
