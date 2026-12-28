import { useState } from 'react';
import { Button, Input } from '@heroui/react';
import { useTranslation } from '@clm/language';
import {
  PermissionGate,
  usePermission,
} from '../../../lib/permissions/index.js';
import { PERMISSIONS } from '../../../lib/permissions/constants.js';
import {
  umFormSectionClass,
  umInputClass,
} from '../../user-management/components/shared/um-styles.js';
import {
  toastError,
  toastSuccess,
} from '../../user-management/components/shared/toast-feedback.js';
import { useConfigurationsMutations } from '../api/queries.js';
import type { ScheduledTrigger } from '../api/types.js';

function clampOffsetDays(n: number): number {
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.trunc(n));
}

/** `contract_renewal` / `contractEndDate` → "Contract renewal" / "Contract end date". */
function humanizeCode(code: string): string {
  const words = code
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_\-.]+/g, ' ')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const pillClass =
  'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium';

type Props = {
  triggers: ScheduledTrigger[];
};

export function TriggersPanel({ triggers }: Props) {
  const { t } = useTranslation();
  const canEdit = usePermission(PERMISSIONS.EDIT_CONFIGURATIONS_PAGE);
  const { updateTrigger } = useConfigurationsMutations();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [offsetDays, setOffsetDays] = useState(1);
  const label = (group: 'types' | 'entities' | 'anchors' | 'actions', code: string) =>
    t(`configurations:triggers.${group}.${code}`, { defaultValue: humanizeCode(code) });

  const startEdit = (row: ScheduledTrigger) => {
    setEditingId(row.id);
    setOffsetDays(clampOffsetDays(row.offsetDays));
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const onSave = async (id: string) => {
    try {
      await updateTrigger.mutateAsync({
        id,
        body: { offsetDays: clampOffsetDays(offsetDays) },
      });
      toastSuccess(t('configurations:saved'));
      setEditingId(null);
    } catch (e) {
      toastError(e instanceof Error ? e.message : t('configurations:saveFailed'));
    }
  };

  const busy = updateTrigger.isPending;

  return (
    <div className="space-y-4">
      <section className={`${umFormSectionClass} space-y-4`}>
        <div>
          <h2 className="clm-section-title">
            {t('configurations:triggers.title')}
          </h2>
          <p className="mt-0.5 text-sm text-brand-ink/60">
            {t('configurations:triggers.hint')}
          </p>
        </div>

        <div className="clm-scroll-table max-h-full rounded-lg border border-brand-border">
          <table className="min-w-[42rem] text-start text-sm">
            <thead className="bg-brand-hover/40 text-brand-ink/70">
              <tr>
                <th className="px-3 py-2 font-medium">
                  {t('configurations:triggers.columns.type')}
                </th>
                <th className="px-3 py-2 font-medium">
                  {t('configurations:triggers.columns.action')}
                </th>
                <th className="px-3 py-2 font-medium">
                  {t('configurations:triggers.columns.offset')}
                </th>
                <th className="px-3 py-2 font-medium">
                  {t('configurations:triggers.columns.active')}
                </th>
                {canEdit ? (
                  <th className="px-3 py-2 font-medium">
                    {t('configurations:triggers.columns.actions')}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {triggers.length === 0 ? (
                <tr>
                  <td
                    colSpan={canEdit ? 5 : 4}
                    className="px-3 py-4 text-brand-ink/50"
                  >
                    {t('configurations:triggers.empty')}
                  </td>
                </tr>
              ) : (
                triggers.map((row) => (
                  <tr
                    key={row.id}
                    className="border-t border-brand-border text-brand-ink"
                  >
                    <td className="px-3 py-2.5">
                      <div className="font-medium">{label('types', row.triggerType)}</div>
                      <div className="text-xs text-brand-ink/50">
                        {label('entities', row.entityType)} · {label('anchors', row.anchorField)}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`${pillClass} border-primary/25 bg-primary/5 text-primary`}>
                        {label('actions', row.action)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      {editingId === row.id ? (
                        <div className="flex max-w-[16rem] items-center gap-2">
                          <Input
                            type="number"
                            min={1}
                            step={1}
                            inputMode="numeric"
                            className={`${umInputClass} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
                            value={String(offsetDays)}
                            onKeyDown={(e) => {
                              if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                                e.preventDefault();
                              }
                            }}
                            onWheel={(e) => {
                              e.currentTarget.blur();
                            }}
                            onChange={(e) => {
                              setOffsetDays(
                                clampOffsetDays(Number(e.target.value) || 0),
                              );
                            }}
                          />
                          <span className="text-brand-ink/60 whitespace-nowrap">
                            {t('configurations:triggers.daysBeforeSuffix')}
                          </span>
                        </div>
                      ) : (
                        t('configurations:triggers.daysBefore', {
                          count: row.offsetDays,
                        })
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`${pillClass} ${
                          row.isActive
                            ? 'border-success/30 bg-success/10 text-success'
                            : 'border-brand-border bg-brand-hover text-brand-ink/60'
                        }`}
                      >
                        {row.isActive
                          ? t('configurations:syncJobs.yes')
                          : t('configurations:syncJobs.no')}
                      </span>
                    </td>
                    {canEdit ? (
                      <td className="px-3 py-2.5">
                        {editingId === row.id ? (
                          <div className="flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              variant="primary"
                              className="cursor-pointer rounded-lg"
                              isDisabled={busy}
                              onPress={() => void onSave(row.id)}
                            >
                              {t('configurations:save')}
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              className="cursor-pointer rounded-lg"
                              isDisabled={busy}
                              onPress={cancelEdit}
                            >
                              {t('configurations:triggers.cancel')}
                            </Button>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="cursor-pointer rounded-lg"
                            onPress={() => startEdit(row)}
                          >
                            {t('configurations:triggers.edit')}
                          </Button>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <PermissionGate permission={PERMISSIONS.EDIT_CONFIGURATIONS_PAGE}>
        <p className="text-sm text-brand-ink/60">
          {t('configurations:triggers.formHint')}
        </p>
      </PermissionGate>
    </div>
  );
}
