import { useMemo, useState } from 'react';
import { DocumentTextIcon } from '@heroicons/react/24/outline';
import { Button, Surface } from '@heroui/react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { PageHeader } from '../../../components/layout/page.js';
import { FeatureScrollPage } from '../../rfp-management/components/procurement-ui.js';
import { dropDownApi } from '../../form-builder/api/drop-down-api.js';
import { formSubmissionsApi } from '../../form-builder/api/form-submissions-api.js';
import { formTemplatesApi } from '../../form-builder/api/form-templates-api.js';
import { parseSchema, type FormField } from '../../form-builder/lib/form-types.js';
import { toast } from '../../form-builder/lib/toast.js';
import type { FileRef } from '../../../components/FileUploadField.js';
import { ContractImportReviewStep } from '../components/import-review-step.js';
import { ContractImportUploadStep } from '../components/import-upload-step.js';
import {
  downloadContractImportTemplate,
  isMsaUploadRow,
  parseContractImportFile,
  valuesToApiItem,
  type ContractImportValues,
  type ImportColumn,
  type ImportLookups,
} from '../lib/contract-import.js';

type Step = 'upload' | 'review';

async function loadLookups(): Promise<ImportLookups> {
  const [departments, vendors, users, roles] = await Promise.all([
    dropDownApi.departments(),
    dropDownApi.vendors(),
    dropDownApi.users(),
    dropDownApi.roles(),
  ]);
  return {
    departments: (departments ?? []).map((d) => ({
      code: d.value,
      name: d.label,
    })),
    vendors: (vendors ?? []).map((v) => ({ code: v.value, name: v.label })),
    users: (users ?? []).map((u) => ({
      id: u.id,
      name: u.label,
      employeeId: u.value || undefined,
    })),
    roles: (roles ?? []).map((r) => ({ code: r.value, name: r.label })),
  };
}

export function ImportContractsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('upload');
  const [formTemplateId, setFormTemplateId] = useState('');
  const [fields, setFields] = useState<FormField[]>([]);
  const [columns, setColumns] = useState<ImportColumn[]>([]);
  const [rows, setRows] = useState<ContractImportValues[]>([]);
  const [msaFiles, setMsaFiles] = useState<Array<FileRef | undefined>>([]);
  const [search, setSearch] = useState('');
  const [validationRows, setValidationRows] = useState<
    Array<{ row: number; errors: string[] }> | null
  >(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isPreparingTemplate, setIsPreparingTemplate] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  const errorCount = useMemo(() => {
    if (!validationRows) return 0;
    return validationRows.filter((r) => r.errors.length > 0).length;
  }, [validationRows]);

  const goBackToList = () => {
    void navigate({ to: '/contracts', search: { tabType: undefined } });
  };

  const toPayload = (nextRows = rows) =>
    nextRows.map((row, i) => {
      const item = valuesToApiItem(row, columns, fields);
      const file = msaFiles[i];
      if (item.msaDocumentsNeeded === 'no' && file?.path?.trim()) {
        const path = file.path.trim();
        item.msaDocument = [
          {
            path,
            name: file.name,
            size: file.size,
            type: file.type,
          },
        ];
        item.attachments = [
          {
            fileKey: path,
            kind: 'msa',
            fieldKey: 'msa_document',
            originalFileName: file.name,
            contentType: file.type || 'application/pdf',
            sizeBytes: file.size,
          },
        ];
      }
      return item;
    });

  const handleDownloadTemplate = async () => {
    setIsPreparingTemplate(true);
    try {
      const templates = await dropDownApi.templates('contract', 'published');
      const template = templates[0];
      if (!template) {
        toast.error(t('contracts:noPublishedContractForm'));
        return;
      }
      const detail = await formTemplatesApi.get(template.id);
      const parsed = parseSchema(detail.schema);
      const lookups = await loadLookups();
      await downloadContractImportTemplate(
        {
          id: detail.id,
          form_code: detail.form_code,
          title: detail.title,
          version: detail.version,
        },
        parsed.fields,
        lookups,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('contracts:formLoadFailed'));
    } finally {
      setIsPreparingTemplate(false);
    }
  };

  const runValidate = async (items?: ReturnType<typeof toPayload>) => {
    const payload = items ?? toPayload();
    if (!formTemplateId) return null;
    setIsValidating(true);
    try {
      const result = await formSubmissionsApi.importValidate({
        formTemplateId,
        items: payload,
      });
      setValidationRows(result.rows);
      return result;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('contracts:formLoadFailed'));
      return null;
    } finally {
      setIsValidating(false);
    }
  };

  const handleFile = async (file: File) => {
    setIsParsing(true);
    try {
      const templates = await dropDownApi.templates('contract', 'published');
      const current = templates[0];
      if (!current) {
        toast.error(t('contracts:noPublishedContractForm'));
        return;
      }
      const parsed = await parseContractImportFile(file);
      if (parsed.formTemplateId !== current.id) {
        toast.error(t('contracts:import.staleTemplate'), { durationMs: 8000 });
        return;
      }
      const detail = await formTemplatesApi.get(parsed.formTemplateId);
      const schema = parseSchema(detail.schema);
      setFormTemplateId(parsed.formTemplateId);
      setFields(schema.fields);
      setColumns(parsed.columns);
      setRows(parsed.rows);
      setMsaFiles(parsed.rows.map(() => undefined));
      setValidationRows(null);
      setSearch('');
      setStep('review');
      const items = parsed.rows.map((row) =>
        valuesToApiItem(row, parsed.columns, schema.fields),
      );
      setIsValidating(true);
      try {
        const result = await formSubmissionsApi.importValidate({
          formTemplateId: parsed.formTemplateId,
          items,
        });
        setValidationRows(result.rows);
      } finally {
        setIsValidating(false);
      }
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : t('contracts:import.parseFailed'),
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleComplete = async () => {
    const missingMsa = rows.findIndex(
      (row, index) =>
        isMsaUploadRow(row, columns) && !msaFiles[index]?.path?.trim(),
    );
    if (missingMsa >= 0) {
      toast.error(t('contracts:import.msaFileRequired'));
      return;
    }
    setIsImporting(true);
    try {
      const validation = await runValidate();
      if (!validation?.valid) {
        toast.error(t('contracts:import.fixErrorsFirst'));
        return;
      }
      const result = await formSubmissionsApi.importContracts({
        formTemplateId,
        items: toPayload(),
      });
      if (!result.success) {
        setValidationRows(result.rows);
        toast.error(
          result.message ?? t('contracts:import.fixErrorsFirst'),
        );
        return;
      }
      toast.success(
        t('contracts:import.imported', { count: result.created }),
      );
      goBackToList();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('contracts:formLoadFailed'));
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <FeatureScrollPage
      width="wide"
      formSurface
      bodyClassName="flex flex-col gap-4"
      header={
        <PageHeader
          title={t('contracts:import.title')}
          description={t('contracts:import.intro')}
          icon={DocumentTextIcon}
          backTo="/contracts"
          backSearch={{ tabType: undefined }}
          backLabel={t('common:back')}
          actions={
            step === 'review' ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="ghost"
                  className="cursor-pointer rounded-lg"
                  onPress={() => {
                    setStep('upload');
                    setRows([]);
                    setMsaFiles([]);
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
                    (validationRows != null && errorCount > 0)
                  }
                  onPress={() => void handleComplete()}
                >
                  {t('contracts:import.complete')}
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
            label={t('contracts:import.stepUpload')}
            active={step === 'upload'}
            done={step === 'review'}
          />
          <span className="text-brand-ink/35">→</span>
          <StepPill
            label={t('contracts:import.stepReview')}
            active={step === 'review'}
            done={false}
          />
        </div>

        {step === 'upload' && (
          <ContractImportUploadStep
            onDownloadTemplate={() => void handleDownloadTemplate()}
            onFileSelected={(file) => void handleFile(file)}
            isParsing={isParsing}
            isPreparingTemplate={isPreparingTemplate}
          />
        )}

        {step === 'review' && (
          <ContractImportReviewStep
            columns={columns}
            rows={rows}
            search={search}
            onSearchChange={setSearch}
            validationRows={validationRows}
            errorCount={errorCount}
            msaFiles={msaFiles}
            onMsaFileChange={(index, file) => {
              setMsaFiles((prev) =>
                prev.map((existing, i) => (i === index ? file : existing)),
              );
              setValidationRows(null);
            }}
            onCellChange={(index, key, value) => {
              setRows((prev) => {
                const next = prev.map((r, i) =>
                  i === index ? { ...r, [key]: value } : r,
                );
                const nextRow = next[index];
                if (!isMsaUploadRow(nextRow, columns)) {
                  setMsaFiles((files) =>
                    files.map((f, i) => (i === index ? undefined : f)),
                  );
                }
                return next;
              });
              setValidationRows(null);
            }}
            onRowDelete={(index) => {
              setRows((prev) => prev.filter((_, i) => i !== index));
              setMsaFiles((prev) => prev.filter((_, i) => i !== index));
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
              {t('contracts:import.revalidate')}
            </Button>
          </div>
        ) : null}
      </Surface>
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
