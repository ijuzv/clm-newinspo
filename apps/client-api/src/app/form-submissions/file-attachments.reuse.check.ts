/**
 * ponytail: reuse attachment ids when fileKey unchanged.
 * Run: pnpm exec tsx apps/client-api/src/app/form-submissions/file-attachments.reuse.check.ts
 */
import {
  ATTACHMENT_KIND,
  planAttachmentReuse,
  type AttachmentWrite,
  type ExistingAttachmentRef,
} from './file-attachments.helper.js';

const existing: ExistingAttachmentRef[] = [
  {
    id: 'att-keep',
    kind: ATTACHMENT_KIND.field,
    fieldKey: 'docs',
    fileKey: 'local/Submissions/Docs/aaa-spec.pdf',
  },
  {
    id: 'att-gone',
    kind: ATTACHMENT_KIND.field,
    fieldKey: 'docs',
    fileKey: 'local/Submissions/Docs/old.pdf',
  },
];

const incoming: AttachmentWrite[] = [
  {
    kind: ATTACHMENT_KIND.field,
    fieldKey: 'docs',
    fileKey: 'local/Submissions/Docs/aaa-spec.pdf',
  },
  {
    kind: ATTACHMENT_KIND.field,
    fieldKey: 'docs',
    fileKey: 'local/Submissions/Docs/bbb-new.pdf',
  },
];

const plan = planAttachmentReuse(existing, incoming);

if (plan.ordered.length !== 2) {
  throw new Error(`expected 2 steps, got ${plan.ordered.length}`);
}
if (plan.ordered[0]?.action !== 'reuse' || plan.ordered[0].id !== 'att-keep') {
  throw new Error(`first should reuse att-keep: ${JSON.stringify(plan.ordered[0])}`);
}
if (plan.ordered[1]?.action !== 'create') {
  throw new Error(`second should create: ${JSON.stringify(plan.ordered[1])}`);
}
if (plan.deactivateIds.length !== 1 || plan.deactivateIds[0] !== 'att-gone') {
  throw new Error(`should deactivate att-gone: ${JSON.stringify(plan.deactivateIds)}`);
}

const unchanged = planAttachmentReuse(existing.slice(0, 1), [
  {
    kind: ATTACHMENT_KIND.field,
    fieldKey: 'docs',
    fileKey: 'local/Submissions/Docs/aaa-spec.pdf',
  },
]);
if (
  unchanged.ordered[0]?.action !== 'reuse' ||
  unchanged.deactivateIds.length !== 0
) {
  throw new Error(
    `unchanged save must reuse only: ${JSON.stringify(unchanged)}`,
  );
}

console.log('file-attachments.reuse.check: ok');
