import { useTranslation } from '@clm/language';
import { formatEnum } from '../lib/format-field-value.js';
import type { RfpProposalStatus } from '../lib/types.js';
import type {
  SimClarificationStatus,
  SimInvitationStatus,
  SimProposalStatus,
  SimRecommendation,
  SimVendorRowStatus,
} from '../lib/rfp-lifecycle-sim.js';

const PENDING_APPROVAL_CLASS =
  'border-yellow-200 bg-yellow-50 text-yellow-700 dark:border-yellow-800 dark:bg-yellow-950/35 dark:text-yellow-200';
const REFER_BACK_CLASS =
  'border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-800 dark:bg-orange-950/35 dark:text-orange-200';
const UNDER_EVALUATION_CLASS =
  'border-violet-200 bg-violet-50 text-violet-900 dark:border-violet-800 dark:bg-violet-950/35 dark:text-violet-200';

const rfpStatusClass: Record<string, string> = {
  draft:
    'border-brand-border bg-brand-hover text-brand-ink/80 dark:border-brand-border dark:bg-brand-hover dark:text-brand-ink',
  'pending approval': PENDING_APPROVAL_CLASS,
  pending_approval: PENDING_APPROVAL_CLASS,
  published:
    'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/35 dark:text-sky-200',
  open: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/35 dark:text-sky-200',
  'refer back': REFER_BACK_CLASS,
  refer_back: REFER_BACK_CLASS,
  'under evaluation': UNDER_EVALUATION_CLASS,
  under_evaluation: UNDER_EVALUATION_CLASS,
  awarded:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/35 dark:text-emerald-200',
  rejected:
    'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/35 dark:text-red-300',
  cancelled: 'border-brand-border bg-brand-border text-brand-ink/70',
  closed: 'border-brand-border bg-brand-border text-brand-ink/80',
  no_proposals_received: 'border-brand-border bg-brand-border text-brand-ink/80',
};

const STATUS_FALLBACK =
  'border-brand-border bg-brand-hover text-brand-ink/70 dark:border-brand-border dark:bg-brand-hover dark:text-brand-ink/45';

const PROPOSAL_SKY =
  'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/35 dark:text-sky-200';
const PROPOSAL_EMERALD =
  'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/35 dark:text-emerald-200';
const PROPOSAL_RED =
  'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/35 dark:text-red-300';
const PROPOSAL_AMBER =
  'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-200';
const PROPOSAL_VIOLET =
  'border-violet-200 bg-violet-50 text-violet-900 dark:border-violet-800 dark:bg-violet-950/35 dark:text-violet-200';
const PROPOSAL_YELLOW =
  'border-yellow-200 bg-yellow-50 text-yellow-700 dark:border-yellow-800 dark:bg-yellow-950/35 dark:text-yellow-200';
const PROPOSAL_INDIGO =
  'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/35 dark:text-indigo-200';
const PROPOSAL_NEUTRAL =
  'border-brand-border bg-brand-hover text-brand-ink/70 dark:border-brand-border dark:bg-brand-hover dark:text-brand-ink/70';
const PROPOSAL_NEUTRAL_MUTED =
  'border-brand-border bg-brand-hover text-brand-muted dark:border-brand-border dark:bg-brand-hover dark:text-brand-ink/45';

const proposalStatusClass: Record<string, string> = {
  invited: PROPOSAL_NEUTRAL,
  in_progress: PROPOSAL_AMBER,
  submitted: PROPOSAL_SKY,
  selected: PROPOSAL_EMERALD,
  not_selected: PROPOSAL_NEUTRAL_MUTED,
  draft: PROPOSAL_NEUTRAL,
  open: PROPOSAL_SKY,
  pending_approval: PROPOSAL_YELLOW,
  'pending approval': PROPOSAL_YELLOW,
  under_review: PROPOSAL_VIOLET,
  'under review': PROPOSAL_VIOLET,
  shortlisted: PROPOSAL_INDIGO,
  rejected: PROPOSAL_RED,
  cancelled: PROPOSAL_RED,
  withdrawn: PROPOSAL_NEUTRAL_MUTED,
  declined: PROPOSAL_RED,
  need_clarification: PROPOSAL_AMBER,
  'need clarification': PROPOSAL_AMBER,
  completed: PROPOSAL_EMERALD,
};

function proposalStatusTone(status: string | null | undefined): string {
  const key = (status ?? '').trim().toLowerCase();
  if (!key) return STATUS_FALLBACK;
  return (
    proposalStatusClass[key] ??
    proposalStatusClass[key.replace(/ /g, '_')] ??
    proposalStatusClass[key.replace(/_/g, ' ')] ??
    STATUS_FALLBACK
  );
}

export function RfpStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  const statusKey = status.trim().toLowerCase().replace(/ /g, '_');
  const fallbackLabel = formatEnum(status).replace(/\b\w/g, (char) =>
    char.toUpperCase(),
  );
  const label = t(`rfp:status.${statusKey}`, { defaultValue: fallbackLabel });
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${rfpStatusClass[statusKey] ?? rfpStatusClass[status.trim().toLowerCase()] ?? STATUS_FALLBACK}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full bg-current opacity-70"
        aria-hidden
      />
      {label}
    </span>
  );
}

export function ProposalStatusBadge({
  status,
}: {
  status: RfpProposalStatus | SimProposalStatus | string | null;
}) {
  const { t } = useTranslation();
  if (!status || status === 'none') {
    return <span className="text-sm text-brand-ink/45">—</span>;
  }
  const statusKey = status.trim().toLowerCase().replace(/ /g, '_');
  const tone = proposalStatusTone(status);
  const fallbackLabel = formatEnum(status);
  const label = t(`rfp:proposalStatus.${statusKey}`, {
    defaultValue: fallbackLabel,
  });
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tone}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full bg-current opacity-70"
        aria-hidden
      />
      {label}
    </span>
  );
}

const invitationClass: Record<SimInvitationStatus, string> = {
  not_invited: 'border-brand-border bg-brand-hover text-brand-muted',
  responded:
    'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/35 dark:text-sky-200',
  declined:
    'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/35 dark:text-red-300',
};

export function InvitationStatusBadge({ status }: { status: SimInvitationStatus }) {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase ${invitationClass[status]}`}
    >
      {t(`rfp:sim.invitation.${status}`)}
    </span>
  );
}

const clarificationClass: Record<SimClarificationStatus, string> = {
  open: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/35 dark:text-amber-200',
  closed: 'border-brand-border bg-brand-hover text-brand-ink/70',
};

export function ClarificationStatusBadge({
  status,
}: {
  status: SimClarificationStatus;
}) {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase ${clarificationClass[status]}`}
    >
      {t(`rfp:sim.clarificationStatus.${status}`)}
    </span>
  );
}

const recommendationClass: Record<SimRecommendation, string> = {
  recommend:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/35 dark:text-emerald-200',
  do_not_recommend:
    'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/35 dark:text-red-300',
  no_recommendation: 'border-brand-border bg-brand-hover text-brand-ink/70',
};

export function RecommendationBadge({
  value,
}: {
  value: SimRecommendation | null;
}) {
  const { t } = useTranslation();
  if (!value) {
    return (
      <span className="text-sm text-brand-ink/45">
        {t('rfp:sim.recommendation.pending')}
      </span>
    );
  }
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${recommendationClass[value]}`}
    >
      {t(`rfp:sim.recommendation.${value}`)}
    </span>
  );
}

const vendorRowStatusClass: Record<SimVendorRowStatus, string> = {
  not_invited: 'border-brand-border bg-brand-hover text-brand-muted',
  viewed:
    'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/35 dark:text-sky-200',
  declined:
    'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/35 dark:text-red-300',
  submitted:
    'border-violet-200 bg-violet-50 text-violet-900 dark:border-violet-800 dark:bg-violet-950/35 dark:text-violet-200',
  selected:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/35 dark:text-emerald-200',
  not_selected: 'border-brand-border bg-brand-hover text-brand-muted',
};

export function VendorRowStatusBadge({ status }: { status: SimVendorRowStatus }) {
  const { t } = useTranslation();
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase ${vendorRowStatusClass[status]}`}
    >
      {t(`rfp:sim.vendorStatus.${status}`)}
    </span>
  );
}
