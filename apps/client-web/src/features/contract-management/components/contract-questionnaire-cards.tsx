import React from 'react';
import { useTranslation } from '@clm/language';
import { Card } from '../../form-builder/ui/card.js';
import type { FormSubmissionQuestionnaire } from '../types.js';
import {
  ContractFieldValue,
  fieldCellClass,
  richtextHtml,
} from './contract-field-value.js';

type Props = {
  questionnaires: FormSubmissionQuestionnaire[];
};

function statusLabel(status: string): string {
  const raw = status.trim();
  if (!raw) return raw;
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function ContractQuestionnaireCards({
  questionnaires,
}: Props): React.ReactElement | null {
  const { t } = useTranslation();

  if (!questionnaires?.length) return null;

  return (
    <div className="space-y-2">
      {questionnaires.map((q) => (
        <Card
          key={`${q.approvalId}-${q.formTemplateId ?? 'q'}`}
          className="border-brand-border shadow-md"
        >
          <div className="px-4 pt-2.5 pb-1">
            <h2 className="text-sm font-semibold text-foreground">
              {q.levelOrder != null
                ? t('contracts:questionnaireTemplateTitle', {
                    step: q.levelOrder,
                    status: statusLabel(q.approvalStatus),
                  })
                : t('contracts:tabQuestionnaires')}
            </h2>
          </div>
          <div className="px-4 pt-1 pb-3">
            {q.fields.length === 0 ? (
              <p className="text-sm text-brand-muted">
                {t('contracts:noQuestionnaires')}
              </p>
            ) : (
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                {q.fields.map((field, index) => {
                  const wide = richtextHtml(field.type, field.value) != null;
                  return (
                    <div
                      key={`${q.approvalId}-${field.fieldKey ?? index}`}
                      className={fieldCellClass(wide)}
                    >
                      <dt className="text-xs text-brand-muted">
                        {field.label || field.fieldKey || '—'}
                      </dt>
                      <dd className="mt-0.5 break-words text-sm font-medium text-foreground">
                        <ContractFieldValue
                          type={field.type}
                          value={field.value}
                          displayValue={field.displayValue}
                        />
                      </dd>
                    </div>
                  );
                })}
              </dl>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}
