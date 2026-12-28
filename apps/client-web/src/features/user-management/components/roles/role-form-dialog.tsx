import { useEffect, useMemo, useState } from 'react';
import { CheckIcon } from '@heroicons/react/24/outline';
import { Button, Input, Label, Modal, useOverlayState } from '@heroui/react';
import { useForm } from '@tanstack/react-form';
import { useTranslation } from '@clm/language';
import { useRoleDetail, useAllActivePermissions } from '../../api/queries.js';
import type { Permission } from '../../api/types.js';
import {
  userManagementApi,
  apiErrorMessage,
} from '../../api/user-management-api.js';
import { RequiredLabel } from '../shared/entity-ui.js';
import { toastError, toastSuccess } from '../shared/toast-feedback.js';
import {
  umFieldErrorClass,
  umFormGridClass,
  umFormSectionClass,
  umInputClass,
  umInputErrorClass,
  umTextareaClass,
} from '../shared/um-styles.js';
import {
  CONTRACTS_BASE_KEYS,
  clearBaseKeysForNonBasePerm,
  isPermissionLocked,
  sortModuleEntriesAlpha,
  sortPermissionsAlpha,
  syncPermissionDeps,
} from './role-permission-deps.js';

export function RoleFormDialog({
  open,
  roleId,
  onClose,
  onSaved,
}: {
  open: boolean;
  roleId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const state = useOverlayState({
    isOpen: open,
    onOpenChange: (v) => !v && onClose(),
  });
  const detail = useRoleDetail(roleId ?? null);
  const perms = useAllActivePermissions();
  const [error, setError] = useState('');
  const [nameError, setNameError] = useState('');
  const [permissionIds, setPermissionIds] = useState<string[]>([]);
  const isSystem = detail.data?.isSystem ?? false;

  const allPerms = perms.data ?? [];

  useEffect(() => {
    if (!detail.data) return;
    if (!perms.data?.length) {
      setPermissionIds(detail.data.permissionIds);
      return;
    }
    setPermissionIds(
      syncPermissionDeps(detail.data.permissionIds, perms.data),
    );
  }, [detail.data, perms.data]);

  const form = useForm({
    defaultValues: { name: '', description: '', status: 'active' },
    onSubmit: async ({ value }) => {
      setError('');
      setNameError('');
      if (!value.name.trim()) {
        const msg = t('userManagement:validation.nameRequired');
        setNameError(msg);
        toastError(msg);
        return;
      }
      try {
        const body = {
          name: value.name.trim(),
          description: value.description,
          status: value.status,
          permissionIds,
        };
        if (roleId) {
          await userManagementApi.roles.update(roleId, body);
          toastSuccess(t('userManagement:toasts.roleUpdated'));
        } else {
          await userManagementApi.roles.create(body);
          toastSuccess(t('userManagement:toasts.roleCreated'));
        }
        onSaved();
        onClose();
      } catch (e) {
        const msg = apiErrorMessage(t, e);
        setError(msg);
        toastError(msg);
      }
    },
  });

  useEffect(() => {
    if (detail.data) {
      form.setFieldValue('name', detail.data.name);
      form.setFieldValue('description', detail.data.description ?? '');
      form.setFieldValue('status', detail.data.status);
    }
  }, [detail.data, form]);

  const grouped = useMemo(() => {
    const map = new Map<string, Permission[]>();
    for (const p of allPerms) {
      const list = map.get(p.moduleName) ?? [];
      list.push(p);
      map.set(p.moduleName, list);
    }
    for (const [mod, list] of map) {
      map.set(mod, sortPermissionsAlpha(list));
    }
    return sortModuleEntriesAlpha([...map.entries()]);
  }, [allPerms]);

  function toggleModule(modulePermIds: string[], checked: boolean) {
    setPermissionIds((prev) => {
      if (checked) {
        return syncPermissionDeps(
          [...new Set([...prev, ...modulePermIds])],
          allPerms,
        );
      }
      return syncPermissionDeps(
        prev.filter((id) => !modulePermIds.includes(id)),
        allPerms,
        { clearBaseGroupKeys: CONTRACTS_BASE_KEYS },
      );
    });
  }

  function togglePermission(perm: Permission) {
    if (isSystem) return;
    if (isPermissionLocked(perm, permissionIds, allPerms)) {
      return;
    }

    setPermissionIds((prev) => {
      const wasChecked = prev.includes(perm.id);
      const next = wasChecked
        ? prev.filter((id) => id !== perm.id)
        : [...new Set([...prev, perm.id])];

      const clearKeys =
        wasChecked ? clearBaseKeysForNonBasePerm(perm, allPerms) : undefined;

      return syncPermissionDeps(next, allPerms, {
        clearBaseGroupKeys: clearKeys,
      });
    });
  }

  return (
    <Modal state={state}>
      <Modal.Backdrop>
        <Modal.Container size="lg" className="mx-3 w-full sm:mx-auto">
          <Modal.Dialog className="flex max-h-[90vh] w-full max-w-full flex-col overflow-hidden sm:max-w-2xl md:max-w-3xl">
            <Modal.Header className="bg-clm-surface sticky top-0 z-10">
              <Modal.Heading>
                {roleId
                  ? t('userManagement:actions.edit')
                  : t('userManagement:actions.addRole')}
              </Modal.Heading>
            </Modal.Header>
            <form
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={(e) => {
                e.preventDefault();
                void form.handleSubmit();
              }}
            >
              <Modal.Body className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto">
                <div className={`${umFormSectionClass} ${umFormGridClass}`}>
                  <form.Field name="name">
                    {(field) => (
                      <div className="space-y-1.5 sm:col-span-2">
                        <RequiredLabel>
                          {t('userManagement:fields.name')}
                        </RequiredLabel>
                        <Input
                          className={
                            nameError ? umInputErrorClass : umInputClass
                          }
                          placeholder={t('userManagement:placeholders.name')}
                          value={field.state.value}
                          onChange={(e) => {
                            setNameError('');
                            field.handleChange(e.target.value);
                          }}
                          disabled={isSystem}
                          aria-invalid={Boolean(nameError)}
                        />
                        {nameError ? (
                          <p className={umFieldErrorClass}>{nameError}</p>
                        ) : null}
                      </div>
                    )}
                  </form.Field>
                  <form.Field name="description">
                    {(field) => (
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label className="text-sm font-medium">
                          {t('userManagement:fields.description')}
                        </Label>
                        <textarea
                          className={umTextareaClass}
                          rows={3}
                          value={field.state.value}
                          onChange={(e) => field.handleChange(e.target.value)}
                          disabled={isSystem}
                        />
                      </div>
                    )}
                  </form.Field>
                </div>
                <div className={umFormSectionClass}>
                  <Label className="text-sm font-medium">
                    {t('userManagement:fields.permissions')}
                  </Label>
                  <div className="mt-2 space-y-3">
                    {grouped.map(([mod, items]) => {
                      const moduleIds = items.map((p) => p.id);
                      const selectedCount = moduleIds.filter((id) =>
                        permissionIds.includes(id),
                      ).length;
                      const allSelected =
                        moduleIds.length > 0 &&
                        selectedCount === moduleIds.length;
                      const someSelected = selectedCount > 0 && !allSelected;
                      return (
                        <div
                          key={mod}
                          className="border-brand-border rounded-xl border p-3"
                        >
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <p className="text-sm font-medium">{mod}</p>
                            <button
                              type="button"
                              disabled={isSystem}
                              onClick={() =>
                                toggleModule(moduleIds, !allSelected)
                              }
                              className="inline-flex cursor-pointer items-center gap-2 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                              aria-pressed={allSelected}
                            >
                              <span
                                className={`inline-flex size-4 items-center justify-center rounded border ${allSelected
                                  ? 'border-sky-400 bg-sky-100 text-sky-400 dark:bg-sky-900/20'
                                  : someSelected
                                    ? 'border-gray-300 bg-clm-surface dark:bg-clm-surface'
                                    : 'border-gray-300 bg-clm-surface dark:bg-clm-surface'
                                  }`}
                              >
                                {allSelected && (
                                  <CheckIcon className="size-3" />
                                )}
                              </span>
                              <span>
                                {t('userManagement:columns.selectAll')}
                              </span>
                            </button>
                          </div>
                          <div className="grid gap-1.5 sm:grid-cols-2">
                            {items.map((p) => {
                              const locked = isPermissionLocked(
                                p,
                                permissionIds,
                                allPerms,
                              );
                              const selected = permissionIds.includes(p.id);
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  disabled={isSystem || locked}
                                  className={`inline-flex cursor-pointer items-center gap-2 text-sm disabled:cursor-not-allowed ${locked
                                    ? 'opacity-70 dark:opacity-60'
                                    : 'disabled:opacity-60'
                                    }`}
                                  onClick={() => togglePermission(p)}
                                  aria-pressed={selected}
                                >
                                  <span
                                    className={`inline-flex size-4 shrink-0 items-center justify-center rounded border ${locked
                                      ? selected
                                        ? 'border-sky-500/50 bg-sky-500/20 text-sky-600 dark:border-sky-900/50 dark:bg-sky-400/15 dark:text-sky-300'
                                        : 'border-gray-300 bg-gray-100 dark:border-brand-border dark:bg-gray-50/10'
                                      : selected
                                        ? 'border-sky-500 bg-sky-100 text-sky-500 dark:bg-sky-900/20'
                                        : 'border-gray-300 bg-clm-surface dark:bg-clm-surface'
                                      }`}
                                  >
                                    {selected && (
                                      <CheckIcon className="size-3" />
                                    )}
                                  </span>
                                  <span
                                    className={
                                      locked
                                        ? 'text-gray-500 dark:text-gray-400'
                                        : undefined
                                    }
                                  >
                                    {p.name}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                {error && <p className="text-danger text-sm">{error}</p>}
              </Modal.Body>
              <Modal.Footer className="bg-clm-surface sticky bottom-0 z-10">
                <Button
                  variant="outline"
                  className="cursor-pointer rounded-lg"
                  onPress={onClose}
                >
                  {t('common:cancel')}
                </Button>
                <Button
                  type="submit"
                  className="cursor-pointer rounded-lg"
                  isPending={form.state.isSubmitting}
                  isDisabled={isSystem}
                >
                  {t('common:save')}
                </Button>
              </Modal.Footer>
            </form>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
