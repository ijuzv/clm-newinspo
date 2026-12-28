import { useMemo, useState } from 'react';
import { BuildingOffice2Icon } from '@heroicons/react/24/outline';
import { Button, Surface } from '@heroui/react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { PageHeader } from '../../../components/layout/page.js';
import { FeatureScrollPage } from '../../rfp-management/components/procurement-ui.js';
import {
  userManagementApi,
  apiErrorMessage,
} from '../api/user-management-api.js';
import type { ImportDepartmentRowResult } from '../api/types.js';
import { useInvalidateUm } from '../api/queries.js';
import { parseDepartmentImportFile } from '../lib/department-import.js';
import { ImportUploadStep } from '../components/departments/import-upload-step.js';
import { ImportReviewStep } from '../components/departments/import-review-step.js';
import { toastError, toastSuccess } from '../components/shared/toast-feedback.js';

type Step = 'upload' | 'review';

type EditableRow = {
  name: string;
  description: string;
  code?: string;
  errors?: string[];
};

export function ImportDepartmentsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const invalidate = useInvalidateUm();
  const [step, setStep] = useState<Step>('upload');
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [search, setSearch] = useState('');
  const [validationRows, setValidationRows] = useState<
    ImportDepartmentRowResult[] | null
  >(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  const errorCount = useMemo(() => {
    if (!validationRows) return 0;
    return validationRows.filter((r) => r.errors.length > 0).length;
  }, [validationRows]);

  const goBackToList = () => {
    void navigate({
      to: '/user-management',
      search: { tab: 'departments' },
    });
  };

  const handleFile = async (file: File) => {
    setIsParsing(true);
    try {
      const parsed = await parseDepartmentImportFile(file);
      setRows(
        parsed.map((r) => ({
          name: r.name,
          description: r.description,
        })),
      );
      setValidationRows(null);
      setSearch('');
      setStep('review');
      // auto-validate after parse
      await runValidate(
        parsed.map((r) => ({
          name: r.name,
          description: r.description || undefined,
        })),
      );
    } catch (e) {
      toastError(
        e instanceof Error
          ? e.message
          : t('userManagement:import.parseFailed'),
      );
    } finally {
      setIsParsing(false);
    }
  };

  const runValidate = async (
    items?: { name: string; description?: string }[],
  ) => {
    const payload = items ??
      rows.map((r) => ({
        name: r.name,
        description: r.description || undefined,
      }));
    setIsValidating(true);
    try {
      const result = await userManagementApi.departments.importValidate({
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

  const handleComplete = async () => {
    setIsImporting(true);
    try {
      // re-validate then import — all-or-nothing on server
      const validation = await runValidate();
      if (!validation?.valid) {
        toastError(t('userManagement:import.fixErrorsFirst'));
        return;
      }
      const result = await userManagementApi.departments.import({
        items: rows.map((r) => ({
          name: r.name,
          description: r.description || undefined,
        })),
      });
      if (!result.success) {
        setValidationRows(result.rows);
        toastError(
          result.message ?? t('userManagement:import.fixErrorsFirst'),
        );
        return;
      }
      toastSuccess(
        t('userManagement:toasts.departmentsImported', {
          count: result.created,
        }),
      );
      invalidate();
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
          title={t('userManagement:import.title')}
          description={t('userManagement:import.intro')}
          icon={BuildingOffice2Icon}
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
                  isDisabled={rows.length === 0 || (validationRows != null && errorCount > 0)}
                  onPress={() => void handleComplete()}
                >
                  {t('userManagement:import.complete')}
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
            label={t('userManagement:import.stepUpload')}
            active={step === 'upload'}
            done={step === 'review'}
          />
          <span className="text-brand-ink/35">→</span>
          <StepPill
            label={t('userManagement:import.stepReview')}
            active={step === 'review'}
            done={false}
          />
        </div>

        {step === 'upload' && (
          <ImportUploadStep
            onFileSelected={(file) => void handleFile(file)}
            isParsing={isParsing}
          />
        )}

        {step === 'review' && (
          <ImportReviewStep
            rows={rows}
            search={search}
            onSearchChange={setSearch}
            validationRows={validationRows}
            errorCount={errorCount}
            onRowChange={(index, field, value) => {
              setRows((prev) =>
                prev.map((r, i) =>
                  i === index ? { ...r, [field]: value } : r,
                ),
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
              {t('userManagement:import.revalidate')}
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
