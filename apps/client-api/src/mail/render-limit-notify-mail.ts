import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ejs from 'ejs';
import {
  LIMIT_NOTIFY_TYPE,
  type LimitNotifyType,
} from '../app/support/support.constants.js';

export type LimitNotifyMailVars = {
  adminName: string;
  tenantName: string;
  tenantSlug: string;
  raiserName: string;
  raiserEmail: string;
  message: string | null;
  ticketUrl: string | null;
};

export type LimitNotifyMailTemplate =
  | 'seat_limit'
  | 'memory_limit'
  | 'other_limit';

const SUBJECTS: Record<LimitNotifyMailTemplate, string> = {
  seat_limit: 'CLM: User seat limit reached',
  memory_limit: 'CLM: Storage / memory limit reached',
  other_limit: 'CLM: Support request from your tenant',
};

export function limitNotifyTemplateForType(
  type: LimitNotifyType,
): LimitNotifyMailTemplate {
  switch (type) {
    case LIMIT_NOTIFY_TYPE.SEAT:
      return 'seat_limit';
    case LIMIT_NOTIFY_TYPE.MEMORY:
      return 'memory_limit';
    case LIMIT_NOTIFY_TYPE.OTHER:
      return 'other_limit';
  }
}

function resolveTemplatesDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(here, 'templates'),
    join(here, 'mail', 'templates'),
    join(process.cwd(), 'mail', 'templates'),
    join(process.cwd(), 'src', 'mail', 'templates'),
    join(process.cwd(), 'apps', 'client-api', 'src', 'mail', 'templates'),
  ];
  for (const dir of candidates) {
    if (existsSync(join(dir, 'seat_limit.ejs'))) return dir;
  }
  throw new Error('Limit-notify mail templates directory not found');
}

export function renderLimitNotifyMail(
  template: LimitNotifyMailTemplate,
  vars: LimitNotifyMailVars,
): { subject: string; html: string; text: string } {
  const file = join(resolveTemplatesDir(), `${template}.ejs`);
  const source = readFileSync(file, 'utf8');
  const html = ejs.render(source, {
    adminName: vars.adminName || 'Admin',
    tenantName: vars.tenantName || 'Your tenant',
    tenantSlug: vars.tenantSlug || '',
    raiserName: vars.raiserName || 'A user',
    raiserEmail: vars.raiserEmail || '',
    message: vars.message,
    ticketUrl: vars.ticketUrl,
  });
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return { subject: SUBJECTS[template], html, text };
}
