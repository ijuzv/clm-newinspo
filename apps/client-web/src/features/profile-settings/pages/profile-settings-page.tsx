import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Input, Label, Surface } from '@heroui/react';
import { PencilSquareIcon } from '@heroicons/react/24/outline';
import { useLanguage, useTranslation } from '@clm/language';
import { Page, PageBody, PageHeader } from '../../../components/layout/page.js';
import { SegmentTabs } from '../../../components/segment-tabs.js';
import { FieldHelpIcon } from '../../../components/FieldHelpIcon.js';
import { ImageUploader } from '../../../components/image-uploader/index.js';
import { useInternalUsersDropdown } from '../../form-builder/api/queries.js';
import { Switch } from '../../form-builder/ui/switch.js';
import { cn } from '../../form-builder/lib/utils.js';
import { updateProfile } from '../../../lib/profile/api.js';
import { useProfileStore } from '../../../lib/profile/store.js';
import type {
  ProfileDetails,
  UpdateProfileRequest,
} from '../../../lib/profile/types.js';
import { authClient } from '../../../lib/auth-client.js';
import { clearSessionCache } from '../../../lib/auth-session.js';
import { queryClient } from '../../../lib/query.js';
import {
  toastError,
  toastSuccess,
} from '../../user-management/components/shared/toast-feedback.js';
import { RequiredLabel } from '../../user-management/components/shared/field-label.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import {
  umChipClass,
  umInputClass,
  umInputErrorClass,
} from '../../user-management/components/shared/um-styles.js';
import { StatusBadge } from '../../user-management/components/shared/entity-ui.js';
import { AiSettingsPlaceholder } from '../components/ai-settings-placeholder.js';
import { AppearanceThemeControl } from '../components/appearance-theme-control.js';
import { NotificationChannelPreferences } from '../components/notification-channel-preferences.js';

type SettingsTab = 'profile' | 'delegation' | 'preferences' | 'security' | 'ai';

const SETTINGS_TABS: readonly SettingsTab[] = [
  'profile',
  'delegation',
  'preferences',
  'security',
  'ai',
] as const;

type IdentityDraft = {
  firstName: string;
  lastName: string;
  phone: string;
};

type DelegationDraft = {
  delegateUserId: string;
  delegateUserType: 'always' | 'until';
  delegateFrom: string;
  delegateTo: string;
  delegateIsActive: boolean;
};

function normalizePhone(value: string | null | undefined): string {
  return value ?? '';
}

function identityFromProfile(profile: ProfileDetails): IdentityDraft {
  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    phone: normalizePhone(profile.phone),
  };
}

function delegationFromProfile(profile: ProfileDetails): DelegationDraft {
  return {
    delegateUserId: profile.delegateUserId ?? '',
    delegateUserType: profile.delegateUserType === 'until' ? 'until' : 'always',
    delegateFrom: profile.delegateFrom ?? '',
    delegateTo: profile.delegateTo ?? '',
    delegateIsActive: Boolean(profile.delegateIsActive),
  };
}

function parseApiError(err: unknown): string {
  if (!(err instanceof Error)) return 'Request failed';
  try {
    const parsed = JSON.parse(err.message) as { message?: string };
    if (parsed?.message) return parsed.message;
  } catch {
    /* raw text */
  }
  return err.message || 'Request failed';
}

export function ProfileSettingsPage() {
  const { t } = useTranslation();
  const { changeLanguage, currentLanguage } = useLanguage();
  const profile = useProfileStore((s) => s.profile);
  const assignments = useProfileStore((s) => s.assignments);
  const isVendor = useProfileStore((s) => s.hasRoleCode('vendor'));
  const visibleTabs = useMemo(
    () =>
      isVendor
        ? (['profile'] as const satisfies readonly SettingsTab[])
        : SETTINGS_TABS,
    [isVendor],
  );
  const loadProfile = useProfileStore((s) => s.load);
  const clearProfile = useProfileStore((s) => s.clear);
  const setLanguagePref = useProfileStore((s) => s.setLanguage);
  const avatarPreviewUrl = useProfileStore((s) => s.avatarPreviewUrl);
  const setAvatarPreviewUrl = useProfileStore((s) => s.setAvatarPreviewUrl);
  const { data: users } = useInternalUsersDropdown(
    Boolean(profile) && !isVendor,
  );

  const [editingIdentity, setEditingIdentity] = useState(false);
  const [editingDelegation, setEditingDelegation] = useState(false);
  const [savingIdentity, setSavingIdentity] = useState(false);
  const [savingDelegation, setSavingDelegation] = useState(false);
  const [pendingAvatar, setPendingAvatar] = useState<{
    fileKey: string;
    originalFileName?: string;
    contentType?: string;
    sizeBytes?: number;
  } | null>(null);
  const [avatarCleared, setAvatarCleared] = useState(false);
  const [identityErrors, setIdentityErrors] = useState<
    Partial<Record<keyof IdentityDraft, string>>
  >({});
  const [delegationErrors, setDelegationErrors] = useState<
    Partial<Record<keyof DelegationDraft, string>>
  >({});
  const [identityDraft, setIdentityDraft] = useState<IdentityDraft>({
    firstName: '',
    lastName: '',
    phone: '',
  });
  const [delegationDraft, setDelegationDraft] = useState<DelegationDraft>({
    delegateUserId: '',
    delegateUserType: 'always',
    delegateFrom: '',
    delegateTo: '',
    delegateIsActive: false,
  });
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

  useEffect(() => {
    if (!visibleTabs.includes(activeTab)) setActiveTab('profile');
  }, [activeTab, visibleTabs]);

  useEffect(() => {
    void loadProfile({ force: true });
  }, [loadProfile]);

  useEffect(() => {
    if (!profile) return;
    if (!editingIdentity) setIdentityDraft(identityFromProfile(profile));
    if (!editingDelegation) setDelegationDraft(delegationFromProfile(profile));
  }, [profile, editingIdentity, editingDelegation]);

  const userOptions = useMemo(
    () =>
      (users ?? [])
        .filter((u) => u.id !== profile?.id)
        .map((u) => ({ id: u.id, label: u.label })),
    [users, profile?.id],
  );

  const delegateLabel = useMemo(() => {
    if (!profile?.delegateUserId) return null;
    return (
      userOptions.find((o) => o.id === profile.delegateUserId)?.label ??
      profile.delegateUserName ??
      profile.delegateUserId
    );
  }, [profile, userOptions]);

  const identityDirty = useMemo(() => {
    if (!profile || !editingIdentity) return false;
    const prev = identityFromProfile(profile);
    return (
      Boolean(pendingAvatar) ||
      avatarCleared ||
      identityDraft.firstName.trim() !== prev.firstName ||
      identityDraft.lastName.trim() !== prev.lastName ||
      identityDraft.phone.trim() !== prev.phone
    );
  }, [avatarCleared, editingIdentity, identityDraft, pendingAvatar, profile]);

  const delegationDirty = useMemo(() => {
    if (!profile || !editingDelegation) return false;
    const prev = delegationFromProfile(profile);
    return (
      delegationDraft.delegateUserId !== prev.delegateUserId ||
      delegationDraft.delegateUserType !== prev.delegateUserType ||
      delegationDraft.delegateFrom !== prev.delegateFrom ||
      delegationDraft.delegateTo !== prev.delegateTo ||
      delegationDraft.delegateIsActive !== prev.delegateIsActive
    );
  }, [delegationDraft, editingDelegation, profile]);

  useEffect(() => {
    if (!identityDirty && !delegationDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [delegationDirty, identityDirty]);

  const applyProfileResponse = (data: {
    profile: ProfileDetails;
    assignments: typeof assignments;
    permissions: string[];
    navigation: unknown;
  }) => {
    useProfileStore.setState({
      profile: data.profile,
      assignments: data.assignments,
      permissions: data.permissions,
      navigation: data.navigation as never,
      status: 'ready',
      error: null,
    });
    if (data.profile.avatarUrl) {
      setAvatarPreviewUrl(data.profile.avatarUrl);
    } else {
      setAvatarPreviewUrl(null);
    }
  };

  const startIdentityEdit = () => {
    if (!profile) return;
    setIdentityErrors({});
    setPendingAvatar(null);
    setAvatarCleared(false);
    setIdentityDraft(identityFromProfile(profile));
    setEditingIdentity(true);
  };

  const cancelIdentityEdit = () => {
    if (identityDirty && !window.confirm(t('settings:unsavedWarning'))) return;
    if (profile) setIdentityDraft(identityFromProfile(profile));
    setIdentityErrors({});
    setPendingAvatar(null);
    setAvatarCleared(false);
    setAvatarPreviewUrl(profile?.avatarUrl?.trim() || null);
    setEditingIdentity(false);
  };

  const startDelegationEdit = () => {
    if (!profile) return;
    setDelegationErrors({});
    setDelegationDraft(delegationFromProfile(profile));
    setEditingDelegation(true);
  };

  const cancelDelegationEdit = () => {
    if (delegationDirty && !window.confirm(t('settings:unsavedWarning')))
      return;
    if (profile) setDelegationDraft(delegationFromProfile(profile));
    setDelegationErrors({});
    setEditingDelegation(false);
  };

  const validateIdentity = (): boolean => {
    const next: Partial<Record<keyof IdentityDraft, string>> = {};
    if (!identityDraft.firstName.trim()) {
      next.firstName = t('settings:firstNameRequired');
    }
    if (!identityDraft.lastName.trim()) {
      next.lastName = t('settings:lastNameRequired');
    }
    setIdentityErrors(next);
    const first = Object.values(next)[0];
    if (first) {
      toastError(first);
      return false;
    }
    return true;
  };

  const validateDelegation = (): boolean => {
    const next: Partial<Record<keyof DelegationDraft, string>> = {};
    if (delegationDraft.delegateIsActive && !delegationDraft.delegateUserId) {
      next.delegateUserId = t('settings:delegateUserRequired');
    }
    if (
      delegationDraft.delegateIsActive &&
      delegationDraft.delegateUserType === 'until'
    ) {
      if (!delegationDraft.delegateFrom) {
        next.delegateFrom = t('settings:delegateFromRequired');
      }
      if (!delegationDraft.delegateTo) {
        next.delegateTo = t('settings:delegateToRequired');
      }
      if (
        delegationDraft.delegateFrom &&
        delegationDraft.delegateTo &&
        delegationDraft.delegateFrom > delegationDraft.delegateTo
      ) {
        next.delegateTo = t('settings:delegateDateOrder');
      }
    }
    setDelegationErrors(next);
    const first = Object.values(next)[0];
    if (first) {
      toastError(first);
      return false;
    }
    return true;
  };

  const saveIdentity = async () => {
    if (!profile || savingIdentity) return;
    if (!validateIdentity()) return;
    if (!identityDirty) {
      setEditingIdentity(false);
      return;
    }
    setSavingIdentity(true);
    try {
      const body: UpdateProfileRequest = {};
      const firstName = identityDraft.firstName.trim();
      const lastName = identityDraft.lastName.trim();
      const phone = identityDraft.phone.trim();
      if (firstName !== profile.firstName) body.firstName = firstName;
      if (lastName !== profile.lastName) body.lastName = lastName;
      if (phone && phone !== normalizePhone(profile.phone)) {
        body.phone = phone;
      }
      if (pendingAvatar) body.avatar = pendingAvatar;
      else if (avatarCleared) body.avatar = null;

      if (
        !phone &&
        normalizePhone(profile.phone) &&
        Object.keys(body).length === 0
      ) {
        toastError(t('settings:phoneClearUnsupported'));
        setSavingIdentity(false);
        return;
      }
      if (Object.keys(body).length === 0) {
        setEditingIdentity(false);
        setSavingIdentity(false);
        return;
      }

      const data = await updateProfile(body);
      setPendingAvatar(null);
      setAvatarCleared(false);
      applyProfileResponse(data);
      setEditingIdentity(false);
      setIdentityErrors({});
      toastSuccess(t('settings:saved'));
    } catch (e) {
      toastError(parseApiError(e) || t('settings:saveFailed'));
    } finally {
      setSavingIdentity(false);
    }
  };

  const saveDelegation = async () => {
    if (!profile || savingDelegation) return;
    if (!validateDelegation()) return;
    if (!delegationDirty) {
      setEditingDelegation(false);
      return;
    }
    setSavingDelegation(true);
    try {
      const hasUser = Boolean(delegationDraft.delegateUserId);
      const isUntil = delegationDraft.delegateUserType === 'until';
      const body: UpdateProfileRequest = {
        delegateUserId: hasUser ? delegationDraft.delegateUserId : null,
        delegateUserType: hasUser ? delegationDraft.delegateUserType : null,
        delegateFrom:
          hasUser && isUntil ? delegationDraft.delegateFrom || null : null,
        delegateTo:
          hasUser && isUntil ? delegationDraft.delegateTo || null : null,
        delegateIsActive: hasUser ? delegationDraft.delegateIsActive : false,
      };

      const data = await updateProfile(body);
      applyProfileResponse(data);
      setEditingDelegation(false);
      setDelegationErrors({});
      toastSuccess(t('settings:saved'));
    } catch (e) {
      toastError(parseApiError(e) || t('settings:saveFailed'));
    } finally {
      setSavingDelegation(false);
    }
  };

  const onLanguageChange = useCallback(
    async (code: string) => {
      setLanguagePref(code);
      await changeLanguage(code);
    },
    [changeLanguage, setLanguagePref],
  );

  const signOut = async () => {
    clearSessionCache();
    clearProfile();
    queryClient.clear();
    await authClient.signOut();
    window.location.href = '/sign-in';
  };

  const initials = profile
    ? `${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}`.toUpperCase()
    : '';

  const typeLabel =
    (editingDelegation
      ? delegationDraft.delegateUserType
      : profile?.delegateUserType) === 'until'
      ? t('settings:delegateUserTypeUntil')
      : t('settings:delegateUserTypeAlways');

  const showUntil =
    (editingDelegation
      ? delegationDraft.delegateUserType
      : profile?.delegateUserType) === 'until';

  const delegationOn = editingDelegation
    ? delegationDraft.delegateIsActive
    : Boolean(profile?.delegateIsActive);

  function selectTab(next: SettingsTab) {
    if (next === activeTab) return;
    if (identityDirty || delegationDirty) {
      if (!window.confirm(t('settings:unsavedWarning'))) return;
      if (profile) {
        setIdentityDraft(identityFromProfile(profile));
        setDelegationDraft(delegationFromProfile(profile));
      }
      setEditingIdentity(false);
      setEditingDelegation(false);
      setIdentityErrors({});
      setDelegationErrors({});
      setPendingAvatar(null);
    }
    setActiveTab(next);
  }

  return (
    <Page width="full">
      <PageHeader
        title={t('settings:profileSettings')}
        description={t('settings:description')}
      />
      <PageBody className="space-y-4">
        {!profile ? (
          <p className="text-brand-muted text-sm">{t('common:loading')}</p>
        ) : (
          <>
            {visibleTabs.length > 1 ? (
              <SegmentTabs
                aria-label={t('settings:tabsAria')}
                value={activeTab}
                onChange={selectTab}
                items={visibleTabs.map((id) => ({
                  id,
                  label: t(`settings:tabs.${id}`),
                }))}
              />
            ) : null}

            {activeTab === 'profile' ? (
              <div className="space-y-2">
            <Surface className="space-y-4 rounded-xl border border-brand-border bg-clm-surface p-5 shadow-[var(--clm-shadow-sm)]">
              <SectionHeader
                title={t('settings:identity')}
                hint={t('settings:identityHint')}
                editing={editingIdentity}
                saving={savingIdentity}
                onEdit={startIdentityEdit}
                onCancel={cancelIdentityEdit}
                onSave={() => void saveIdentity()}
              />

              <div className="flex flex-wrap items-center gap-4">
                <ImageUploader
                  value={avatarPreviewUrl}
                  disabled={!editingIdentity}
                  label={t('settings:changeAvatar')}
                  removeLabel={t('settings:removeAvatar')}
                  placeholder={initials}
                  presignPath="/profile/presign-upload"
                  uploadPurpose="avatar"
                  onInvalidType={() =>
                    toastError(t('settings:avatarInvalidType'))
                  }
                  onChange={(_file, previewUrl, uploaded) => {
                    setAvatarPreviewUrl(previewUrl);
                    setPendingAvatar(uploaded ?? null);
                    setAvatarCleared(previewUrl == null);
                  }}
                />
                {editingIdentity ? (
                  <p className="text-brand-muted text-xs">
                    {t('settings:avatarLocalHint')}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label={t('settings:firstName')}
                  value={identityDraft.firstName}
                  editing={editingIdentity}
                  required
                  error={identityErrors.firstName}
                  placeholder={t('settings:firstNamePlaceholder')}
                  onChange={(v) =>
                    setIdentityDraft((d) => ({ ...d, firstName: v }))
                  }
                />
                <Field
                  label={t('settings:lastName')}
                  value={identityDraft.lastName}
                  editing={editingIdentity}
                  required
                  error={identityErrors.lastName}
                  placeholder={t('settings:lastNamePlaceholder')}
                  onChange={(v) =>
                    setIdentityDraft((d) => ({ ...d, lastName: v }))
                  }
                />
                <Field
                  label={t('settings:phone')}
                  value={identityDraft.phone}
                  editing={editingIdentity}
                  error={identityErrors.phone}
                  placeholder={t('settings:phonePlaceholder')}
                  onChange={(v) =>
                    setIdentityDraft((d) => ({ ...d, phone: v }))
                  }
                />
                <StaticField
                  label={t('settings:email')}
                  value={profile.email}
                />
                {isVendor ? null : (
                  <StaticField
                    label={t('settings:employeeId')}
                    value={profile.employeeId}
                  />
                )}
                <StatusField status={profile.status} />
              </div>
            </Surface>

            {isVendor ? null : (
            <Surface className="space-y-4 rounded-xl border border-brand-border bg-clm-surface p-5 shadow-[var(--clm-shadow-sm)]">
              <div>
                <h2 className="clm-section-title">
                  {t('settings:organisation')}
                </h2>
                <p className="mt-0.5 text-sm text-brand-ink/60">
                  {t('settings:organisationHint')}
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <StaticField
                  label={t('settings:primaryManager')}
                  value={profile.primaryManagerName}
                  emptyLabel={t('settings:managerPlaceholder')}
                />
                <StaticField
                  label={t('settings:secondaryManager')}
                  value={profile.secondaryManagerName}
                  emptyLabel={t('settings:managerPlaceholder')}
                />
              </div>
              <div>
                <p className="mb-1 text-sm font-medium">
                  {t('settings:assignments')}
                </p>
                {assignments.length === 0 ? (
                  <p className="text-brand-muted text-sm">
                    {t('settings:noAssignments')}
                  </p>
                ) : (
                  <ul className="flex flex-wrap gap-2">
                    {assignments.map((a) => {
                      const label = `${a.departmentName} · ${a.roleName}`;
                      return (
                        <li
                          key={`${a.departmentId}-${a.roleId}`}
                          className={umChipClass}
                          title={label}
                        >
                          <span className="truncate">{label}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </Surface>
            )}
              </div>
            ) : null}

            {activeTab === 'delegation' ? (
            <Surface className="space-y-4 rounded-xl border border-brand-border bg-clm-surface p-5 shadow-[var(--clm-shadow-sm)]">
              <SectionHeader
                title={t('settings:delegation')}
                hint={t('settings:delegationHint')}
                editing={editingDelegation}
                saving={savingDelegation}
                onEdit={startDelegationEdit}
                onCancel={cancelDelegationEdit}
                onSave={() => void saveDelegation()}
              />

              <div className="flex items-center justify-between gap-3 rounded-xl border border-brand-border bg-brand-hover px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-brand-ink">
                    {t('settings:delegationActive')}
                  </p>
                  <p className="text-xs text-brand-ink/55">
                    {t('settings:delegationActiveHint')}
                  </p>
                </div>
                <Switch
                  checked={delegationOn}
                  disabled={!editingDelegation}
                  onCheckedChange={(enabled) =>
                    setDelegationDraft((d) => ({
                      ...d,
                      delegateIsActive: enabled,
                    }))
                  }
                />
              </div>

              {delegationOn ? (
                <>
                  <div className="flex flex-col gap-4 sm:flex-row">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <Label>{t('settings:delegateUser')}</Label>
                      {editingDelegation ? (
                        <>
                          <UmSelect
                            value={delegationDraft.delegateUserId}
                            onChange={(v) =>
                              setDelegationDraft((d) => ({
                                ...d,
                                delegateUserId: v,
                              }))
                            }
                            options={userOptions}
                            placeholder={t('settings:delegateUserPlaceholder')}
                          />
                          {delegationErrors.delegateUserId ? (
                            <p className="text-xs text-red-600">
                              {delegationErrors.delegateUserId}
                            </p>
                          ) : null}
                        </>
                      ) : (
                        <DisplayValue
                          value={delegateLabel}
                          empty={t('settings:delegateUserPlaceholder')}
                        />
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <div className="flex items-center gap-0.5">
                        <Label>{t('settings:delegateUserType')}</Label>
                        <FieldHelpIcon
                          text={t('settings:delegateUserTypeHelp')}
                        >
                          <div className="space-y-2.5">
                            <div>
                              <p className="text-xs font-semibold text-foreground">
                                {t('settings:delegateUserTypeAlways')}
                              </p>
                              <p className="mt-0.5 text-xs leading-relaxed text-brand-muted">
                                {t('settings:delegateUserTypeAlwaysHelp')}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs font-semibold text-foreground">
                                {t('settings:delegateUserTypeUntil')}
                              </p>
                              <p className="mt-0.5 text-xs leading-relaxed text-brand-muted">
                                {t('settings:delegateUserTypeUntilHelp')}
                              </p>
                            </div>
                          </div>
                        </FieldHelpIcon>
                      </div>
                      {editingDelegation ? (
                        <UmSelect
                          value={delegationDraft.delegateUserType}
                          onChange={(v) =>
                            setDelegationDraft((d) => ({
                              ...d,
                              delegateUserType:
                                v === 'until' ? 'until' : 'always',
                            }))
                          }
                          options={[
                            {
                              id: 'always',
                              label: t('settings:delegateUserTypeAlways'),
                            },
                            {
                              id: 'until',
                              label: t('settings:delegateUserTypeUntil'),
                            },
                          ]}
                          placeholder={t('settings:delegateUserType')}
                        />
                      ) : (
                        <DisplayValue
                          value={profile.delegateUserId ? typeLabel : null}
                          empty={t('settings:notProvided')}
                        />
                      )}
                    </div>
                  </div>

                  {showUntil ? (
                    <div className="flex flex-col gap-4 sm:flex-row">
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <Label>
                          <RequiredLabel required={editingDelegation}>
                            {t('settings:delegateFrom')}
                          </RequiredLabel>
                        </Label>
                        {editingDelegation ? (
                          <>
                            <input
                              type="date"
                              className={
                                delegationErrors.delegateFrom
                                  ? umInputErrorClass
                                  : umInputClass
                              }
                              value={delegationDraft.delegateFrom}
                              onChange={(e) =>
                                setDelegationDraft((d) => ({
                                  ...d,
                                  delegateFrom: e.target.value,
                                }))
                              }
                            />
                            {delegationErrors.delegateFrom ? (
                              <p className="text-xs text-red-600">
                                {delegationErrors.delegateFrom}
                              </p>
                            ) : null}
                          </>
                        ) : (
                          <DisplayValue
                            value={profile.delegateFrom}
                            empty={t('settings:notProvided')}
                          />
                        )}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <Label>
                          <RequiredLabel required={editingDelegation}>
                            {t('settings:delegateTo')}
                          </RequiredLabel>
                        </Label>
                        {editingDelegation ? (
                          <>
                            <input
                              type="date"
                              className={
                                delegationErrors.delegateTo
                                  ? umInputErrorClass
                                  : umInputClass
                              }
                              value={delegationDraft.delegateTo}
                              onChange={(e) =>
                                setDelegationDraft((d) => ({
                                  ...d,
                                  delegateTo: e.target.value,
                                }))
                              }
                            />
                            {delegationErrors.delegateTo ? (
                              <p className="text-xs text-red-600">
                                {delegationErrors.delegateTo}
                              </p>
                            ) : null}
                          </>
                        ) : (
                          <DisplayValue
                            value={profile.delegateTo}
                            empty={t('settings:notProvided')}
                          />
                        )}
                      </div>
                    </div>
                  ) : null}
                </>
              ) : null}
            </Surface>
            ) : null}

            {activeTab === 'preferences' ? (
              <div className="space-y-2">
            <Surface className="space-y-4 rounded-xl border border-[var(--clm-surface-border)] bg-[var(--clm-surface)] p-5 shadow-[var(--clm-shadow-sm)]">
              <div>
                <h2 className="clm-section-title">
                  {t('settings:appearance')}
                </h2>
                <p className="mt-0.5 text-sm text-[color:var(--clm-ink-muted)]">
                  {t('settings:appearanceHint')}
                </p>
              </div>
              <AppearanceThemeControl />
            </Surface>

            <Surface className="space-y-4 rounded-xl border border-[var(--clm-surface-border)] bg-[var(--clm-surface)] p-5 shadow-[var(--clm-shadow-sm)]">
              <div>
                <h2 className="clm-section-title">
                  {t('settings:language')}
                </h2>
                <p className="mt-0.5 text-sm text-[color:var(--clm-ink-muted)]">
                  {t('settings:languageHint')}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  className="cursor-pointer rounded-xl"
                  variant={currentLanguage === 'en' ? 'primary' : 'secondary'}
                  onPress={() => void onLanguageChange('en')}
                >
                  English
                </Button>
                <Button
                  size="sm"
                  className="cursor-pointer rounded-xl"
                  variant={currentLanguage === 'ar' ? 'primary' : 'secondary'}
                  onPress={() => void onLanguageChange('ar')}
                >
                  العربية
                </Button>
              </div>
            </Surface>

            <Surface className="space-y-4 rounded-xl border border-[var(--clm-surface-border)] bg-[var(--clm-surface)] p-5 shadow-[var(--clm-shadow-sm)]">
              <div>
                <h2 className="clm-section-title">
                  {t('settings:notifications')}
                </h2>
                <p className="mt-0.5 text-sm text-[color:var(--clm-ink-muted)]">
                  {t('settings:notificationsHint')}
                </p>
              </div>
              <NotificationChannelPreferences />
            </Surface>
              </div>
            ) : null}

            {activeTab === 'security' ? (
            <Surface className="space-y-4 rounded-xl border border-brand-border bg-clm-surface p-5 shadow-[var(--clm-shadow-sm)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="clm-section-title">
                    {t('settings:session')}
                  </h2>
                  <p className="mt-0.5 text-sm text-brand-ink/60">
                    {t('settings:sessionHint')}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="danger"
                  className="cursor-pointer rounded-xl"
                  onPress={() => void signOut()}
                >
                  {t('common:signOut')}
                </Button>
              </div>
            </Surface>
            ) : null}

            {activeTab === 'ai' ? <AiSettingsPlaceholder /> : null}
          </>
        )}
      </PageBody>
    </Page>
  );
}

function SectionHeader({
  title,
  hint,
  editing,
  saving,
  onEdit,
  onCancel,
  onSave,
}: {
  title: string;
  hint: string;
  editing: boolean;
  saving: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="clm-section-title">
          {title}
        </h2>
        <p className="mt-0.5 text-sm text-brand-ink/60">{hint}</p>
      </div>
      {!editing ? (
        <Button
          size="sm"
          variant="ghost"
          isIconOnly
          className="cursor-pointer rounded-xl text-brand-ink/70 hover:bg-brand-hover hover:text-brand"
          aria-label={t('common:edit')}
          onPress={onEdit}
        >
          <PencilSquareIcon className="h-4 w-4" />
        </Button>
      ) : (
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="ghost"
            className="cursor-pointer rounded-xl"
            onPress={onCancel}
          >
            {t('common:cancel')}
          </Button>
          <Button
            size="sm"
            variant="primary"
            className="cursor-pointer rounded-xl"
            isDisabled={saving}
            isPending={saving}
            onPress={onSave}
          >
            {t('common:save')}
          </Button>
        </div>
      )}
    </div>
  );
}

function DisplayValue({
  value,
  empty,
}: {
  value: string | null | undefined;
  empty: string;
}) {
  const raw = value?.trim() ?? '';
  return (
    <div
      className={cn(
        'w-full text-sm leading-5',
        raw ? 'text-foreground' : 'text-brand-ink/45',
      )}
      title={raw || undefined}
    >
      {raw || empty}
    </div>
  );
}

function Field({
  label,
  value,
  editing,
  onChange,
  required,
  error,
  placeholder,
}: {
  label: string;
  value: string;
  editing: boolean;
  onChange: (v: string) => void;
  required?: boolean;
  error?: string;
  placeholder?: string;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <Label>
        <RequiredLabel required={Boolean(required)}>{label}</RequiredLabel>
      </Label>
      {editing ? (
        <>
          <Input
            className={error ? umInputErrorClass : umInputClass}
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
          {error ? <p className="text-xs text-red-600">{error}</p> : null}
        </>
      ) : (
        <DisplayValue
          value={value}
          empty={placeholder ?? t('settings:notProvided')}
        />
      )}
    </div>
  );
}

function StaticField({
  label,
  value,
  emptyLabel,
}: {
  label: string;
  value: string | null | undefined;
  emptyLabel?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <Label>{label}</Label>
      <DisplayValue
        value={value}
        empty={emptyLabel ?? t('settings:notProvided')}
      />
    </div>
  );
}

function StatusField({ status }: { status: string }) {
  const { t } = useTranslation();

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <Label>{t('settings:status')}</Label>
      <div className="flex items-center">
        <StatusBadge status={status} />
      </div>
    </div>
  );
}
