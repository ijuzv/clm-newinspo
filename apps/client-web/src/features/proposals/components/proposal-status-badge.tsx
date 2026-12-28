import { useTranslation } from '@clm/language';
import { Badge } from '../../form-builder/ui/badge.js';
import { cn } from '../../form-builder/lib/utils.js';
import {
  normalizeProposalStatus,
  proposalStatusTone,
} from '../lib/proposal-status-tone.js';

export function ProposalStatusBadge({ status }: { status?: string | null }) {
  const { t } = useTranslation();
  const key = normalizeProposalStatus(status);
  const tone = proposalStatusTone(status);
  const label = t(`proposals:status.${key}`, {
    defaultValue: key.replace(/_/g, ' '),
  });

  return (
    <Badge
      variant="tone"
      className={cn('shrink-0', tone.badge)}
    >
      {label}
    </Badge>
  );
}
