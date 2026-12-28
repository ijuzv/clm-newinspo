import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import {
  defaultMetadataWorkflow,
  defaultMetadataStep,
  validateMetadataStep,
  type MetadataWorkflow,
} from '@clm/workflow';
import { useTranslation } from '@clm/language';
import type { FormField } from '../../features/form-builder/lib/form-types.js';
import {
  resolveFormType,
  isEvaluationFormType,
  isQuestionnaireFormType,
  normalizeFormType,
} from '../../features/form-builder/lib/form-catalog.js';
import { canSelectFormType } from '../../features/form-builder/lib/form-type-access.js';
import { Button } from '../../features/form-builder/ui/button.js';
import { Input } from '../../features/form-builder/ui/input.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../features/form-builder/ui/select.js';
import { Card } from '../../features/form-builder/ui/card.js';
import { cn } from '../../features/form-builder/lib/utils.js';
import { MetadataWorkflowStepsPanel } from './MetadataWorkflowStepsPanel.js';
import { WorkflowPreviewPane } from './WorkflowPreviewPane.js';
import { WorkflowJsonPane } from './WorkflowJsonPane.js';
import {
  WorkflowEmptyHint,
  WorkflowFieldLabel,
  WorkflowStatusBadge,
  wf,
} from './workflow-ui.js';
import { dropDownApi } from '../../features/form-builder/api/drop-down-api.js';
import {
  dropDownKeys,
  formTemplateKeys,
} from '../../features/form-builder/api/queries.js';
import { formTemplatesApi } from '../../features/form-builder/api/form-templates-api.js';
import {
  metadataToSaveBody,
  setupToMetadata,
} from './lib/workflow-setup-mapper.js';
import {
  workflowSetupsApi,
  type GetWorkflowSetupResult,
  type WorkflowDirectory,
} from '../../lib/workflow-setups-api.js';
import { usePermissions } from '../../lib/permissions/index.js';
import {
  BuilderBody,
  BuilderContent,
  BuilderHeader,
  BuilderShell,
} from '../layout/page.js';
import {
  ArrowLeftIcon,
  CodeBracketIcon,
  DocumentTextIcon,
  EyeIcon,
  PencilIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';
import { ConfirmDialog } from '../ConfirmDialog.js';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../../features/form-builder/ui/alert-dialog.js';
import { toast } from '../../features/form-builder/lib/toast.js';
import { saveOutcomeToListTab } from '../../lib/builder-list-tabs.js';
import {
  applyProfileDefaults,
  resetWorkflowForFormType,
  workflowDesignerProfile,
} from './lib/workflow-form-type-profile.js';

type BuilderView = 'edit' | 'preview' | 'json';

export function WorkflowBuilder({
  initial,
  initialFormId,
}: {
  initial?: GetWorkflowSetupResult;
  initialFormId?: string;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { canAll } = usePermissions();
  const isEdit = !!initial?.id;
  const isPublishedEdit = initial?.status === 'published';

  const bootMetadata = useMemo(() => {
    const raw = initial?.levels?.length
      ? setupToMetadata(initial)
      : defaultMetadataWorkflow();
    const code = initial?.formTypeCode?.trim()
      ? normalizeFormType(initial.formTypeCode)
      : undefined;
    if (!code) return raw;
    const profile = workflowDesignerProfile(code);
    return {
      ...raw,
      steps: raw.steps.map((s) => applyProfileDefaults(s, profile)),
    };
  }, [initial]);

  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [formTypeCode, setFormTypeCode] = useState(
    initial?.formTypeCode?.trim()
      ? normalizeFormType(initial.formTypeCode)
      : initialFormId
        ? ''
        : 'contract',
  );
  const [formId, setFormId] = useState(
    initial?.formTemplateId ?? initialFormId ?? '',
  );
  const [metadataWorkflow, setMetadataWorkflow] =
    useState<MetadataWorkflow>(bootMetadata);
  const [allowMultipleEvaluationSteps, setAllowMultipleEvaluationSteps] =
    useState(
      () =>
        isEvaluationFormType(initial?.formTypeCode) &&
        bootMetadata.steps.length > 1,
    );
  const [view, setView] = useState<BuilderView>('edit');
  const [publishConfirm, setPublishConfirm] = useState(false);
  const [saveWarnings, setSaveWarnings] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    formType?: string;
    formId?: string;
  }>({});

  function collectSaveIssues(): string[] {
    const issues: string[] = [];
    const nextFieldErrors: {
      name?: string;
      formType?: string;
      formId?: string;
    } = {};
    if (!name.trim()) {
      const msg = t('workflow:validateNameRequired');
      issues.push(msg);
      nextFieldErrors.name = msg;
    }
    if (!formTypeCode) {
      const msg = t('workflow:validateFormTypeRequired');
      issues.push(msg);
      nextFieldErrors.formType = msg;
    }
    if (!formId) {
      const msg = t('workflow:validateFormRequired');
      issues.push(msg);
      nextFieldErrors.formId = msg;
    }
    if (!metadataWorkflow.steps.length) {
      issues.push(t('workflow:validateStepsRequired'));
    }
    for (const step of metadataWorkflow.steps) {
      for (const issue of validateMetadataStep(step)) {
        issues.push(`${step.name || t('workflow:stepName')}: ${issue.message}`);
      }
    }
    setFieldErrors(nextFieldErrors);
    return issues;
  }

  function requestSave(status: 'draft' | 'published') {
    const issues = collectSaveIssues();
    if (issues.length) {
      setSaveWarnings(issues);
      return;
    }
    setFieldErrors({});
    if (status === 'published') {
      setPublishConfirm(true);
      return;
    }
    saveMutation.mutate(status);
  }

  const rolesQuery = useQuery({
    queryKey: ['drop-down', 'roles', 'workflow'],
    queryFn: () => dropDownApi.roles({ scope: 'workflow' }),
  });

  const usersQuery = useQuery({
    queryKey: ['drop-down', 'users-with-approve-permission'],
    queryFn: dropDownApi.userListWithApprovedPermission,
  });

  const formTypesQuery = useQuery({
    queryKey: dropDownKeys.formTypes,
    queryFn: () => dropDownApi.formTypes(),
  });

  const linkedFormTemplatesStatus = isPublishedEdit ? 'published' : 'submitted';

  const formsQuery = useQuery({
    queryKey: dropDownKeys.templates(formTypeCode, linkedFormTemplatesStatus),
    queryFn: () =>
      dropDownApi.templates(formTypeCode, linkedFormTemplatesStatus),
    enabled: Boolean(formTypeCode),
  });

  const questionnaireFormsQuery = useQuery({
    queryKey: dropDownKeys.templates('questionnaire', 'published'),
    queryFn: () => dropDownApi.templates('questionnaire', 'published'),
  });

  const formDetailQuery = useQuery({
    queryKey: ['form-template', formId],
    queryFn: () => formTemplatesApi.get(formId),
    enabled: !!formId,
  });

  // Deep-link / edit: set form type from the linked template so the form select can resolve.
  useEffect(() => {
    const form = formDetailQuery.data;
    if (!form?.id || form.id !== formId) return;
    const code = resolveFormType(form.schema, form.form_type);
    if (!code || code === formTypeCode) return;
    setFormTypeCode(code);
  }, [formDetailQuery.data, formId, formTypeCode]);

  const visibleFormTypes = useMemo(
    () =>
      (formTypesQuery.data ?? []).filter((ft) => {
        if (isQuestionnaireFormType(ft.value)) return false;
        return (
          canSelectFormType(ft.value, canAll) ||
          normalizeFormType(ft.value) === normalizeFormType(formTypeCode)
        );
      }),
    [formTypesQuery.data, canAll, formTypeCode],
  );

  const selectedFormTypeId = useMemo(() => {
    if (initial?.formTypeId && !formTypeCode) return initial.formTypeId;
    return (
      formTypesQuery.data?.find(
        (ft) =>
          normalizeFormType(ft.value) === normalizeFormType(formTypeCode),
      )?.id ??
      initial?.formTypeId ??
      null
    );
  }, [formTypesQuery.data, formTypeCode, initial?.formTypeId]);

  const formFields = useMemo((): FormField[] => {
    const raw = formDetailQuery.data?.schema;
    if (!raw || typeof raw !== 'object') return [];
    const fields = (raw as { fields?: FormField[] }).fields;
    return Array.isArray(fields) ? fields : [];
  }, [formDetailQuery.data]);

  const linkedFormTitle =
    formsQuery.data?.find((f) => f.id === formId)?.label ??
    formDetailQuery.data?.title ??
    initial?.formTemplate?.title;

  const linkedFormOptions = useMemo(() => {
    const rows = formsQuery.data ?? [];
    if (
      formId &&
      linkedFormTitle &&
      !rows.some((f) => f.id === formId)
    ) {
      return [{ id: formId, label: linkedFormTitle, value: formId }, ...rows];
    }
    return rows;
  }, [formsQuery.data, formId, linkedFormTitle]);

  const saveMutation = useMutation({
    mutationFn: async (status: 'draft' | 'published') => {
      if (!formId) {
        throw new Error(t('workflow:linkedForm'));
      }
      const body = metadataToSaveBody({
        id: initial?.id,
        name,
        description,
        formTemplateId: formId,
        formTypeId: selectedFormTypeId,
        status,
        metadata: metadataWorkflow,
        formFields,
      });
      if (isPublishedEdit && initial?.id) {
        return workflowSetupsApi.publishNewVersion(initial.id, body);
      }
      if (initial?.id) {
        return workflowSetupsApi.update(initial.id, body);
      }
      return workflowSetupsApi.create(body);
    },
    onSuccess: async (row, status) => {
      await queryClient.invalidateQueries({ queryKey: ['workflow-setups'] });
      await queryClient.invalidateQueries({
        queryKey: ['workflow-setup', row.id],
      });
      await queryClient.invalidateQueries({ queryKey: formTemplateKeys.all });
      if (isPublishedEdit) {
        toast.success(
          t('workflow:publishNewVersionSuccess', {
            version: row.versionNumber,
          }),
        );
      } else if (status === 'published') {
        toast.success(row.message || t('workflow:publishSuccess'));
      } else {
        toast.success(row.message || t('workflow:draftSaved'));
      }
      void navigate({
        to: '/workflows',
        search: { status: saveOutcomeToListTab(status) },
      });
    },
    onError: (err: Error, status) => {
      toast.error(
        err.message ||
        (status === 'published'
          ? t('workflow:publishFailed')
          : t('workflow:loadFailed')),
      );
    },
  });

  const directory: WorkflowDirectory = useMemo(
    () => ({
      roles: (rolesQuery.data ?? []).map((r) => ({
        id: r.id,
        code: r.value,
        label: r.label,
      })),
      users: (usersQuery.data ?? []).map((u) => ({
        id: u.id,
        name: u.label,
        email: u.value,
      })),
      groups: [],
      departments: [],
    }),
    [rolesQuery.data, usersQuery.data],
  );

  if (view === 'preview' || view === 'json') {
    return (
      <BuilderShell>
        <BuilderHeader>
          <div className="clm-toolbar">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setView('edit')}
            >
              <PencilIcon className={cn(wf.icon, 'me-1.5')} />
              {t('workflow:backToEditor')}
            </Button>
            <div className="h-4 w-px bg-brand-border" />
            <span className="clm-builder-title">
              {view === 'preview'
                ? t('workflow:previewTitle')
                : t('workflow:jsonTitle')}
            </span>
            <div className="clm-toolbar ms-auto">
              <Button
                type="button"
                variant={view === 'preview' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setView('preview')}
              >
                <EyeIcon className={cn(wf.icon, 'me-1.5')} />
                {t('workflow:preview')}
              </Button>
              <Button
                type="button"
                variant={view === 'json' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setView('json')}
              >
                <CodeBracketIcon className={cn(wf.icon, 'me-1.5')} />
                {t('workflow:generateJson')}
              </Button>
            </div>
          </div>
        </BuilderHeader>
        <BuilderBody>
          {view === 'preview' ? (
            <WorkflowPreviewPane
              name={name}
              description={description}
              workflow={metadataWorkflow}
              formFields={formFields}
              directory={directory}
              formTypeCode={formTypeCode}
              questionnaireForms={(questionnaireFormsQuery.data ?? []).map(
                (form) => ({ id: form.id, title: form.label }),
              )}
            />
          ) : (
            <WorkflowJsonPane
              id={initial?.id}
              name={name}
              description={description}
              formId={formId}
              status={initial?.status === 'published' ? 'published' : 'draft'}
              workflow={metadataWorkflow}
            />
          )}
        </BuilderBody>
      </BuilderShell>
    );
  }

  return (
    <BuilderShell>
      <ConfirmDialog
        open={publishConfirm}
        onOpenChange={setPublishConfirm}
        title={t('workflow:publishConfirmTitle')}
        description={t('workflow:publishConfirmDescription')}
        confirmLabel={t('workflow:publishConfirm')}
        cancelLabel={t('workflow:publishCancel')}
        onConfirm={() => {
          setPublishConfirm(false);
          saveMutation.mutate('published');
        }}
      />
      <AlertDialog
        open={saveWarnings.length > 0}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setSaveWarnings((prev) => (prev.length === 0 ? prev : []));
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('workflow:validateWorkflowTitle')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('workflow:validateWorkflowDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="list-disc space-y-1 ps-5 text-sm text-brand-ink/80">
            {saveWarnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setSaveWarnings([])}>
              {t('workflow:validateOk')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <BuilderHeader className='!border-b !border-brand-border'>
        <div className="clm-toolbar justify-between">
          <div className="clm-toolbar min-w-0">
            <Link
              to="/workflows"
              search={{ status: 'active' }}
              className="clm-page-back mb-0!"
              aria-label={t('common:back')}
              title={t('common:back')}
            >
              <ArrowLeftIcon className="clm-page-back-icon" aria-hidden />
            </Link>
            <div className="h-4 w-px bg-brand-border" />
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-400/10 text-blue-700">
              <SparklesIcon className={wf.icon} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="clm-builder-title truncate">
                  {isEdit ? t('workflow:edit') : t('workflow:newTitle')}
                </h1>
                {initial?.status && (
                  <WorkflowStatusBadge status={initial.status} />
                )}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 w-full sm:w-auto sm:flex sm:flex-wrap sm:items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setView('preview')}
            >
              <EyeIcon className={cn(wf.icon, 'me-1.5')} />
              {t('workflow:preview')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setView('json')}
            >
              <CodeBracketIcon className={cn(wf.icon, 'me-1.5')} />
              {t('workflow:generateJson')}
            </Button>
            {!isPublishedEdit && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saveMutation.isPending}
                onClick={() => requestSave('draft')}
              >
                {t('workflow:saveDraft')}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              disabled={saveMutation.isPending}
              onClick={() => requestSave('published')}
            >
              {t(
                isPublishedEdit
                  ? 'workflow:publishNewVersion'
                  : 'workflow:publish',
              )}
            </Button>
          </div>
        </div>
      </BuilderHeader>

      <BuilderBody className="flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-none">
        <BuilderContent className="flex w-full flex-col gap-4">
          {!metadataWorkflow.steps.length && (
            <WorkflowEmptyHint
              title={t('workflow:emptyStepsTitle')}
              description={t('workflow:emptyStepsDescription')}
              action={
                <div className="clm-toolbar">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const profile = workflowDesignerProfile(formTypeCode);
                      setMetadataWorkflow({
                        ...metadataWorkflow,
                        steps: [
                          applyProfileDefaults(
                            defaultMetadataStep({
                              name: profile.defaultStepName(1),
                              sequence: 1,
                              approverType: 'role',
                              approverConfig: {},
                            }),
                            profile,
                          ),
                        ],
                      });
                    }}
                  >
                    {t('workflow:addManagerStep')}
                  </Button>
                </div>
              }
            />
          )}
          <Card className="w-full min-w-0 shrink-0 overflow-hidden p-0">
            <MetadataWorkflowStepsPanel
              workflow={metadataWorkflow}
              onChange={setMetadataWorkflow}
              formFields={formFields}
              directory={directory}
              formTypeCode={formTypeCode}
              allowMultipleEvaluationSteps={allowMultipleEvaluationSteps}
              questionnaireForms={(questionnaireFormsQuery.data ?? []).map(
                (f) => ({
                  id: f.id,
                  title: f.label,
                  status: 'submitted',
                  workflowId: null,
                }),
              )}
              details={
                <>
                  <div className="flex min-h-9 flex-col gap-1.5 border-b border-brand-border bg-brand-hover/40 px-3 py-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2 sm:px-4 sm:py-1.5">
                    <p className="text-sm font-semibold text-foreground">
                      {t('workflow:detailsTitle')}
                    </p>
                    {formId && linkedFormTitle ? (
                      <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 text-[11px] text-brand-muted">
                        <DocumentTextIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
                        <span className="truncate font-medium text-brand-ink/80">
                          {linkedFormTitle}
                        </span>
                        <span aria-hidden>·</span>
                        <span className="shrink-0">
                          {t('workflow:routableFields', {
                            count: formFields.length,
                          })}
                        </span>
                      </span>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-1 items-start gap-3 p-3 sm:grid-cols-2 sm:gap-3 sm:p-4 xl:grid-cols-4">
                    <div className="clm-field min-w-0">
                      <WorkflowFieldLabel hint={t('workflow:nameHint')}>
                        {t('workflow:name')}
                      </WorkflowFieldLabel>
                      <Input
                        className={cn(
                          wf.control,
                          wf.input,
                          fieldErrors.name &&
                            'border-danger focus-visible:ring-danger',
                        )}
                        placeholder={t('workflow:namePlaceholder')}
                        value={name}
                        aria-invalid={Boolean(fieldErrors.name)}
                        onChange={(e) => {
                          setName(e.target.value);
                          if (fieldErrors.name) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              name: undefined,
                            }));
                          }
                        }}
                      />
                      {fieldErrors.name ? (
                        <p className="mt-1 text-xs text-danger">
                          {fieldErrors.name}
                        </p>
                      ) : null}
                    </div>
                    <div className="clm-field min-w-0">
                      <WorkflowFieldLabel hint={t('workflow:formTypeHint')}>
                        {t('workflow:formType')}
                      </WorkflowFieldLabel>
                      <Select
                        value={
                          visibleFormTypes.find(
                            (ft) =>
                              normalizeFormType(ft.value) ===
                              normalizeFormType(formTypeCode),
                          )?.value ||
                          formTypeCode ||
                          '__none'
                        }
                        disabled={isPublishedEdit}
                        onValueChange={(v) => {
                          const next =
                            v === '__none' ? '' : normalizeFormType(v);
                          if (next !== formTypeCode) {
                            setMetadataWorkflow((prev) =>
                              resetWorkflowForFormType(prev, next),
                            );
                            setAllowMultipleEvaluationSteps(false);
                          }
                          setFormTypeCode(next);
                          setFormId('');
                          if (fieldErrors.formType || fieldErrors.formId) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              formType: undefined,
                              formId: undefined,
                            }));
                          }
                        }}
                      >
                        <SelectTrigger
                          className={cn(
                            wf.control,
                            fieldErrors.formType && 'border-danger',
                          )}
                          aria-invalid={Boolean(fieldErrors.formType)}
                        >
                          <SelectValue
                            placeholder={t('workflow:formTypePlaceholder')}
                            displayValue={
                              visibleFormTypes.find(
                                (ft) =>
                                  normalizeFormType(ft.value) ===
                                  normalizeFormType(formTypeCode),
                              )?.label ?? t('workflow:formTypePlaceholder')
                            }
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none">
                            {t('workflow:none')}
                          </SelectItem>
                          {visibleFormTypes.map((ft) => (
                            <SelectItem key={ft.id} value={ft.value}>
                              {ft.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {fieldErrors.formType ? (
                        <p className="mt-1 text-xs text-danger">
                          {fieldErrors.formType}
                        </p>
                      ) : null}
                    </div>
                    <div className="clm-field min-w-0">
                      <WorkflowFieldLabel hint={t('workflow:linkedFormHint')}>
                        {t('workflow:linkedForm')}
                      </WorkflowFieldLabel>
                      <Select
                        value={formId || '__none'}
                        disabled={isPublishedEdit || (!formTypeCode && !formId)}
                        onValueChange={(v) => {
                          setFormId(v === '__none' ? '' : v);
                          if (fieldErrors.formId) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              formId: undefined,
                            }));
                          }
                        }}
                      >
                        <SelectTrigger
                          className={cn(
                            wf.control,
                            fieldErrors.formId && 'border-danger',
                          )}
                          aria-invalid={Boolean(fieldErrors.formId)}
                        >
                          <SelectValue
                            placeholder={t('workflow:linkedForm')}
                            displayValue={
                              formId
                                ? (linkedFormOptions.find((f) => f.id === formId)
                                    ?.label ?? linkedFormTitle)
                                : t('workflow:none')
                            }
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none">
                            {t('workflow:none')}
                          </SelectItem>
                          {isPublishedEdit ? (
                            formId ? (
                              <SelectItem value={formId}>
                                {linkedFormTitle}
                              </SelectItem>
                            ) : null
                          ) : (
                            linkedFormOptions.map((f) => (
                              <SelectItem key={f.id} value={f.id}>
                                {f.label}
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                      {fieldErrors.formId ? (
                        <p className="mt-1 text-xs text-danger">
                          {fieldErrors.formId}
                        </p>
                      ) : null}
                    </div>
                    <div className="clm-field min-w-0">
                      <WorkflowFieldLabel>
                        {t('workflow:descriptionLabel')}
                      </WorkflowFieldLabel>
                      <Input
                        className={cn(wf.control, wf.input)}
                        placeholder={t('workflow:descriptionPlaceholder')}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                      />
                    </div>
                  </div>
                </>
              }
            />
          </Card>
        </BuilderContent>
      </BuilderBody>
    </BuilderShell>
  );
}
