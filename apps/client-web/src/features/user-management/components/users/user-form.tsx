import { useEffect, useMemo, useState } from 'react';
import { PlusIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { Button, Input, Label } from '@heroui/react';
import { useForm } from '@tanstack/react-form';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import {
  useDepartmentsList,
  useRolesList,
  useUserDetail,
  useUserOptions,
} from '../../api/queries.js';
import {
  userManagementApi,
  apiErrorMessage,
} from '../../api/user-management-api.js';
import { toastError, toastSuccess } from '../shared/toast-feedback.js';
import type { AssignmentInput } from '../../api/types.js';
import { MultiSelect } from '../shared/multi-select.js';
import { RequiredLabel, firstErrorMessage } from '../shared/field-label.js';
import { UmSelect } from '../shared/um-select.js';
import {
  canAddAssignmentRow,
  departmentOptionsForRow,
} from './assignment-departments.js';
import {
  umFieldErrorClass,
  umFormGridClass,
  umFormSectionClass,
  umInputClass,
  umInputErrorClass,
} from '../shared/um-styles.js';
import { SeatLimitModal } from './seat-limit-modal.js';
import { useProfileStore } from '../../../../lib/profile/store.js';
import { refreshUserSeats } from '../../lib/seat-limit.js';

type Row = { departmentId: string; roleIds: string[] };

export function UserForm({
  userId,
  onSaved,
  onCreated,
}: {
  userId?: string;
  onSaved: () => void;
  onCreated: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const detail = useUserDetail(userId ?? '');
  const departments = useDepartmentsList({ pageSize: 100, status: 'active' });
  const roles = useRolesList({ pageSize: 100, status: 'active' });
  const managers = useUserOptions({ status: 'active', pageSize: 100 });
  const isEdit = Boolean(userId);
  const [rows, setRows] = useState<Row[]>([{ departmentId: '', roleIds: [] }]);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [seatLimitOpen, setSeatLimitOpen] = useState(false);

  // Deep-link guard: block create form when seats are already full.
  useEffect(() => {
    if (isEdit) return;
    void (async () => {
      const seats = await refreshUserSeats();
      if (!seats.canAdd) setSeatLimitOpen(true);
    })();
  }, [isEdit]);

  const roleOptions = useMemo(
    () =>
      (roles.data?.items ?? []).map((r) => ({
        value: String(r.id),
        label: r.isSystem ? t('userManagement:tenantAdmin') : r.name,
      })),
    [roles.data, t],
  );

  const managerOptions = useMemo(
    () => (managers.data ?? []).filter((m) => m.id !== userId),
    [managers.data, userId],
  );

  const form = useForm({
    defaultValues: {
      firstName: '',
      lastName: '',
      employeeId: '',
      email: '',
      phone: '',
      status: 'active',
      primaryManagerId: '',
      secondaryManagerId: '',
    },
    onSubmit: async ({ value }) => {
      setError('');
      const nextErrors: Record<string, string> = {};
      if (!value.firstName.trim()) {
        nextErrors.firstName = t('userManagement:validation.firstNameRequired');
      }
      if (!value.lastName.trim()) {
        nextErrors.lastName = t('userManagement:validation.lastNameRequired');
      }
      if (!isEdit && !value.email.trim()) {
        nextErrors.email = t('userManagement:validation.emailRequired');
      }
      rows.forEach((row, i) => {
        const partial =
          Boolean(row.departmentId) !== Boolean(row.roleIds.length);
        if (partial || (row.departmentId && row.roleIds.length === 0)) {
          nextErrors[`assignment_${i}`] = t(
            'userManagement:validation.assignmentIncomplete',
          );
        }
      });
      const deptCounts = new Map<string, number>();
      for (const r of rows) {
        if (!r.departmentId) continue;
        deptCounts.set(r.departmentId, (deptCounts.get(r.departmentId) ?? 0) + 1);
      }
      rows.forEach((row, i) => {
        if (nextErrors[`assignment_${i}`] || !row.departmentId) return;
        if ((deptCounts.get(row.departmentId) ?? 0) > 1) {
          nextErrors[`assignment_${i}`] = t(
            'userManagement:validation.departmentAlreadySelected',
          );
        }
      });
      const completeAssignments = rows.filter(
        (r) => r.departmentId && r.roleIds.length > 0,
      );
      if (completeAssignments.length === 0) {
        nextErrors.assignments = t(
          'userManagement:validation.assignmentRequired',
        );
      }
      setFieldErrors(nextErrors);
      const first = firstErrorMessage(nextErrors);
      if (first) {
        toastError(first);
        return;
      }

      const assignments: AssignmentInput[] = completeAssignments.map((r) => ({
        departmentId: r.departmentId,
        roleIds: r.roleIds,
      }));
      const employeeId = value.employeeId.trim() || null;
      try {
        if (userId) {
          await userManagementApi.users.update(userId, {
            firstName: value.firstName.trim(),
            lastName: value.lastName.trim(),
            employeeId,
            phone: value.phone,
            status: value.status,
            primaryManagerId: value.primaryManagerId || null,
            secondaryManagerId: value.secondaryManagerId || null,
            assignments,
          });
          toastSuccess(t('userManagement:toasts.userUpdated'));
          onSaved();
        } else {
          const seats = await refreshUserSeats();
          if (!seats.canAdd) {
            setSeatLimitOpen(true);
            return;
          }
          await userManagementApi.users.create({
            firstName: value.firstName.trim(),
            lastName: value.lastName.trim(),
            employeeId,
            email: value.email.trim(),
            phone: value.phone,
            primaryManagerId: value.primaryManagerId || null,
            secondaryManagerId: value.secondaryManagerId || null,
            assignments,
          });
          toastSuccess(t('userManagement:toasts.userCreated'));
          void useProfileStore.getState().load({ force: true });
          onCreated();
        }
      } catch (e) {
        const msg = apiErrorMessage(t, e);
        setError(msg);
        toastError(msg);
      }
    },
  });

  useEffect(() => {
    if (detail.data) {
      form.setFieldValue('firstName', detail.data.firstName);
      form.setFieldValue('lastName', detail.data.lastName);
      form.setFieldValue('employeeId', detail.data.employeeId);
      form.setFieldValue('email', detail.data.email);
      form.setFieldValue('phone', detail.data.phone);
      form.setFieldValue('status', detail.data.status);
      form.setFieldValue(
        'primaryManagerId',
        detail.data.primaryManagerId ?? '',
      );
      form.setFieldValue(
        'secondaryManagerId',
        detail.data.secondaryManagerId ?? '',
      );
      setRows(
        detail.data.assignments.length
          ? detail.data.assignments.map((a) => ({
            departmentId: String(a.departmentId),
            roleIds: a.roles.map((r) => String(r.id)),
          }))
          : [{ departmentId: '', roleIds: [] }],
      );
    }
  }, [detail.data, form]);

  function updateRow(index: number, patch: Partial<Row>) {
    setRows((prev) =>
      prev.map((r, i) => (i === index ? { ...r, ...patch } : r)),
    );
  }

  const cancel = () => {
    void navigate({ to: '/user-management', search: { tab: 'users' } });
  };

  const departmentCount = departments.data?.items.length ?? 0;
  const canAddDepartment = canAddAssignmentRow(departmentCount, rows.length);

  return (
    <>
    <form
      className="min-w-0 space-y-6 sm:space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        void form.handleSubmit();
      }}
    >
      <div className={`${umFormSectionClass} ${umFormGridClass}`}>
        <form.Field name="firstName">
          {(field) => (
            <div className="min-w-0 space-y-1.5">
              <RequiredLabel>
                {t('userManagement:fields.firstName')}
              </RequiredLabel>
              <Input
                className={
                  fieldErrors.firstName ? umInputErrorClass : umInputClass
                }
                placeholder={t('userManagement:placeholders.firstName')}
                value={field.state.value}
                onChange={(e) => {
                  setFieldErrors((prev) => {
                    const next = { ...prev };
                    delete next.firstName;
                    return next;
                  });
                  field.handleChange(e.target.value);
                }}
              />
              {fieldErrors.firstName ? (
                <p className={umFieldErrorClass}>{fieldErrors.firstName}</p>
              ) : null}
            </div>
          )}
        </form.Field>
        <form.Field name="lastName">
          {(field) => (
            <div className="min-w-0 space-y-1.5">
              <RequiredLabel>
                {t('userManagement:fields.lastName')}
              </RequiredLabel>
              <Input
                className={
                  fieldErrors.lastName ? umInputErrorClass : umInputClass
                }
                placeholder={t('userManagement:placeholders.lastName')}
                value={field.state.value}
                onChange={(e) => {
                  setFieldErrors((prev) => {
                    const next = { ...prev };
                    delete next.lastName;
                    return next;
                  });
                  field.handleChange(e.target.value);
                }}
              />
              {fieldErrors.lastName ? (
                <p className={umFieldErrorClass}>{fieldErrors.lastName}</p>
              ) : null}
            </div>
          )}
        </form.Field>
        <form.Field name="employeeId">
          {(field) => (
            <div className="min-w-0 space-y-1.5">
              <Label className="text-sm font-medium">
                {t('userManagement:fields.employeeId')}
              </Label>
              <Input
                className={umInputClass}
                placeholder={t('userManagement:placeholders.employeeId')}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
              />
            </div>
          )}
        </form.Field>
        <form.Field name="phone">
          {(field) => (
            <div className="min-w-0 space-y-1.5">
              <Label className="text-sm font-medium">
                {t('userManagement:fields.phone')}
              </Label>
              <Input
                className={umInputClass}
                placeholder={t('userManagement:placeholders.phone')}
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
              />
            </div>
          )}
        </form.Field>
        <form.Field name="email">
          {(field) => (
            <div className="min-w-0 space-y-1.5">
              {isEdit ? (
                <Label className="text-sm font-medium">
                  {t('userManagement:fields.email')}
                </Label>
              ) : (
                <RequiredLabel>{t('userManagement:fields.email')}</RequiredLabel>
              )}
              <Input
                type="email"
                disabled={isEdit}
                className={fieldErrors.email ? umInputErrorClass : umInputClass}
                placeholder={t('userManagement:placeholders.email')}
                value={field.state.value}
                onChange={(e) => {
                  if (isEdit) return;
                  setFieldErrors((prev) => {
                    const next = { ...prev };
                    delete next.email;
                    return next;
                  });
                  field.handleChange(e.target.value);
                }}
              />
              {fieldErrors.email ? (
                <p className={umFieldErrorClass}>{fieldErrors.email}</p>
              ) : null}
            </div>
          )}
        </form.Field>
        {isEdit ? (
          <form.Field name="status">
            {(field) => (
              <div className="min-w-0 space-y-1.5">
                <Label className="text-sm font-medium">
                  {t('userManagement:fields.status')}
                </Label>
                <UmSelect
                  value={field.state.value}
                  onChange={(v) => field.handleChange(v)}
                  placeholder={t('userManagement:placeholders.selectStatus')}
                  options={[
                    {
                      id: 'active',
                      label: t('userManagement:status.active'),
                    },
                    {
                      id: 'inactive',
                      label: t('userManagement:status.inactive'),
                    },
                  ]}
                />
              </div>
            )}
          </form.Field>
        ) : null}
        <form.Field name="primaryManagerId">
          {(field) => (
            <div className="min-w-0 space-y-1.5">
              <Label className="text-sm font-medium">
                {t('userManagement:fields.primaryManager')}
              </Label>
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <UmSelect
                    value={field.state.value}
                    onChange={(v) => field.handleChange(v)}
                    placeholder={t('userManagement:placeholders.selectManager')}
                    options={managerOptions.map((m) => ({
                      id: m.id,
                      label: `${m.label} (${m.email})`,
                    }))}
                  />
                </div>
                {field.state.value ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="shrink-0"
                    aria-label={t('userManagement:actions.removeManager', {
                      defaultValue: 'Remove reporting manager',
                    })}
                    onPress={() => field.handleChange('')}
                  >
                    <XMarkIcon className="size-4" aria-hidden />
                  </Button>
                ) : null}
              </div>
            </div>
          )}
        </form.Field>
        <form.Field name="secondaryManagerId">
          {(field) => (
            <div className="min-w-0 space-y-1.5">
              <Label className="text-sm font-medium">
                {t('userManagement:fields.secondaryManager')}
              </Label>
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <UmSelect
                    value={field.state.value}
                    onChange={(v) => field.handleChange(v)}
                    placeholder={t('userManagement:placeholders.selectManager')}
                    options={managerOptions.map((m) => ({
                      id: m.id,
                      label: `${m.label} (${m.email})`,
                    }))}
                  />
                </div>
                {field.state.value ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="shrink-0"
                    aria-label={t('userManagement:actions.removeManager', {
                      defaultValue: 'Remove reporting manager',
                    })}
                    onPress={() => field.handleChange('')}
                  >
                    <XMarkIcon className="size-4" aria-hidden />
                  </Button>
                ) : null}
              </div>
            </div>
          )}
        </form.Field>
      </div>

      <section className={`${umFormSectionClass} space-y-4 overflow-visible`}>
        <Label className="text-base font-semibold">
          {t('userManagement:fields.assignments')}
          <span className="text-danger ms-0.5" aria-hidden>
            *
          </span>
        </Label>
        {fieldErrors.assignments ? (
          <p className={umFieldErrorClass}>{fieldErrors.assignments}</p>
        ) : null}
        <div className="space-y-4 overflow-visible">
          {rows.map((row, index) => (
            <div
              key={index}
              className="border-brand-border grid min-w-0 gap-4 overflow-visible rounded-xl border p-3 sm:grid-cols-2 sm:p-5"
            >
              <div className="min-w-0 space-y-1.5">
                <RequiredLabel required={Boolean(row.roleIds.length)}>
                  {t('userManagement:fields.department')}
                </RequiredLabel>
                <UmSelect
                  value={row.departmentId}
                  onChange={(departmentId) => {
                    const taken = rows.some(
                      (r, i) => i !== index && r.departmentId === departmentId,
                    );
                    if (departmentId && taken) return;
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      delete next[`assignment_${index}`];
                      return next;
                    });
                    updateRow(index, { departmentId });
                  }}
                  placeholder={t(
                    'userManagement:placeholders.selectDepartment',
                  )}
                  error={Boolean(fieldErrors[`assignment_${index}`])}
                  options={departmentOptionsForRow(
                    departments.data?.items,
                    rows,
                    index,
                  )}
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <RequiredLabel required={Boolean(row.departmentId)}>
                  {t('userManagement:fields.roles')}
                </RequiredLabel>
                <MultiSelect
                  searchable
                  options={roleOptions}
                  value={row.roleIds}
                  onChange={(roleIds) => updateRow(index, { roleIds })}
                  placeholder={t('userManagement:placeholders.selectRoles')}
                />
              </div>
              {fieldErrors[`assignment_${index}`] ? (
                <p className={`${umFieldErrorClass} sm:col-span-2`}>
                  {fieldErrors[`assignment_${index}`]}
                </p>
              ) : null}
              {rows.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="rounded-lg sm:col-span-2"
                  onPress={() =>
                    setRows((prev) => prev.filter((_, i) => i !== index))
                  }
                >
                  {t('userManagement:actions.removeRow')}
                </Button>
              )}
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="cursor-pointer rounded-lg"
          isDisabled={!canAddDepartment}
          onPress={() =>
            setRows((prev) => [...prev, { departmentId: '', roleIds: [] }])
          }
        >
          <PlusIcon className="size-4" />
          {t('userManagement:actions.addDepartment')}
        </Button>
      </section>

      {error && <p className="text-danger text-sm">{error}</p>}

      <div className="flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          className="cursor-pointer rounded-lg"
          onPress={cancel}
        >
          {t('common:cancel')}
        </Button>
        <Button
          type="submit"
          variant="primary"
          className="cursor-pointer rounded-lg"
          isPending={form.state.isSubmitting}
        >
          {t('common:save')}
        </Button>
      </div>
    </form>
    <SeatLimitModal
      open={seatLimitOpen}
      variant="add"
      onClose={() => {
        setSeatLimitOpen(false);
        cancel();
      }}
    />
    </>
  );
}
