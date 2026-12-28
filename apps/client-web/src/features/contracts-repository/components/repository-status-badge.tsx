import {
  CheckCircleIcon,
  ClockIcon,
  ExclamationCircleIcon,
  NoSymbolIcon,
  PencilSquareIcon,
} from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { Badge } from '../../form-builder/ui/badge.js';
import { repositoryLifecycleTone } from '../lib/repository-lifecycle-tone.js';
import type { RepositoryLifecycleStatus } from '../lib/repository-types.js';

function StatusIcon({
  status,
}: {
  status: RepositoryLifecycleStatus;
}) {
  const className = 'h-3.5 w-3.5 shrink-0';
  switch (status) {
    case 'active':
      return <CheckCircleIcon className={className} aria-hidden />;
    case 'upcoming':
    case 'renewal':
      return <ClockIcon className={className} aria-hidden />;
    case 'amended':
      return <PencilSquareIcon className={className} aria-hidden />;
    case 'suspended':
      return <NoSymbolIcon className={className} aria-hidden />;
    case 'expired':
    case 'cancelled':
      return <ExclamationCircleIcon className={className} aria-hidden />;
    default:
      return <PencilSquareIcon className={className} aria-hidden />;
  }
}

export function RepositoryStatusBadge({
  status,
  showIcon = true,
}: {
  status: RepositoryLifecycleStatus;
  showIcon?: boolean;
}) {
  const { t } = useTranslation();
  const tone = repositoryLifecycleTone(status);

  return (
    <Badge
      variant="tone"
      className={`inline-flex shrink-0 items-center gap-1 capitalize ${tone.badge}`}
    >
      {showIcon ? <StatusIcon status={status} /> : null}
      {t(`contractRepository:status.${status}`, { defaultValue: status })}
    </Badge>
  );
}
