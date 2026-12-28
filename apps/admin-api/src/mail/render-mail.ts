import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ejs from 'ejs';

export type TenantMailVars = {
  name?: string;
  displayId?: string;
  slug?: string;
  email?: string;
  plan?: string | null;
  region?: string | null;
  reason?: string | null;
  actionUrl?: string | null;
};

export type TenantMailTemplate =
  | 'invite'
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'clarification'
  | 'active'
  | 'provisioned_activate';

const SUBJECTS: Record<TenantMailTemplate, string> = {
  invite: 'You are invited to CLM',
  pending_review: 'Tenant registration pending review',
  approved: 'Tenant approved — provisioning queued',
  rejected: 'Tenant registration not approved',
  clarification: 'Clarification needed for your registration',
  active: 'Your CLM tenant is active',
  provisioned_activate: 'Provisioning complete — ready to activate',
};

function resolveTemplatesDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(here, 'templates'),
    join(here, 'mail', 'templates'),
    join(process.cwd(), 'mail', 'templates'),
    join(process.cwd(), 'src', 'mail', 'templates'),
    join(process.cwd(), 'apps', 'admin-api', 'src', 'mail', 'templates'),
  ];
  for (const dir of candidates) {
    if (existsSync(join(dir, 'invite.ejs'))) return dir;
  }
  throw new Error('Tenant mail templates directory not found');
}

export function renderTenantMail(
  template: TenantMailTemplate,
  vars: TenantMailVars,
): { subject: string; html: string } {
  const file = join(resolveTemplatesDir(), `${template}.ejs`);
  const source = readFileSync(file, 'utf8');
  const html = ejs.render(source, {
    name: vars.name ?? '',
    displayId: vars.displayId ?? '',
    slug: vars.slug ?? '',
    email: vars.email ?? '',
    plan: vars.plan ?? null,
    region: vars.region ?? null,
    reason: vars.reason ?? null,
    actionUrl: vars.actionUrl ?? null,
  });
  return { subject: SUBJECTS[template], html };
}
