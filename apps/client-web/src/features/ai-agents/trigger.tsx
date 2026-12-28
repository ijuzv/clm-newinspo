import { SparklesIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { PERMISSIONS, usePermission } from '../../lib/permissions/index.js';

type AiAgentsTriggerProps = {
  onClick: () => void;
};

export function AiAgentsTrigger({ onClick }: AiAgentsTriggerProps) {
  const { t } = useTranslation('aiAgents');
  const canViewAskAi = usePermission(PERMISSIONS.VIEW_ASK_AI_PAGE);
  const label = t('trigger', { defaultValue: 'Ask AI' });

  if (!canViewAskAi) return null;

  return (
    <button
      type="button"
      className="clm-ai-agents-trigger"
      aria-label={label}
      onClick={onClick}
    >
      <SparklesIcon className="size-4 shrink-0" aria-hidden />
      <span className="clm-ai-agents-trigger__label">{label}</span>
    </button>
  );
}
