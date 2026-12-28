import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from '@clm/language';
import { Chip, Label, Spinner } from '@heroui/react';
import {
  CalendarDaysIcon,
  CheckCircleIcon,
  CloudArrowUpIcon,
  PaperClipIcon,
} from '@heroicons/react/24/outline';
import { Button } from '../../form-builder/ui/button.js';
import { Input } from '../../form-builder/ui/input.js';
import { Textarea } from '../../form-builder/ui/textarea.js';
import { useDepartmentsDropdown } from '../../form-builder/api/queries.js';
import { toast } from '../../form-builder/lib/toast.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import { vendorsApi } from '../../vendor-management/api/vendors-api.js';
import { useCreateRfp } from '../api/queries.js';
import type { AssignedVendorRef, CreateRfpBody } from '../lib/types.js';
import { FormSection } from './procurement-ui.js';
import { VendorMultiSelect } from './vendor-multi-select.js';

function RfpField({
  label,
  htmlFor,
  required,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor} className="text-sm font-medium text-foreground">
        {label}
        {required ? (
          <span className="text-danger ms-0.5" aria-hidden>
            *
          </span>
        ) : null}
      </Label>
      {children}
      {error ? (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs leading-snug text-brand-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export const RFP_CREATE_FORM_ID = 'rfp-create-form';

type Props = {
  onCreated: (rfpId: string) => void;
  onPendingChange?: (pending: boolean) => void;
};

export function RfpCreateForm({ onCreated, onPendingChange }: Props) {
  const { t } = useTranslation();
  const create = useCreateRfp();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [scope, setScope] = useState('');
  const [departmentCode, setDepartmentCode] = useState('');
  const [budgetRange, setBudgetRange] = useState('');
  const [submissionDeadline, setSubmissionDeadline] = useState('');
  const [evaluationCriteria, setEvaluationCriteria] = useState('');
  const [selectedVendorIds, setSelectedVendorIds] = useState<string[]>([]);
  const [requirementsFile, setRequirementsFile] = useState<{
    name: string;
    sizeBytes: number;
  } | null>(null);
  const [showErrors, setShowErrors] = useState(false);

  useEffect(() => {
    onPendingChange?.(create.isPending);
  }, [create.isPending, onPendingChange]);

  const departmentsQuery = useDepartmentsDropdown();
  const departmentOptions = useMemo(
    () =>
      (departmentsQuery.data ?? []).map((d) => ({
        id: d.value,
        label: d.label,
      })),
    [departmentsQuery.data],
  );

  const departmentLabel = useMemo(() => {
    const match = departmentOptions.find((o) => o.id === departmentCode);
    return match?.label ?? '';
  }, [departmentCode, departmentOptions]);

  const vendorsQuery = useQuery({
    queryKey: ['vendors', 'rfp-picker'],
    queryFn: () =>
      vendorsApi.list({ page: 1, pageSize: 100, status: 'active' }),
  });

  const vendorById = useMemo(() => {
    const map = new Map<string, AssignedVendorRef>();
    for (const v of vendorsQuery.data?.items ?? []) {
      map.set(v.id, {
        id: v.id,
        name: v.organisationName,
        code: v.organisationCode,
      });
    }
    return map;
  }, [vendorsQuery.data?.items]);

  const checklist = useMemo(
    () => [
      { ok: title.trim().length > 0, label: t('rfp:fields.title') },
      { ok: departmentCode.length > 0, label: t('rfp:fields.department') },
      {
        ok: submissionDeadline.length > 0,
        label: t('rfp:fields.deadline'),
      },
      { ok: description.trim().length > 0, label: t('rfp:fields.description') },
      { ok: scope.trim().length > 0, label: t('rfp:fields.scope') },
      {
        ok: evaluationCriteria.trim().length > 0,
        label: t('rfp:fields.evaluationCriteria'),
      },
    ],
    [
      title,
      departmentCode,
      submissionDeadline,
      description,
      scope,
      evaluationCriteria,
      t,
    ],
  );

  const readyCount = checklist.filter((c) => c.ok).length;

  function buildAssigned(): AssignedVendorRef[] {
    return selectedVendorIds
      .map((id) => vendorById.get(id))
      .filter((v): v is AssignedVendorRef => !!v);
  }

  function validate(): boolean {
    setShowErrors(true);
    if (!title.trim()) return false;
    if (!departmentCode) return false;
    if (!submissionDeadline) return false;
    if (!description.trim()) return false;
    if (!scope.trim()) return false;
    if (!evaluationCriteria.trim()) return false;
    return true;
  }

  async function submit(publish: boolean) {
    if (!validate()) {
      toast.error(t('rfp:create.validationIncomplete'));
      return;
    }
    if (departmentsQuery.isError) {
      toast.error(t('rfp:create.departmentsLoadError'));
      return;
    }

    const body: CreateRfpBody = {
      title: title.trim(),
      description: description.trim(),
      scope: scope.trim(),
      department: departmentLabel || departmentCode,
      budgetRange: budgetRange.trim() || undefined,
      submissionDeadline,
      evaluationCriteria: evaluationCriteria.trim(),
      requirementsFile,
      assignedVendors: buildAssigned(),
      publish,
    };

    try {
      const row = await create.mutateAsync(body);
      toast.success(
        publish ? t('rfp:toast.published') : t('rfp:toast.draftSaved'),
      );
      onCreated(row.id);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('rfp:errors.saveFailed'));
    }
  }

  const departmentError =
    showErrors && !departmentCode ? t('rfp:create.departmentRequired') : null;

  return (
    <form
      id={RFP_CREATE_FORM_ID}
      className="min-w-0"
      onSubmit={(e) => {
        e.preventDefault();
        const submitter = (e.nativeEvent as SubmitEvent)
          .submitter as HTMLButtonElement | null;
        const publish = submitter?.dataset.publish !== 'false';
        void submit(publish);
      }}
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <FormSection
            accent="sky"
            title={t('rfp:sections.overview')}
            description={t('rfp:sections.overviewHint')}
          >
            <div className="space-y-4">
              <RfpField
                label={t('rfp:fields.title')}
                htmlFor="rfp-title"
                required
              >
                <Input
                  id="rfp-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t('rfp:create.titlePlaceholder')}
                  className="h-10"
                />
              </RfpField>

              <div className="grid gap-4 sm:grid-cols-2">
                <RfpField
                  label={t('rfp:fields.department')}
                  required
                  hint={
                    departmentsQuery.isLoading ? t('common:loading') : undefined
                  }
                  error={departmentError}
                >
                  {departmentsQuery.isLoading ? (
                    <div className="border-brand-border flex h-10 items-center gap-2 rounded-lg border bg-brand-hover px-3 text-sm text-brand-muted">
                      <Spinner size="sm" />
                      {t('common:loading')}
                    </div>
                  ) : departmentsQuery.isError ? (
                    <p className="text-sm text-danger">
                      {t('rfp:create.departmentsLoadError')}
                    </p>
                  ) : (
                    <UmSelect
                      value={departmentCode}
                      onChange={setDepartmentCode}
                      options={departmentOptions}
                      placeholder={t('contracts:selectDepartment')}
                      disabled={
                        create.isPending || departmentOptions.length === 0
                      }
                      className="w-full"
                      aria-label={t('rfp:fields.department')}
                    />
                  )}
                </RfpField>

                <RfpField
                  label={t('rfp:fields.deadline')}
                  htmlFor="rfp-deadline"
                  required
                  hint={t('rfp:create.deadlineHint')}
                >
                  <div className="relative">
                    <Input
                      id="rfp-deadline"
                      type="date"
                      value={submissionDeadline}
                      onChange={(e) => setSubmissionDeadline(e.target.value)}
                      className="h-10 pe-3"
                    />
                    <CalendarDaysIcon
                      className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink/45"
                      aria-hidden
                    />
                  </div>
                </RfpField>
              </div>

              <RfpField
                label={t('rfp:fields.budget')}
                htmlFor="rfp-budget"
                hint={t('rfp:create.budgetHint')}
              >
                <Input
                  id="rfp-budget"
                  value={budgetRange}
                  onChange={(e) => setBudgetRange(e.target.value)}
                  placeholder={t('rfp:fields.budgetPlaceholder')}
                  className="h-10"
                />
              </RfpField>
            </div>
          </FormSection>

          <FormSection
            accent="violet"
            title={t('rfp:sections.requirements')}
            description={t('rfp:sections.requirementsHint')}
          >
            <div className="space-y-4">
              <RfpField
                label={t('rfp:fields.description')}
                htmlFor="rfp-desc"
                required
              >
                <Textarea
                  id="rfp-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t('rfp:create.descriptionPlaceholder')}
                  className="min-h-[5.5rem] resize-y"
                />
              </RfpField>

              <RfpField
                label={t('rfp:fields.scope')}
                htmlFor="rfp-scope"
                required
              >
                <Textarea
                  id="rfp-scope"
                  rows={2}
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                  placeholder={t('rfp:create.scopePlaceholder')}
                  className="min-h-[4.5rem] resize-y"
                />
              </RfpField>

              <RfpField
                label={t('rfp:fields.evaluationCriteria')}
                htmlFor="rfp-criteria"
                required
              >
                <Textarea
                  id="rfp-criteria"
                  rows={3}
                  value={evaluationCriteria}
                  onChange={(e) => setEvaluationCriteria(e.target.value)}
                  placeholder={t('rfp:create.criteriaPlaceholder')}
                  className="min-h-[5.5rem] resize-y"
                />
              </RfpField>

              <RfpField label={t('rfp:fields.requirementsUpload')}>
                <div className="rounded-xl border-2 border-dashed border-violet-200/80 bg-violet-50/30 px-4 py-5 text-center transition-colors hover:border-violet-300 hover:bg-violet-50/50 dark:border-violet-900/50 dark:bg-violet-950/20">
                  <CloudArrowUpIcon
                    className="mx-auto h-9 w-9 text-violet-500/80"
                    aria-hidden
                  />
                  <p className="mt-2 text-sm font-medium text-foreground">
                    {t('rfp:create.uploadTitle')}
                  </p>
                  <p className="mt-1 text-xs text-brand-muted">
                    {t('rfp:create.uploadHint')}
                  </p>
                  <input
                    ref={fileInputRef}
                    id="rfp-req-file"
                    type="file"
                    accept=".pdf,.doc,.docx,.xlsx,.xls"
                    // className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) {
                        setRequirementsFile(null);
                        return;
                      }
                      setRequirementsFile({
                        name: file.name,
                        sizeBytes: file.size,
                      });
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3 gap-1.5"
                    disabled={create.isPending}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <PaperClipIcon className="h-4 w-4" aria-hidden />
                    {requirementsFile
                      ? t('rfp:create.replaceFile')
                      : t('rfp:create.chooseFile')}
                  </Button>
                </div>
                {requirementsFile ? (
                  <Chip variant="soft" color="accent" className="mt-2">
                    {requirementsFile.name} (
                    {Math.round(requirementsFile.sizeBytes / 1024)} KB)
                  </Chip>
                ) : null}
              </RfpField>
            </div>
          </FormSection>

          <FormSection
            accent="emerald"
            title={t('rfp:sections.vendors')}
            description={t('rfp:sections.vendorsHint')}
          >
            {vendorsQuery.isLoading && (
              <p className="text-sm text-brand-muted">{t('common:loading')}</p>
            )}
            {vendorsQuery.data && (
              <VendorMultiSelect
                vendors={vendorsQuery.data.items}
                selectedIds={selectedVendorIds}
                onChange={setSelectedVendorIds}
                disabled={create.isPending}
              />
            )}
          </FormSection>
        </div>

        <aside className="lg:sticky lg:top-4">
          <div className="rounded-2xl border border-brand-border bg-clm-surface p-4 shadow-sm">
            <h3 className="text-sm font-semibold text-foreground">
              {t('rfp:create.summaryTitle')}
            </h3>
            <p className="mt-1 text-xs text-brand-muted">
              {t('rfp:create.summaryHint', {
                done: readyCount,
                total: checklist.length,
              })}
            </p>
            <ul className="mt-3 space-y-2">
              {checklist.map((item) => (
                <li
                  key={item.label}
                  className="flex items-start gap-2 text-xs text-brand-ink/70"
                >
                  <CheckCircleIcon
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      item.ok ? 'text-emerald-600' : 'text-brand-ink/35'
                    }`}
                    aria-hidden
                  />
                  <span className={item.ok ? 'text-foreground' : undefined}>
                    {item.label}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-4 border-t border-brand-border pt-3 text-xs text-brand-ink/70">
              <p>
                {t('rfp:create.selectedCount', {
                  count: selectedVendorIds.length,
                })}
              </p>
              {departmentLabel ? (
                <p className="mt-1 truncate font-medium text-foreground">
                  {departmentLabel}
                </p>
              ) : null}
            </div>
          </div>
        </aside>
      </div>
    </form>
  );
}
