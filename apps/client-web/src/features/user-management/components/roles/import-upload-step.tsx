import { useRef } from 'react';
import { ArrowUpTrayIcon } from '@heroicons/react/24/outline';
import { Button } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { downloadRoleImportTemplate } from '../../lib/role-import.js';

type Props = {
  onFileSelected: (file: File) => void;
  isParsing?: boolean;
};

export function RoleImportUploadStep({ onFileSelected, isParsing }: Props) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <h2 className="text-base font-semibold">
          {t('userManagement:roleImport.uploadData')}
        </h2>
        <ol className="text-brand-ink/70 list-decimal space-y-3 ps-5 text-sm">
          <li>
            <button
              type="button"
              className="text-primary cursor-pointer font-medium underline-offset-2 hover:underline"
              onClick={() => void downloadRoleImportTemplate()}
            >
              {t('userManagement:roleImport.downloadTemplate')}
            </button>
          </li>
          <li>{t('userManagement:roleImport.readInstructions')}</li>
          <li>{t('userManagement:roleImport.fillTemplate')}</li>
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
                {t('userManagement:roleImport.uploadExcel')}
              </Button>
            </div>
          </li>
        </ol>
      </div>

      <div className="space-y-3">
        <h2 className="text-base font-semibold">
          {t('userManagement:roleImport.uploadInstructions')}
        </h2>
        <div className="rounded-xl border border-warning-400/60 bg-warning-50/40 px-4 py-3 text-sm text-warning-800 dark:bg-warning-500/10 dark:text-warning-200">
          {t('userManagement:roleImport.instructionsBanner')}
        </div>
        <ul className="text-brand-ink/70 list-disc space-y-2 ps-5 text-sm">
          <li>{t('userManagement:roleImport.ruleName')}</li>
          <li>{t('userManagement:roleImport.ruleDescription')}</li>
          <li>{t('userManagement:roleImport.rulePermission')}</li>
          <li>{t('userManagement:roleImport.ruleAllOrNothing')}</li>
        </ul>
      </div>
    </div>
  );
}
