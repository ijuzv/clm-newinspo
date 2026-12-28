import React from 'react';
import { useTranslation } from '@clm/language';
import { Card } from '../../form-builder/ui/card.js';
import type { GetFormSubmissionResult } from '../types.js';
import {
  ContractFieldValue,
  fieldCellClass,
  richtextHtml,
} from './contract-field-value.js';

type Props = {
  submission: GetFormSubmissionResult;
};

export function ContractDetailsCard({
  submission,
}: Props): React.ReactElement {
  const { t } = useTranslation();
  const fields = submission.details.filter((f) => f.type !== 'file');

  return (
    <Card className="border-brand-border shadow-md">
      <div className="px-4 pt-2.5 pb-1">
        <h2 className="text-sm font-semibold text-foreground">
          {t('contracts:contractDetails')}
        </h2>
      </div>
      <div className="px-4 pt-1 pb-3">
        {fields.length === 0 ? (
          <p className="text-sm text-brand-muted">
            {t('contracts:noDetailFields')}
          </p>
        ) : (
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {fields.map((field) => {
              const wide = richtextHtml(field.type, field.value) != null;
              return (
                <div
                  key={field.fieldKey}
                  className={fieldCellClass(wide)}
                >
                  <dt className="text-xs text-brand-muted">
                    {field.label || field.fieldKey}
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
  );
}
