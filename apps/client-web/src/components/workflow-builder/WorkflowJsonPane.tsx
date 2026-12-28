import type { MetadataWorkflow } from '@clm/workflow';
import { useTranslation } from '@clm/language';
import { useMemo, useState } from 'react';
import { Button } from '../../features/form-builder/ui/button.js';
import { Card } from '../../features/form-builder/ui/card.js';
import { HelpTip, wf } from './workflow-ui.js';
import { ClipboardDocumentIcon, CheckIcon } from '@heroicons/react/24/outline';
import { cn } from '../../features/form-builder/lib/utils.js';
import { toast } from '../../features/form-builder/lib/toast.js';

/**
 * Full workflow payload as persisted / returned by the API save shape.
 */
export function buildWorkflowJsonPayload(input: {
  id?: string;
  name: string;
  description?: string;
  formId?: string | null;
  status?: 'draft' | 'published';
  metadataWorkflow: MetadataWorkflow;
}) {
  return {
    id: input.id ?? null,
    name: input.name,
    description: input.description ?? '',
    formId: input.formId || null,
    status: input.status ?? 'draft',
    metadataWorkflow: input.metadataWorkflow,
  };
}

export function WorkflowJsonPane({
  id,
  name,
  description,
  formId,
  status,
  workflow,
}: {
  id?: string;
  name: string;
  description: string;
  formId?: string | null;
  status?: 'draft' | 'published';
  workflow: MetadataWorkflow;
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const payload = useMemo(
    () =>
      buildWorkflowJsonPayload({
        id,
        name,
        description,
        formId,
        status,
        metadataWorkflow: workflow,
      }),
    [id, name, description, formId, status, workflow],
  );

  const pretty = useMemo(() => JSON.stringify(payload, null, 2), [payload]);

  async function copyJson() {
    try {
      await navigator.clipboard.writeText(pretty);
      setCopied(true);
      toast.success(t('workflow:jsonCopied'));
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error(t('workflow:jsonCopyFailed'));
    }
  }

  return (
    <div className="clm-builder-content mx-auto max-w-4xl">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-brand-border bg-brand-hover/50 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-semibold text-foreground">
                {t('workflow:jsonTitle')}
              </h3>
              <HelpTip text={t('workflow:jsonHint')} />
            </div>
            <p className={cn('mt-0.5', wf.caption)}>
              {t('workflow:jsonDescription')}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1.5"
            onClick={copyJson}
          >
            {copied ? (
              <CheckIcon className={wf.icon} />
            ) : (
              <ClipboardDocumentIcon className={wf.icon} />
            )}
            {copied ? t('workflow:jsonCopiedShort') : t('workflow:jsonCopy')}
          </Button>
        </div>
        <pre className="max-h-[min(70vh,40rem)] overflow-auto bg-slate-950 p-4 text-[11px] leading-relaxed text-slate-100 sm:p-5">
          <code>{pretty}</code>
        </pre>
      </Card>
    </div>
  );
}
