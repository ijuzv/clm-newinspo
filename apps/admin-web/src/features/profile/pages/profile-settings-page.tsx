import { useEffect, useState } from 'react';
import { useTranslation } from '@clm/language';
import { updateProfile } from '../../../lib/profile/api.js';
import { loadProfile, useProfileStore } from '../../../lib/profile/store.js';
import { authClient } from '../../../lib/auth-client.js';
import {
  Page,
  PageHeader,
} from '../../tenant-management/components/ui.js';
import { Button, Card, Input } from '../../../components/ui/index.js';
import { toastError, toastSuccess } from '../../../lib/toast.js';

export function ProfileSettingsPage() {
  const { t } = useTranslation();
  const { profile } = useProfileStore();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFirstName(profile.firstName);
    setLastName(profile.lastName);
    setPhone(profile.phone ?? '');
  }, [profile]);

  async function onSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        firstName,
        lastName,
        phone: phone || null,
      });
      await loadProfile({ force: true });
      toastSuccess(t('userManagement:profileSaved'));
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function onChangePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      const result = await authClient.changePassword({
        currentPassword,
        newPassword,
      });
      if (result.error) {
        toastError(result.error.message ?? 'Password change failed');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      toastSuccess(t('userManagement:profileSaved'));
    } catch (err) {
      toastError(err instanceof Error ? err.message : 'Password change failed');
    }
  }

  return (
    <Page narrow>
      <PageHeader
        title={t('userManagement:profileTitle')}
        description="Update your profile details. Email cannot be changed."
      />

      <div className="ui-detail-body">
        <form onSubmit={(e) => void onSaveProfile(e)}>
          <Card title="Profile">
            <div className="grid gap-4">
              <Input
                label={t('userManagement:fields.firstName')}
                required
                value={firstName}
                onChange={setFirstName}
              />
              <Input
                label={t('userManagement:fields.lastName')}
                required
                value={lastName}
                onChange={setLastName}
              />
              <Input
                label={t('userManagement:fields.email')}
                disabled
                value={profile?.email ?? ''}
              />
              <Input
                label={t('userManagement:fields.phone')}
                value={phone}
                onChange={setPhone}
              />
              <div className="ui-form-actions">
                <Button type="submit" isDisabled={saving} isPending={saving}>
                  {t('common:save')}
                </Button>
              </div>
            </div>
          </Card>
        </form>

        <form onSubmit={(e) => void onChangePassword(e)}>
          <Card title={t('auth:resetPassword')}>
            <div className="grid gap-4">
              <Input
                label="Current password"
                type="password"
                required
                value={currentPassword}
                onChange={setCurrentPassword}
              />
              <Input
                label="New password"
                type="password"
                required
                value={newPassword}
                onChange={setNewPassword}
              />
              <div className="ui-form-actions">
                <Button type="submit">{t('common:save')}</Button>
              </div>
            </div>
          </Card>
        </form>
      </div>
    </Page>
  );
}
