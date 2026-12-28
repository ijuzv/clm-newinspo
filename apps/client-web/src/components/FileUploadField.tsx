import { useState } from 'react';
import { useTranslation } from '@clm/language';
import {
  clampFileUploadMaxSizeMb,
  FILE_UPLOAD_MAX_SIZE_MB,
} from '../features/form-builder/lib/file-upload-limits.js';
import { FileIcon, Upload, X } from '../features/form-builder/components/icons.js';
import { toast } from '../features/form-builder/lib/toast.js';
import { cn } from '../features/form-builder/lib/utils.js';
import { Button } from '../features/form-builder/ui/button.js';
import { uploadFileViaPresign } from './image-uploader/upload-api.js';
import {
  clampFileRefs,
  DEFAULT_MAX_FILES,
  normalizeFileRefs,
  type FileRef,
} from './normalize-file-refs.js';

export type { FileRef } from './normalize-file-refs.js';

/** Shared accept for clarification / document uploads: PDF + Word only. */
export const PDF_DOC_ACCEPT =
  '.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export type FileUploadFieldType = 'clarification';

export interface FileUploadFieldProps {
  value: FileRef[] | unknown;
  onChange: (files: FileRef[]) => void;
  /** Used as stable field key for attachments (e.g. field id). */
  fieldId: string;
  /** S3 Submissions folder segment — usually the field label. */
  folder: string;
  /** When true, only PDF uploads are allowed (MSADocument). */
  pdfOnly?: boolean;
  accept?: string;
  multiple?: boolean;
  maxSizeMB?: number;
  maxFiles?: number;
  disabled?: boolean;
  className?: string;
  /**
   * Optional layout variant. `clarification` keeps the dropzone + file chip
   * stacked and stretched for clarification side-by-side forms.
   */
  type?: FileUploadFieldType;
}

const FORM_SUBMISSIONS_PRESIGN = '/form-submissions/presign-upload';

function allowedExtensions(accept?: string): string[] {
  if (!accept) return [];
  return accept
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.startsWith('.'));
}

function fileExtension(name: string): string {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i).toLowerCase() : '';
}

export function FileUploadField({
  value,
  onChange,
  folder,
  pdfOnly,
  accept,
  multiple,
  maxSizeMB = FILE_UPLOAD_MAX_SIZE_MB,
  maxFiles = DEFAULT_MAX_FILES,
  disabled,
  className,
  type,
}: FileUploadFieldProps) {
  const { t } = useTranslation();
  const [uploading, setUploading] = useState(false);
  const files = clampFileRefs(normalizeFileRefs(value), { multiple, maxFiles });
  const resolvedAccept = pdfOnly ? 'application/pdf,.pdf' : accept;
  const extensions = allowedExtensions(resolvedAccept);
  const effectiveMaxSizeMb = clampFileUploadMaxSizeMb(
    maxSizeMB ?? FILE_UPLOAD_MAX_SIZE_MB,
  );
  const cap = multiple ? maxFiles : 1;
  const isClarification = type === 'clarification';

  async function handleFiles(list: FileList | null) {
    if (!list) return;
    const arr = Array.from(list);
    const maxBytes = effectiveMaxSizeMb * 1024 * 1024;

    for (const f of arr) {
      if (f.size > maxBytes) {
        toast.error(`${f.name} exceeds ${effectiveMaxSizeMb}MB`);
        return;
      }
      if (pdfOnly && f.type && f.type !== 'application/pdf') {
        toast.error(`${f.name} must be a PDF`);
        return;
      }
      if (extensions.length) {
        const ext = fileExtension(f.name);
        if (!ext || !extensions.includes(ext)) {
          toast.error(
            `${f.name} must be one of: ${extensions.join(', ')}`,
          );
          return;
        }
      }
    }

    const room = multiple ? Math.max(0, cap - files.length) : cap;
    if (multiple && arr.length > room) {
      toast.error(`You can upload at most ${cap} files`);
      return;
    }

    const batch = arr.slice(0, room);

    setUploading(true);
    const uploaded: FileRef[] = [];
    for (const f of batch) {
      try {
        const meta = await uploadFileViaPresign(f, {
          presignPath: FORM_SUBMISSIONS_PRESIGN,
          folder,
          pdfOnly,
        });
        uploaded.push({
          path: meta.fileKey,
          name: meta.originalFileName,
          size: meta.sizeBytes,
          type: meta.contentType,
        });
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : t('common:uploadFailed'),
        );
        setUploading(false);
        return;
      }
    }
    const next = multiple ? [...files, ...uploaded] : uploaded.slice(0, 1);
    onChange(clampFileRefs(next, { multiple, maxFiles }));
    setUploading(false);
  }

  function remove(idx: number) {
    onChange(files.filter((_, i) => i !== idx));
  }

  const atCap = files.length >= cap;
  const filled = files.length > 0;
  const acceptHint = extensions.length
    ? t('common:acceptedFiles', { types: extensions.join(', ') })
    : resolvedAccept
      ? t('common:acceptedFiles', { types: resolvedAccept })
      : t('common:anyFileType');

  const fileList = filled ? (
    <ul className="relative z-10 shrink-0 space-y-1.5">
      {files.map((f, i) => (
        <li
          key={`${f.path}-${i}`}
          className="flex items-center gap-2 rounded-lg border border-brand-border bg-clm-surface px-2.5 py-2 text-sm text-brand-ink shadow-sm"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <FileIcon className="h-4 w-4 shrink-0 text-brand-ink/45" />
            <span className="truncate" title={f.name}>
              {f.name}
            </span>
          </div>
          {!disabled ? (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="relative z-10 h-7 w-7 shrink-0"
              onClick={() => remove(i)}
              aria-label={`Remove ${f.name}`}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  ) : null;

  // Multi: gray only at max files. Single: atCap when one file uploaded.
  // Also gray while uploading / disabled.
  const dropzoneShaded = atCap || uploading || disabled;
  const shadeClass = disabled
    ? 'border-brand-border/70 bg-brand-hover text-brand-ink/45 shadow-none'
    : 'border-brand-border bg-gray-100 text-brand-ink/80 dark:border-brand-border dark:bg-gray-800/70 dark:text-brand-ink/80';

  const dropzone = (
    <label
      className={cn(
        'flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-3 text-center shadow-sm outline-none transition-all duration-200',
        dropzoneShaded
          ? cn(shadeClass, uploading && 'bg-gray-200 dark:bg-gray-700/80')
          : 'border-brand-border bg-clm-surface hover:border-brand hover:bg-brand-hover/40',
        'focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20',
        isClarification
          ? 'min-h-[5.5rem] flex-1 py-2.5'
          : 'min-h-[7rem] py-4',
        (disabled || uploading || atCap) && 'pointer-events-none opacity-100',
      )}
    >
      <Upload className="mb-1.5 h-5 w-5 text-brand-ink/45" />
      <span className="text-sm font-medium text-brand-ink">
        {uploading
          ? 'Uploading...'
          : atCap
            ? `Maximum ${cap} file${cap === 1 ? '' : 's'} reached`
            : `Click to upload ${multiple ? 'files' : 'a file'}`}
      </span>
      <span className="mt-0.5 max-w-full break-words text-xs text-brand-muted">
        {acceptHint}
        {` · Max ${effectiveMaxSizeMb}MB`}
        {multiple ? ` · Up to ${cap} files` : ''}
      </span>
      <input
        type="file"
        className="hidden"
        accept={resolvedAccept}
        multiple={multiple}
        disabled={disabled || uploading || atCap}
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = '';
        }}
      />
    </label>
  );

  return (
    <div
      className={cn(
        'relative overflow-visible',
        isClarification
          ? 'flex h-full min-h-[7rem] flex-1 flex-col gap-2'
          : 'space-y-2',
        className,
      )}
    >
      {dropzone}
      {fileList}
    </div>
  );
}
