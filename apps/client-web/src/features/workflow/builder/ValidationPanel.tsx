import { useTranslation } from '@clm/language';
import type { WorkflowValidationIssue } from '@clm/workflow';
import { cn } from '../../form-builder/lib/utils.js';

export function ValidationPanel({
  issues,
  isLoading,
}: {
  issues: WorkflowValidationIssue[];
  isLoading?: boolean;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-brand-border px-3 py-2">
        <span className="text-xs font-semibold">
          {t('workflow:validation')}
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 text-xs">
        {isLoading && <p className="text-brand-muted">{t('common:loading')}</p>}
        {!isLoading && !issues.length && (
          <p className="text-success">{t('workflow:validationOk')}</p>
        )}
        <ul className="space-y-1">
          {issues.map((issue, i) => (
            <li
              key={i}
              className={cn(
                'rounded px-2 py-1',
                issue.level === 'error'
                  ? 'bg-danger/10 text-danger'
                  : 'bg-warning/10 text-warning-700',
              )}
            >
              <span className="font-medium">{issue.level}</span>:{' '}
              {issue.message}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
