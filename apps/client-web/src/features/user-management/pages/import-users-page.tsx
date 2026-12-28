import { useEffect, useMemo, useState } from 'react';
import { UsersIcon } from '@heroicons/react/24/outline';
import { Button, Surface } from '@heroui/react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { PageHeader } from '../../../components/layout/page.js';
import { FeatureScrollPage } from '../../rfp-management/components/procurement-ui.js';
import {
  userManagementApi,
  apiErrorMessage,
} from '../api/user-management-api.js';
import type { ImportUserRowResult } from '../api/types.js';
import { useInvalidateUm } from '../api/queries.js';
import {
  downloadUserImportTemplate,
  parseUserImportFile,
  type CodeOption,
  type ManagerOption,
} from '../lib/user-import.js';
import { UserImportUploadStep } from '../components/users/import-upload-step.js';
import {
  UserImportReviewStep,
  type EditableUserImportRow,
} from '../components/users/import-review-step.js';
import {
  SeatLimitModal,
  type SeatLimitVariant,
} from '../components/users/seat-limit-modal.js';
import { toastError, toastSuccess } from '../components/shared/toast-feedback.js';
import type { UmSelectOption } from '../components/shared/um-select.js';
import { useProfileStore } from '../../../lib/profile/store.js';
import {
  getUserSeats,
  importExceedsSeats,
} from '../../../lib/profile/capacity.js';
import { refreshUserSeats } from '../lib/seat-limit.js';

type Step = 'upload' | 'review';

function toPayload(rows: EditableUserImportRow[]) {
  return rows.map((r) => ({
    firstName: r.firstName,
    lastName: r.lastName,
    email: r.email,
    phone: r.phone,
    employeeId: r.employeeId || undefined,
    departmentCode: r.departmentCode,
    roleCodes: r.roleCodes.filter(Boolean),
    primaryManagerEmail: r.primaryManagerEmail || undefined,
    secondaryManagerEmail: r.secondaryManagerEmail || undefined,
  }));
}

export function ImportUsersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const invalidate = useInvalidateUm();
  const [step, setStep] = useState<Step>('upload');
  const [rows, setRows] = useState<EditableUserImportRow[]>([]);
  const [search, setSearch] = useState('');
  const [validationRows, setValidationRows] = useState<
    ImportUserRowResult[] | null
  >(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isPreparingTemplate, setIsPreparingTemplate] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [departmentOptions, setDepartmentOptions] = useState<CodeOption[]>([]);
  const [roleOptions, setRoleOptions] = useState<CodeOption[]>([]);
  const [managerOptions, setManagerOptions] = useState<ManagerOption[]>([]);
  const capacity = useProfileStore((s) => s.capacity);
  const [seatModal, setSeatModal] = useState<{
    variant: SeatLimitVariant;
    available?: number;
    needed?: number;
  } | null>(null);

  const seats = useMemo(() => getUserSeats(capacity), [capacity]);
  const seatExceeded = importExceedsSeats(capacity, rows.length);

  const errorCount = useMemo(() => {
    if (!validationRows) return 0;
    return validationRows.filter((r) => r.errors.length > 0).length;
  }, [validationRows]);

  useEffect(() => {
    void (async () => {
      const latest = await refreshUserSeats();
      if (!latest.canAdd) {
        setSeatModal({ variant: 'import' });
      }
    })();
  }, []);

  // When row count drops below available seats, clear overflow modal.
  useEffect(() => {
    if (!seatExceeded && seatModal?.variant === 'importOverflow') {
      setSeatModal(null);
    }
  }, [seatExceeded, seatModal?.variant]);

  const departmentSelectOptions = useMemo<UmSelectOption[]>(
    () =>
      departmentOptions.map((d) => ({
        id: d.code,
        label: d.name,
      })),
    [departmentOptions],
  );

  const roleSelectOptions = useMemo<UmSelectOption[]>(
    () =>
      roleOptions.map((r) => ({
        id: r.code,
        label: r.name,
      })),
    [roleOptions],
  );

  const managerSelectOptions = useMemo<UmSelectOption[]>(
    () =>
      managerOptions.map((m) => ({
        id: m.email,
        label: `${m.name} (${m.email})`,
      })),
    [managerOptions],
  );

  useEffect(() => {
    void (async () => {
      try {
        const [departments, roles, managers] = await Promise.all([
          userManagementApi.departments.list({
            pageSize: 100,
            status: 'active',
            sortBy: 'name',
            sortOrder: 'asc',
          }),
          userManagementApi.roles.list({
            pageSize: 100,
            status: 'active',
            sortBy: 'name',
            sortOrder: 'asc',
          }),
          userManagementApi.users.options({
            status: 'active',
            pageSize: 100,
          }),
        ]);
        setDepartmentOptions(
          (departments.items ?? []).map((d) => ({
            code: d.code,
            name: d.name,
          })),
        );
        setRoleOptions(
          (roles.items ?? []).map((r) => ({ code: r.code, name: r.name })),
        );
        setManagerOptions(
          (managers ?? []).map((m) => ({
            email: m.email,
            name: m.label,
          })),
        );
      } catch {
        /* options load best-effort; template download / validate still work */
      }
    })();
  }, []);

  const goBackToList = () => {
    void navigate({
      to: '/user-management',
      search: { tab: 'users' },
    });
  };

  const handleDownloadTemplate = async () => {
    setIsPreparingTemplate(true);
    try {
      let depts = departmentOptions;
      let roles = roleOptions;
      let managers = managerOptions;
      if (depts.length === 0 || roles.length === 0 || managers.length === 0) {
        const [departments, roleList, managerList] = await Promise.all([
          userManagementApi.departments.list({
            pageSize: 100,
            status: 'active',
            sortBy: 'name',
            sortOrder: 'asc',
          }),
          userManagementApi.roles.list({
            pageSize: 100,
            status: 'active',
            sortBy: 'name',
            sortOrder: 'asc',
          }),
          userManagementApi.users.options({
            status: 'active',
            pageSize: 100,
          }),
        ]);
        depts = (departments.items ?? []).map((d) => ({
          code: d.code,
          name: d.name,
        }));
        roles = (roleList.items ?? []).map((r) => ({
          code: r.code,
          name: r.name,
        }));
        managers = (managerList ?? []).map((m) => ({
          email: m.email,
          name: m.label,
        }));
        setDepartmentOptions(depts);
        setRoleOptions(roles);
        setManagerOptions(managers);
      }
      await downloadUserImportTemplate(depts, roles, managers);
    } catch (e) {
      toastError(apiErrorMessage(t, e));
    } finally {
      setIsPreparingTemplate(false);
    }
  };

  const runValidate = async (items?: ReturnType<typeof toPayload>) => {
    const payload = items ?? toPayload(rows);
    setIsValidating(true);
    try {
      const result = await userManagementApi.users.importValidate({
        items: payload,
      });
      setValidationRows(result.rows);
      return result;
    } catch (e) {
      toastError(apiErrorMessage(t, e));
      return null;
    } finally {
      setIsValidating(false);
    }
  };

  const handleFile = async (file: File) => {
    setIsParsing(true);
    try {
      const parsed = await parseUserImportFile(file, {
        departments: departmentOptions,
        roles: roleOptions,
        managers: managerOptions,
      });
      const next = parsed.map((r) => ({
        firstName: r.firstName,
        lastName: r.lastName,
        email: r.email,
        phone: r.phone,
        employeeId: r.employeeId,
        departmentCode: r.departmentCode,
        roleCodes: [
          r.roleCodes[0] ?? '',
          r.roleCodes[1] ?? '',
          r.roleCodes[2] ?? '',
          r.roleCodes[3] ?? '',
          r.roleCodes[4] ?? '',
        ],
        primaryManagerEmail: r.primaryManagerEmail,
        secondaryManagerEmail: r.secondaryManagerEmail,
      }));
      setRows(next);
      setValidationRows(null);
      setSearch('');
      setStep('review');
      await runValidate(toPayload(next));
      const latest = await refreshUserSeats();
      if (importExceedsSeats(useProfileStore.getState().capacity, next.length)) {
        setSeatModal({
          variant: 'importOverflow',
          available: latest.available,
          needed: next.length,
        });
      }
    } catch (e) {
      toastError(
        e instanceof Error
          ? e.message
          : t('userManagement:userImport.parseFailed'),
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleComplete = async () => {
    setIsImporting(true);
    try {
      const latest = await refreshUserSeats();
      if (importExceedsSeats(useProfileStore.getState().capacity, rows.length)) {
        setSeatModal({
          variant: 'importOverflow',
          available: latest.available,
          needed: rows.length,
        });
        return;
      }
      const validation = await runValidate();
      if (!validation?.valid) {
        toastError(t('userManagement:userImport.fixErrorsFirst'));
        return;
      }
      const result = await userManagementApi.users.import({
        items: toPayload(rows),
      });
      if (!result.success) {
        setValidationRows(result.rows);
        toastError(
          result.message ?? t('userManagement:userImport.fixErrorsFirst'),
        );
        return;
      }
      toastSuccess(
        t('userManagement:toasts.usersImported', { count: result.created }),
      );
      invalidate();
      void useProfileStore.getState().load({ force: true });
      goBackToList();
    } catch (e) {
      toastError(apiErrorMessage(t, e));
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <FeatureScrollPage
      width="wide"
      bodyClassName="flex flex-col gap-4"
      header={
        <PageHeader
          title={t('userManagement:userImport.title')}
          description={t('userManagement:userImport.intro')}
          icon={UsersIcon}
          backTo="/user-management"
          backLabel={t('userManagement:actions.back')}
          actions={
            step === 'review' ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="ghost"
                  className="cursor-pointer rounded-lg"
                  onPress={() => {
                    setStep('upload');
                    setRows([]);
                    setValidationRows(null);
                  }}
                >
                  {t('common:back')}
                </Button>
                <Button
                  variant="primary"
                  className="cursor-pointer rounded-lg"
                  isPending={isImporting || isValidating}
                  isDisabled={
                    rows.length === 0 ||
                    seatExceeded ||
                    (validationRows != null && errorCount > 0)
                  }
                  onPress={() => void handleComplete()}
                >
                  {t('userManagement:userImport.complete')}
                </Button>
              </div>
            ) : null
          }
        />
      }
    >
      <Surface className="overflow-visible rounded-xl border border-brand-border bg-clm-surface p-6">
        <div className="mb-6 flex flex-wrap items-center gap-3 text-sm">
          <StepPill
            label={t('userManagement:userImport.stepUpload')}
            active={step === 'upload'}
            done={step === 'review'}
          />
          <span className="text-brand-ink/35">→</span>
          <StepPill
            label={t('userManagement:userImport.stepReview')}
            active={step === 'review'}
            done={false}
          />
        </div>

        {step === 'upload' && (
          <UserImportUploadStep
            onDownloadTemplate={() => void handleDownloadTemplate()}
            onFileSelected={(file) => void handleFile(file)}
            isParsing={isParsing}
            isPreparingTemplate={isPreparingTemplate}
          />
        )}

        {step === 'review' && (
          <UserImportReviewStep
            rows={rows}
            search={search}
            onSearchChange={setSearch}
            validationRows={validationRows}
            errorCount={errorCount}
            seatLimitExceeded={seatExceeded}
            seatAvailable={seats.available}
            seatNeeded={rows.length}
            departmentOptions={departmentSelectOptions}
            roleOptions={roleSelectOptions}
            managerOptions={managerSelectOptions}
            onRowChange={(index, field, value) => {
              if (field === 'roleCodes') return;
              setRows((prev) =>
                prev.map((r, i) =>
                  i === index ? { ...r, [field]: value as string } : r,
                ),
              );
              setValidationRows(null);
            }}
            onRoleChange={(index, roleIndex, value) => {
              setRows((prev) =>
                prev.map((r, i) => {
                  if (i !== index) return r;
                  const roleCodes = [...r.roleCodes];
                  while (roleCodes.length < 5) roleCodes.push('');
                  roleCodes[roleIndex] = value;
                  return { ...r, roleCodes };
                }),
              );
              setValidationRows(null);
            }}
            onRowDelete={(index) => {
              setRows((prev) => prev.filter((_, i) => i !== index));
              setValidationRows(null);
            }}
          />
        )}

        {step === 'review' ? (
          <div className="mt-4 flex justify-end">
            <Button
              variant="ghost"
              className="cursor-pointer rounded-lg"
              isPending={isValidating}
              onPress={() => void runValidate()}
            >
              {t('userManagement:userImport.revalidate')}
            </Button>
          </div>
        ) : null}
      </Surface>
      <SeatLimitModal
        open={seatModal != null}
        variant={seatModal?.variant ?? 'import'}
        available={seatModal?.available ?? seats.available}
        needed={seatModal?.needed ?? rows.length}
        onClose={() => {
          const variant = seatModal?.variant;
          setSeatModal(null);
          // 0-seat gate: leave the import flow. Overflow: stay so rows can be trimmed.
          if (variant === 'import') goBackToList();
        }}
      />
    </FeatureScrollPage>
  );
}

function StepPill({
  label,
  active,
  done,
}: {
  label: string;
  active: boolean;
  done: boolean;
}) {
  return (
    <span
      className={
        active
          ? 'bg-primary text-primary-foreground rounded-full px-3 py-1 text-xs font-semibold'
          : done
            ? 'bg-success-100 text-success-800 rounded-full px-3 py-1 text-xs font-medium'
            : 'bg-brand-hover text-brand-ink/70 rounded-full px-3 py-1 text-xs font-medium'
      }
    >
      {label}
    </span>
  );
}
