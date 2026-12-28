import { useRef } from 'react';
import { ArrowDownTrayIcon, ArrowUpTrayIcon } from '@heroicons/react/24/outline';
import { Button } from '@heroui/react';
import { useTranslation } from '@clm/language';

type Props = {
  onDownloadTemplate: () => void;
  onFileSelected: (file: File) => void;
  isParsing?: boolean;
  isPreparingTemplate?: boolean;
};

export function ContractImportUploadStep({
  onDownloadTemplate,
  onFileSelected,
  isParsing,
  isPreparingTemplate,
}: Props) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-5">
        <h2 className="text-base font-semibold">
          {t('contracts:import.uploadData')}
        </h2>
        <ol className="list-decimal space-y-3 ps-5 text-sm">
          <li>
            <button
              type="button"
              className="text-primary inline-flex cursor-pointer items-center gap-1.5 font-semibold underline decoration-2 underline-offset-4 hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={isPreparingTemplate}
              onClick={() => onDownloadTemplate()}
            >
              <ArrowDownTrayIcon className="size-4 shrink-0" aria-hidden />
              {t('contracts:import.downloadTemplate')}
            </button>
          </li>
          <li className="text-brand-ink/70">
            {t('contracts:import.readInstructions')}
          </li>
          <li className="text-brand-ink/70">
            {t('contracts:import.fillTemplate')}
          </li>
        </ol>
        <div>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls"
            className="sr-only"
            disabled={isParsing}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) onFileSelected(file);
            }}
          />
          <Button
            variant="primary"
            className="cursor-pointer rounded-lg"
            isPending={isParsing}
            onPress={() => inputRef.current?.click()}
          >
            <ArrowUpTrayIcon className="size-4" />
            {t('contracts:import.uploadExcel')}
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-base font-semibold">
          {t('contracts:import.uploadInstructions')}
        </h2>
        <div className="rounded-xl border border-warning-400/60 bg-warning-50/40 px-4 py-3 text-sm text-warning-800 dark:bg-warning-500/10 dark:text-warning-200">
          {t('contracts:import.instructionsBanner')}
        </div>
        <ul className="text-brand-ink/70 list-disc space-y-2 ps-5 text-sm">
          <li>{t('contracts:import.ruleExistingOnly')}</li>
          <li>{t('contracts:import.ruleNewManual')}</li>
          <li>{t('contracts:import.ruleEndDate')}</li>
          <li>{t('contracts:import.ruleRequiredColumns')}</li>
          <li>{t('contracts:import.ruleLatestTemplate')}</li>
          <li>{t('contracts:import.ruleDropdowns')}</li>
          <li>{t('contracts:import.ruleRequestor')}</li>
          <li>{t('contracts:import.ruleTargetStatus')}</li>
          <li>{t('contracts:import.ruleMsaProvide')}</li>
          <li>{t('contracts:import.ruleAllOrNothing')}</li>
        </ul>
      </div>
    </div>
  );
}
