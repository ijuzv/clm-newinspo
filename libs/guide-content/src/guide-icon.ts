import type { ComponentType, SVGProps } from 'react';
import {
  AcademicCapIcon,
  BanknotesIcon,
  BellAlertIcon,
  BookOpenIcon,
  BuildingOffice2Icon,
  ChartBarIcon,
  ChatBubbleLeftRightIcon,
  CheckBadgeIcon,
  ClipboardDocumentListIcon,
  Cog6ToothIcon,
  CpuChipIcon,
  DocumentTextIcon,
  FolderOpenIcon,
  LightBulbIcon,
  MapIcon,
  PencilSquareIcon,
  PuzzlePieceIcon,
  QuestionMarkCircleIcon,
  RocketLaunchIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UserGroupIcon,
  ArrowPathIcon,
  ScaleIcon,
} from '@heroicons/react/24/outline';

export type GuideIcon = ComponentType<SVGProps<SVGSVGElement>>;

/** First match wins, so more specific topics come before generic ones. */
const KEYWORD_ICONS: { icon: GuideIcon; keywords: string[] }[] = [
  { icon: RocketLaunchIcon, keywords: ['getting started', 'get started', 'onboard', 'welcome', 'intro', 'quick start', 'basics'] },
  { icon: ArrowPathIcon, keywords: ['renew', 'workflow', 'process', 'lifecycle', 'automation'] },
  { icon: CheckBadgeIcon, keywords: ['approv', 'review', 'sign', 'e-sign', 'esign'] },
  { icon: ClipboardDocumentListIcon, keywords: ['rfp', 'proposal', 'tender', 'bid', 'evaluation', 'procure'] },
  { icon: DocumentTextIcon, keywords: ['contract', 'agreement', 'clause', 'template', 'document', 'nda', 'msa'] },
  { icon: BanknotesIcon, keywords: ['payment', 'invoice', 'budget', 'finance', 'billing', 'price', 'cost'] },
  { icon: BuildingOffice2Icon, keywords: ['vendor', 'supplier', 'organisation', 'organization', 'company', 'department'] },
  { icon: ScaleIcon, keywords: ['legal', 'compliance', 'policy', 'policies', 'regulat'] },
  { icon: ShieldCheckIcon, keywords: ['security', 'permission', 'access', 'privacy', 'role', 'password'] },
  { icon: ChartBarIcon, keywords: ['report', 'analytics', 'dashboard', 'insight', 'metric'] },
  { icon: BellAlertIcon, keywords: ['notification', 'alert', 'reminder', 'email'] },
  { icon: UserGroupIcon, keywords: ['user', 'team', 'member', 'people', 'account', 'profile'] },
  { icon: CpuChipIcon, keywords: ['ai', 'assistant', 'integration', 'api', 'sync'] },
  { icon: Cog6ToothIcon, keywords: ['setting', 'config', 'setup', 'admin', 'preference'] },
  { icon: PencilSquareIcon, keywords: ['form', 'create', 'edit', 'builder'] },
  { icon: ChatBubbleLeftRightIcon, keywords: ['chat', 'support', 'contact', 'help'] },
  { icon: QuestionMarkCircleIcon, keywords: ['faq', 'question', 'troubleshoot'] },
  { icon: LightBulbIcon, keywords: ['tip', 'best practice', 'trick', 'how to'] },
];

const FALLBACK_ICONS: GuideIcon[] = [
  BookOpenIcon,
  AcademicCapIcon,
  FolderOpenIcon,
  MapIcon,
  PuzzlePieceIcon,
  SparklesIcon,
  LightBulbIcon,
];

/** Short keywords (<= 3 chars) must match a whole word so "ai" doesn't hit "maintain". */
function matches(title: string, keyword: string): boolean {
  if (keyword.length > 3) return title.includes(keyword);
  return new RegExp(`\\b${keyword}\\b`).test(title);
}

/** Stable string hash (djb2) so a title always maps to the same fallback icon. */
function hash(value: string): number {
  let h = 5381;
  for (let i = 0; i < value.length; i += 1) h = ((h << 5) + h + value.charCodeAt(i)) >>> 0;
  return h;
}

export function guideIcon(title: string | null | undefined): GuideIcon {
  const text = (title ?? '').toLowerCase().trim();
  const hit = KEYWORD_ICONS.find((entry) => entry.keywords.some((k) => matches(text, k)));
  return hit?.icon ?? FALLBACK_ICONS[hash(text) % FALLBACK_ICONS.length];
}

export const GUIDE_ICON_INTERNALS = { KEYWORD_ICONS, FALLBACK_ICONS };
