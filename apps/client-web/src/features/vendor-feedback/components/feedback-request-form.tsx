import { useMemo, useState, type FormEvent } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import { useTranslation } from '@clm/language';
import { Button, Spinner } from '@heroui/react';
import { Calendar } from '../../form-builder/ui/calendar.js';
import { Input } from '../../form-builder/ui/input.js';
import { Label } from '../../form-builder/ui/label.js';
import { fieldDateInputClass } from '../../../lib/field-styles.js';
import { claimOverlay } from '../../../lib/exclusive-overlay.js';
import { MultiSelect } from '../../user-management/components/shared/multi-select.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import { useUsersList } from '../../user-management/api/queries.js';
import { FormSection } from '../../rfp-management/components/procurement-ui.js';
import { useCreateFeedbackRequest } from '../api/queries.js';
import type { VendorFeedbackVendor } from '../lib/types.js';
import { toast } from '../../form-builder/lib/toast.js';

type Props = {
  vendors: VendorFeedbackVendor[];
  defaultClient: string;
  /** Skip FormSection chrome (e.g. inside a modal). */
  bare?: boolean;
  onSuccess?: () => void;
};

function reviewerLabel(name: string, departmentNames: string[], email: string) {
  const dept = departmentNames[0]?.trim();
  if (dept) return `${name} · ${dept}`;
  if (email) return `${name} · ${email}`;
  return name;
}

function openNativeDatePicker(el: HTMLInputElement): void {
  claimOverlay(() => { });
  if (typeof el.showPicker === 'function') {
    try {
      el.showPicker();
    } catch {
      /* unsupported — native control still works */
    }
  }
}

export function FeedbackRequestForm({
  vendors,
  defaultClient,
  bare = false,
  onSuccess,
}: Props) {
  const { t } = useTranslation();
  const create = useCreateFeedbackRequest();
  const usersQuery = useUsersList({ page: 1, pageSize: 200, status: 'active' });
  const [clientOrganization, setClientOrganization] = useState(defaultClient);
  const [vendorId, setVendorId] = useState(vendors[0]?.id ?? '');
  const [contractReference, setContractReference] = useState('');
  const [title, setTitle] = useState('');
  const [reviewerIds, setReviewerIds] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });

  const vendorOptions = useMemo(
    () => vendors.map((v) => ({ id: v.id, label: v.name })),
    [vendors],
  );

  const reviewerOptions = useMemo(
    () =>
      (usersQuery.data?.items ?? []).map((u) => ({
        value: u.id,
        label: reviewerLabel(u.name, u.departmentNames, u.email),
      })),
    [usersQuery.data?.items],
  );

  const dueDateSelected = useMemo(() => {
    if (!dueDate) return undefined;
    const parsed = parseISO(dueDate);
    return isValid(parsed) ? parsed : undefined;
  }, [dueDate]);

  /** Match UmSelect (h-9) — form-builder Input defaults to h-10 and cn does not tw-merge. */
  const controlClass = '!h-9 !min-h-9 !max-h-9 box-border !py-0 shadow-none';

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!vendorId || !title.trim() || reviewerIds.length === 0) {
      toast.error(t('vendorFeedback:form.validation'));
      return;
    }
    try {
      await create.mutateAsync({
        clientOrganization,
        vendorId,
        contractReference,
        title,
        reviewerIds: [...reviewerIds, '__current_user__'],
        dueDate,
      });
      toast.success(t('vendorFeedback:form.sent'));
      setTitle('');
      setContractReference('');
      setReviewerIds([]);
      onSuccess?.();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t('vendorFeedback:errors.saveFailed'),
      );
    }
  }

  const form = (
    <form
      className="grid gap-4 lg:grid-cols-2 w-full"
      onSubmit={(e) => void onSubmit(e)}
    >
      <div className="space-y-1.5 lg:col-span-2 w-full">
        <Label>{t('vendorFeedback:form.client')}</Label>
        <Input
          className={controlClass}
          value={clientOrganization}
          onChange={(e) => setClientOrganization(e.target.value)}
          placeholder={t('vendorFeedback:form.clientPlaceholder')}
        />
      </div>
      <div className="grid gap-4 lg:col-span-2 lg:grid-cols-2">
        <div className="space-y-1.5 w-full min-w-0">
          <Label>{t('vendorFeedback:form.vendor')}</Label>
          <div className="w-full min-w-0">
            <UmSelect
              value={vendorId}
              onChange={setVendorId}
              options={vendorOptions}
              placeholder={t('vendorFeedback:form.vendor')}
              popoverLayer="modal"
            />
          </div>
        </div>
        <div className="space-y-1.5 w-full min-w-0">
          <Label>{t('vendorFeedback:form.contract')}</Label>
          <Input
            className={controlClass}
            value={contractReference}
            onChange={(e) => setContractReference(e.target.value)}
            placeholder="CTR-2026-0000"
          />
        </div>
      </div>
      <div className="grid gap-4 lg:col-span-2 lg:grid-cols-2">
        <div className="space-y-1.5 w-full min-w-0">
          <Label>{t('vendorFeedback:form.campaignTitle')}</Label>
          <Input
            className={controlClass}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('vendorFeedback:form.campaignPlaceholder')}
          />
        </div>
        <div className="space-y-1.5 w-full min-w-0">
          <Label>{t('vendorFeedback:form.dueDate')}</Label>
          <Calendar
            mode="single"
            selected={dueDateSelected}
            className={`${controlClass} ${fieldDateInputClass}`}
            onSelect={(d) => {
              setDueDate(d ? format(d, 'yyyy-MM-dd') : '');
            }}
            onClick={(e) => {
              openNativeDatePicker(e.currentTarget);
            }}
          />
        </div>
      </div>
      <div className="space-y-1.5 lg:col-span-2">
        <Label>{t('vendorFeedback:form.reviewers')}</Label>
        {usersQuery.isLoading ? (
          <div className="border-brand-border flex h-9 items-center gap-2 rounded-lg border bg-brand-hover px-3 text-sm text-brand-muted">
            <Spinner size="sm" />
            {t('common:loading')}
          </div>
        ) : usersQuery.isError ? (
          <p className="text-sm text-danger">
            {t('vendorFeedback:form.reviewersLoadError')}
          </p>
        ) : (
          <MultiSelect
            className="[&>button]:!h-9 [&>button]:!min-h-9 [&>button]:!max-h-9 [&>button]:!py-0"
            options={reviewerOptions}
            value={reviewerIds}
            onChange={setReviewerIds}
            placeholder={t('vendorFeedback:form.reviewersPlaceholder')}
            searchable
            disabled={create.isPending || reviewerOptions.length === 0}
          />
        )}
        <p className="text-xs text-brand-muted">
          {t('vendorFeedback:form.reviewersHint')}
        </p>
      </div>
      <div className="flex items-end lg:col-span-2">
        <Button type="submit" isPending={create.isPending}>
          {t('vendorFeedback:form.trigger')}
        </Button>
      </div>
    </form>
  );

  if (bare) return form;

  return (
    <FormSection
      title={t('vendorFeedback:form.title')}
      description={t('vendorFeedback:form.description')}
      accent="sky"
    >
      {form}
    </FormSection>
  );
}
