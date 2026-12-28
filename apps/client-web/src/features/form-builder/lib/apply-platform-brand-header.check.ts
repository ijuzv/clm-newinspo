import { applyPlatformBrandToHeaders } from './apply-platform-brand-header.js';
import type { FormField } from './form-types.js';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const base: FormField[] = [
  {
    id: 'h1',
    type: 'formheader',
    label: 'Old Co',
    imageUrl: '/old.png',
    colSpan: 2,
  },
  { id: 't1', type: 'text', label: 'Name', colSpan: 1 },
];

const branded = applyPlatformBrandToHeaders(base, {
  title: 'Acme',
  imageUrl: 'https://cdn.example/logo-light.png',
  darkImageUrl: 'https://cdn.example/logo-dark.png',
});

assert(branded[0]?.label === 'Acme', 'header title replaced');
assert(
  branded[0]?.imageUrl === 'https://cdn.example/logo-light.png',
  'header light image replaced',
);
assert(
  branded[0]?.darkImageUrl === 'https://cdn.example/logo-dark.png',
  'header dark image replaced',
);
assert(branded[1]?.label === 'Name', 'non-header untouched');
assert(
  applyPlatformBrandToHeaders(base, null)[0]?.label === 'Old Co',
  'null brand no-op',
);

console.log('apply-platform-brand-header self-check: ok');
