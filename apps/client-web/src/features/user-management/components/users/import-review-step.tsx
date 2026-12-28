import {
  TrashIcon,
} from '@heroicons/react/24/outline';
import { Button, Input } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { EntitySearch } from '../shared/entity-search.js';
import { UmSelect, type UmSelectOption } from '../shared/um-select.js';
import { umInputClass, umRowIconClass } from '../shared/um-styles.js';
import type { ImportUserRowResult } from '../../api/types.js';

export type EditableUserImportRow = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  employeeId: string;
  departmentCode: string;
  roleCodes: string[];
  primaryManagerEmail: string;
  secondaryManagerEmail: string;
};

type Props = {
  rows: EditableUserImportRow[];
  search: string;
  onSearchChange: (value: string) => void;
  onRowChange: (
    index: number,
    field: keyof EditableUserImportRow,
    value: string | string[],
  ) => void;
  onRoleChange: (index: number, roleIndex: number, value: string) => void;
  onRowDelete: (index: number) => void;
  departmentOptions: UmSelectOption[];
  roleOptions: UmSelectOption[];
  managerOptions: UmSelectOption[];
  validationRows?: ImportUserRowResult[] | null;
  errorCount: number;
  /** When set, show seat-limit banner instead of the success state. */
  seatLimitExceeded?: boolean;
  seatAvailable?: number;
  seatNeeded?: number;
};

export function UserImportReviewStep({
  rows,
  search,
  onSearchChange,
  onRowChange,
  onRoleChange,
  onRowDelete,
  departmentOptions,
  roleOptions,
  managerOptions,
  validationRows,
  errorCount,
  seatLimitExceeded = false,
  seatAvailable = 0,
  seatNeeded = 0,
}: Props) {
  const { t } = useTranslation();
  const q = search.trim().toLowerCase();
  const filtered = rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => {
      if (!q) return true;
      return (
        row.firstName.toLowerCase().includes(q) ||
        row.lastName.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        row.departmentCode.toLowerCase().includes(q) ||
        row.roleCodes.some((c) => c.toLowerCase().includes(q))
      );
    });

  const roleSelectOptions: UmSelectOption[] = [
    { id: '', label: '—' },
    ...roleOptions,
  ];
  const managerSelectOptions: UmSelectOption[] = [
    { id: '', label: '—' },
    ...managerOptions,
  ];

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold">
          {t('userManagement:userImport.previewTitle')}
        </h2>
        <p className="text-brand-muted mt-1 text-sm">
          {t('userManagement:userImport.previewHint')}
        </p>
      </div>

      {validationRows == null ? (
        <div className="border-brand-border bg-brand-hover/50 text-brand-ink/70 rounded-xl border px-4 py-3 text-sm">
          {t('userManagement:userImport.pendingValidation')}
        </div>
      ) : seatLimitExceeded ? (
        <div className="rounded-xl border border-warning-400/60 bg-warning-50/40 px-4 py-3 text-sm text-warning-800 dark:bg-warning-500/10 dark:text-warning-200">
          {t('userManagement:userImport.seatExceededBanner', {
            available: seatAvailable,
            needed: seatNeeded,
          })}
        </div>
      ) : errorCount === 0 ? (
        <div className="rounded-xl border border-success-400/60 bg-success-50/40 px-4 py-3 text-sm text-success-800 dark:bg-success-500/10 dark:text-success-200">
          {t('userManagement:userImport.noErrors')}
        </div>
      ) : (
        <div className="rounded-xl border border-danger-400/60 bg-danger-50/40 px-4 py-3 text-sm text-danger dark:bg-danger-500/10">
          {t('userManagement:userImport.errorCount', { count: errorCount })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <EntitySearch
          className="max-w-xs"
          value={search}
          onChange={onSearchChange}
        />
        <p className="text-brand-muted text-sm">
          {t('userManagement:userImport.total', { count: rows.length })}
        </p>
      </div>

      <div className="clm-scroll-table border-brand-border max-h-[60vh] rounded-xl border">
        <table className="min-w-[88rem] text-sm">
          <thead>
            <tr className="bg-brand-hover text-start">
              <th className="px-2 py-2.5 font-medium">#</th>
              <th className="px-2 py-2.5 font-medium">
                {t('userManagement:fields.firstName')}
              </th>
              <th className="px-2 py-2.5 font-medium">
                {t('userManagement:fields.lastName')}
              </th>
              <th className="px-2 py-2.5 font-medium">
                {t('userManagement:fields.email')}
              </th>
              <th className="px-2 py-2.5 font-medium">
                {t('userManagement:fields.phone')}
              </th>
              <th className="px-2 py-2.5 font-medium">
                {t('userManagement:fields.employeeId')}
              </th>
              <th className="px-2 py-2.5 font-medium">
                {t('userManagement:fields.department')}
              </th>
              {[1, 2, 3, 4, 5].map((n) => (
                <th key={n} className="px-2 py-2.5 font-medium">
                  {t('userManagement:userImport.roleN', { n })}
                </th>
              ))}
              <th className="px-2 py-2.5 font-medium">
                {t('userManagement:fields.primaryManager')}
              </th>
              <th className="px-2 py-2.5 font-medium">
                {t('userManagement:fields.secondaryManager')}
              </th>
              <th className="px-2 py-2.5 font-medium">
                {t('userManagement:import.errors')}
              </th>
              <th className="px-2 py-2.5 font-medium">
                {t('userManagement:columns.actions')}
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(({ row, index }) => {
              const serverRow = validationRows?.find(
                (r) => r.row === index + 2,
              );
              const errors = serverRow?.errors ?? [];
              const hasError = errors.length > 0;
              const roles = [
                row.roleCodes[0] ?? '',
                row.roleCodes[1] ?? '',
                row.roleCodes[2] ?? '',
                row.roleCodes[3] ?? '',
                row.roleCodes[4] ?? '',
              ];
              return (
                <tr
                  key={index}
                  className={
                    hasError
                      ? 'border-t border-danger-200/60 bg-danger-50/30'
                      : 'border-brand-border border-t'
                  }
                >
                  <td className="text-brand-muted px-2 py-2 align-top">
                    {index + 1}
                  </td>
                  {(
                    [
                      'firstName',
                      'lastName',
                      'email',
                      'phone',
                      'employeeId',
                    ] as const
                  ).map((field) => (
                    <td
                      key={field}
                      className={
                        field === 'email'
                          ? 'min-w-52 px-2 py-2 align-top'
                          : 'min-w-32 px-2 py-2 align-top'
                      }
                    >
                      <Input
                        className={`${umInputClass} min-w-0 w-full`}
                        value={row[field]}
                        onChange={(e) =>
                          onRowChange(index, field, e.target.value)
                        }
                        aria-invalid={hasError}
                      />
                    </td>
                  ))}
                  <td className="min-w-40 px-2 py-2 align-top">
                    <UmSelect
                      value={row.departmentCode}
                      onChange={(v) =>
                        onRowChange(index, 'departmentCode', v)
                      }
                      options={departmentOptions}
                      placeholder={t(
                        'userManagement:placeholders.selectDepartment',
                      )}
                      error={hasError}
                      aria-label={t('userManagement:fields.department')}
                    />
                  </td>
                  {roles.map((role, roleIndex) => (
                    <td
                      key={roleIndex}
                      className="min-w-36 px-2 py-2 align-top"
                    >
                      <UmSelect
                        value={role}
                        onChange={(v) => onRoleChange(index, roleIndex, v)}
                        options={roleSelectOptions}
                        placeholder={t('userManagement:userImport.roleN', {
                          n: roleIndex + 1,
                        })}
                        aria-label={t('userManagement:userImport.roleN', {
                          n: roleIndex + 1,
                        })}
                      />
                    </td>
                  ))}
                  <td className="min-w-48 px-2 py-2 align-top">
                    <UmSelect
                      value={row.primaryManagerEmail}
                      onChange={(v) =>
                        onRowChange(index, 'primaryManagerEmail', v)
                      }
                      options={managerSelectOptions}
                      placeholder={t(
                        'userManagement:placeholders.selectManager',
                      )}
                      aria-label={t('userManagement:fields.primaryManager')}
                    />
                  </td>
                  <td className="min-w-48 px-2 py-2 align-top">
                    <UmSelect
                      value={row.secondaryManagerEmail}
                      onChange={(v) =>
                        onRowChange(index, 'secondaryManagerEmail', v)
                      }
                      options={managerSelectOptions}
                      placeholder={t(
                        'userManagement:placeholders.selectManager',
                      )}
                      aria-label={t('userManagement:fields.secondaryManager')}
                    />
                  </td>
                  <td className="text-danger max-w-56 px-2 py-2 align-top text-xs">
                    {errors.length > 0 ? errors.join(' ') : '—'}
                  </td>
                  <td className="px-2 py-2 align-top">
                    <Button
                      size="sm"
                      variant="ghost"
                      isIconOnly
                      className="cursor-pointer rounded-lg text-danger"
                      aria-label={t('userManagement:userImport.deleteRow')}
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
