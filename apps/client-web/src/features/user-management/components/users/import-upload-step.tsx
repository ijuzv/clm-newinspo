import { useRef } from 'react';
import { ArrowUpTrayIcon } from '@heroicons/react/24/outline';
import { Button } from '@heroui/react';
import { useTranslation } from '@clm/language';

type Props = {
  onDownloadTemplate: () => void;
  onFileSelected: (file: File) => void;
  isParsing?: boolean;
  isPreparingTemplate?: boolean;
};

export function UserImportUploadStep({
  onDownloadTemplate,
  onFileSelected,
  isParsing,
  isPreparingTemplate,
}: Props) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <h2 className="text-base font-semibold">
          {t('userManagement:userImport.uploadData')}
        </h2>
        <ol className="text-brand-ink/70 list-decimal space-y-3 ps-5 text-sm">
          <li>
            <button
              type="button"
              className="text-primary cursor-pointer font-medium underline-offset-2 hover:underline disabled:opacity-50"
              disabled={isPreparingTemplate}
              onClick={() => onDownloadTemplate()}
            >
              {t('userManagement:userImport.downloadTemplate')}
            </button>
          </li>
          <li>{t('userManagement:userImport.readInstructions')}</li>
          <li>{t('userManagement:userImport.fillTemplate')}</li>
          <li>
            <div className="mt-2">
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
                {t('userManagement:userImport.uploadExcel')}
              </Button>
            </div>
          </li>
        </ol>
      </div>

      <div className="space-y-3">
        <h2 className="text-base font-semibold">
          {t('userManagement:userImport.uploadInstructions')}
        </h2>
        <div className="rounded-xl border border-warning-400/60 bg-warning-50/40 px-4 py-3 text-sm text-warning-800 dark:bg-warning-500/10 dark:text-warning-200">
          {t('userManagement:userImport.instructionsBanner')}
        </div>
        <ul className="text-brand-ink/70 list-disc space-y-2 ps-5 text-sm">
          <li>{t('userManagement:userImport.ruleIdentity')}</li>
          <li>{t('userManagement:userImport.ruleCodes')}</li>
          <li>{t('userManagement:userImport.ruleRoles')}</li>
          <li>{t('userManagement:userImport.ruleMultiDept')}</li>
          <li>{t('userManagement:userImport.ruleAllOrNothing')}</li>
        </ul>
      </div>
    </div>
  );
}
