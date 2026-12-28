import { TrashIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { FileUploadField, type FileRef } from '../../../components/FileUploadField.js';
import { umInputClass, umRowIconClass } from '../../user-management/components/shared/um-styles.js';
import {
  colKey,
  isMsaUploadRow,
  type ContractImportValues,
  type ImportColumn,
} from '../lib/contract-import.js';

type Props = {
  columns: ImportColumn[];
  rows: ContractImportValues[];
  search: string;
  onSearchChange: (value: string) => void;
  onCellChange: (index: number, key: string, value: string) => void;
  onRowDelete: (index: number) => void;
  msaFiles: Array<FileRef | undefined>;
  onMsaFileChange: (index: number, file: FileRef | undefined) => void;
  validationRows?: Array<{ row: number; errors: string[] }> | null;
  errorCount: number;
};

export function ContractImportReviewStep({
  columns,
  rows,
  search,
  onSearchChange,
  onCellChange,
  onRowDelete,
  msaFiles,
  onMsaFileChange,
  validationRows,
  errorCount,
}: Props) {
  const { t } = useTranslation();
  const q = search.trim().toLowerCase();
  const filtered = rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => {
      if (!q) return true;
      return Object.values(row).some((v) => v.toLowerCase().includes(q));
    });
  const showMsaColumn = columns.some(
    (c) =>
      c.part === 'value' &&
      (c.fieldKey === 'msa_provide' || c.fieldKey === 'def-msa-provide'),
  );

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold">
          {t('contracts:import.previewTitle')}
        </h2>
        <p className="text-brand-muted text-sm">
          {t('contracts:import.previewHint')}
        </p>
      </div>

      {validationRows ? (
        <p
          className={
            errorCount > 0
              ? 'text-danger text-sm font-medium'
              : 'text-success text-sm font-medium'
          }
        >
          {errorCount > 0
            ? t('contracts:import.errorCount', { count: errorCount })
            : t('contracts:import.noErrors')}
        </p>
      ) : (
        <p className="text-brand-muted text-sm">
          {t('contracts:import.pendingValidation')}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          className={`clm-search-input ${umInputClass} max-w-xs rounded-md border border-brand-border px-2 py-1 text-base sm:text-sm`}
          placeholder={t('common:search')}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
        <p className="text-brand-muted text-sm">
          {t('contracts:import.total', { count: rows.length })}
        </p>
      </div>

      <div className="clm-scroll-table max-h-[60vh] rounded-lg border border-brand-border">
        <table className="min-w-full text-start text-sm">
          <thead>
            <tr>
              <th className="px-2 py-2 font-medium">#</th>
              {columns.map((c) => (
                <th key={colKey(c)} className="px-2 py-2 font-medium whitespace-nowrap">
                  {c.header}
                  {c.required ? ' *' : ''}
                </th>
              ))}
              {showMsaColumn ? (
                <th className="px-2 py-2 font-medium whitespace-nowrap">
                  {t('contracts:import.msaDocumentColumn')}
                </th>
              ) : null}
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {filtered.map(({ row, index }) => {
              const errors = validationRows?.[index]?.errors ?? [];
              const needsMsaFile = isMsaUploadRow(row, columns);
              return (
                <tr
                  key={index}
                  className={
                    errors.length > 0
                      ? 'border-t border-danger-200 bg-danger-50/40'
                      : 'border-t border-brand-border'
                  }
                >
                  <td className="px-2 py-1.5 text-brand-ink/45">{index + 2}</td>
                  {columns.map((c) => (
                    <td key={colKey(c)} className="px-2 py-1.5 min-w-40">
                      <input
                        className="w-full rounded-md border border-brand-border bg-clm-surface px-2 py-1 text-sm"
                        value={row[colKey(c)] ?? ''}
                        onChange={(e) =>
                          onCellChange(index, colKey(c), e.target.value)
                        }
                      />
                    </td>
                  ))}
                  {showMsaColumn ? (
                    <td className="px-2 py-1.5 min-w-56 align-top">
                      {needsMsaFile ? (
                        <ImportMsaUploadCell
                          fieldId={`import-msa-${index}`}
                          value={msaFiles[index]}
                          onChange={(file) => onMsaFileChange(index, file)}
                        />
                      ) : (
                        <span className="text-brand-ink/45 text-xs">—</span>
                      )}
                    </td>
                  ) : null}
                  <td className="px-2 py-1.5">
                    <button
                      type="button"
                      className="inline-flex cursor-pointer items-center justify-center rounded-md p-1 text-brand-muted hover:bg-brand-hover hover:text-danger"
                      aria-label={t('contracts:import.deleteRow')}
                      onClick={() => onRowDelete(index)}
                    >
                      <TrashIcon className={umRowIconClass} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {filtered.some(({ index }) => (validationRows?.[index]?.errors.length ?? 0) > 0) ? (
        <ul className="text-danger list-disc space-y-1 ps-5 text-sm">
          {filtered.flatMap(({ index }) =>
            (validationRows?.[index]?.errors ?? []).map((err, i) => (
              <li key={`${index}-${i}`}>
                {t('contracts:import.rowError', { row: index + 2, error: err })}
              </li>
            )),
          )}
        </ul>
      ) : null}
    </div>
  );
}

function ImportMsaUploadCell({
  fieldId,
  value,
  onChange,
}: {
  fieldId: string;
  value: FileRef | undefined;
  onChange: (file: FileRef | undefined) => void;
}) {
  return (
    <div className="import-msa-upload min-w-52 [&_label]:min-h-16 [&_label]:px-2 [&_label]:py-2">
      <FileUploadField
        fieldId={fieldId}
        folder="MSADocument"
        pdfOnly
        multiple={false}
        maxFiles={1}
        maxSizeMB={10}
        value={value ? [value] : []}
        onChange={(files) => onChange(files[0])}
      />
    </div>
  );
}
