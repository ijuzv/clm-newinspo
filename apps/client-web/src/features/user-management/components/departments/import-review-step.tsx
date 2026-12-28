import {
  TrashIcon,
} from '@heroicons/react/24/outline';
import { Button, Input } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { EntitySearch } from '../shared/entity-search.js';
import { umInputClass, umRowIconClass } from '../shared/um-styles.js';
import type { ImportDepartmentRowResult } from '../../api/types.js';

type EditableRow = {
  name: string;
  description: string;
  code?: string;
  errors?: string[];
};

type Props = {
  rows: EditableRow[];
  search: string;
  onSearchChange: (value: string) => void;
  onRowChange: (index: number, field: keyof EditableRow, value: string) => void;
  onRowDelete: (index: number) => void;
  validationRows?: ImportDepartmentRowResult[] | null;
  errorCount: number;
};

export function ImportReviewStep({
  rows,
  search,
  onSearchChange,
  onRowChange,
  onRowDelete,
  validationRows,
  errorCount,
}: Props) {
  const { t } = useTranslation();
  const q = search.trim().toLowerCase();
  const filtered = rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => {
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.description.toLowerCase().includes(q) ||
        (row.code ?? '').toLowerCase().includes(q)
      );
    });

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-base font-semibold">
          {t('userManagement:import.previewTitle')}
        </h2>
        <p className="text-brand-muted mt-1 text-sm">
          {t('userManagement:import.previewHint')}
        </p>
      </div>

      {validationRows == null ? (
        <div className="border-brand-border bg-brand-hover/50 text-brand-ink/70 rounded-xl border px-4 py-3 text-sm">
          {t('userManagement:import.pendingValidation')}
        </div>
      ) : errorCount === 0 ? (
        <div className="rounded-xl border border-success-400/60 bg-success-50/40 px-4 py-3 text-sm text-success-800 dark:bg-success-500/10 dark:text-success-200">
          {t('userManagement:import.noErrors')}
        </div>
      ) : (
        <div className="rounded-xl border border-danger-400/60 bg-danger-50/40 px-4 py-3 text-sm text-danger dark:bg-danger-500/10">
          {t('userManagement:import.errorCount', { count: errorCount })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <EntitySearch
          className="max-w-xs"
          value={search}
          onChange={onSearchChange}
        />
        <p className="text-brand-muted text-sm">
          {t('userManagement:import.total', { count: rows.length })}
        </p>
      </div>

      <div className="clm-scroll-table border-brand-border max-h-[60vh] rounded-xl border">
        <table className="min-w-[40rem] text-sm">
          <thead>
            <tr className="bg-brand-hover text-start">
              <th className="px-3 py-2.5 font-medium">#</th>
              <th className="px-3 py-2.5 font-medium">
                {t('userManagement:fields.name')}
              </th>
              <th className="px-3 py-2.5 font-medium">
                {t('userManagement:fields.description')}
              </th>
              <th className="px-3 py-2.5 font-medium">
                {t('userManagement:fields.code')}
              </th>
              <th className="px-3 py-2.5 font-medium">
                {t('userManagement:import.errors')}
              </th>
              <th className="px-3 py-2.5 font-medium">
                {t('userManagement:columns.actions')}
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(({ row, index }) => {
              const serverRow = validationRows?.find(
                (r) => r.row === index + 2,
              );
              const errors = serverRow?.errors ?? row.errors ?? [];
              const hasError = errors.length > 0;
              return (
                <tr
                  key={index}
                  className={
                    hasError
                      ? 'border-t border-danger-200/60 bg-danger-50/30'
                      : 'border-brand-border border-t'
                  }
                >
                  <td className="text-brand-muted px-3 py-2 align-top">
                    {index + 1}
                  </td>
                  <td className="px-3 py-2 align-top">
                    <Input
                      className={umInputClass}
                      value={row.name}
                      onChange={(e) =>
                        onRowChange(index, 'name', e.target.value)
                      }
                      aria-invalid={hasError}
                    />
                  </td>
                  <td className="px-3 py-2 align-top">
                    <Input
                      className={umInputClass}
                      value={row.description}
                      onChange={(e) =>
                        onRowChange(index, 'description', e.target.value)
                      }
                    />
                  </td>
                  <td className="text-brand-ink/70 px-3 py-2 align-top font-mono text-xs">
                    {serverRow?.code || row.code || '—'}
                  </td>
                  <td className="text-danger px-3 py-2 align-top text-xs">
                    {errors.length > 0 ? errors.join(' ') : '—'}
                  </td>
                  <td className="px-3 py-2 align-top">
                    <Button
                      size="sm"
                      variant="ghost"
                      isIconOnly
                      className="cursor-pointer rounded-lg text-danger"
                      aria-label={t('userManagement:import.deleteRow')}
                      onPress={() => onRowDelete(index)}
                    >
                      <TrashIcon className={umRowIconClass} />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
