import { useId, useRef, useState } from 'react';
import { Button } from './button.js';
import {
  uploadFileViaPresign,
  type UploadedFileMeta,
} from './upload-api.js';

export type FileUploadProps = {
  label?: string;
  hint?: string;
  error?: string | null;
  value?: UploadedFileMeta[];
  onChange?: (files: UploadedFileMeta[]) => void;
  /** Feature-owned presign endpoint, e.g. `/profile/presign-upload` */
  presignPath: string;
  purpose?: string;
  folder?: string;
  accept?: string;
  multiple?: boolean;
  maxFiles?: number;
  maxSizeMb?: number;
  disabled?: boolean;
  className?: string;
};

/**
 * S3 file upload via feature-owned presign path (same pattern as client-web).
 */
export function FileUpload({
  label,
  hint,
  error,
  value = [],
  onChange,
  presignPath,
  purpose = 'document',
  folder,
  accept,
  multiple,
  maxFiles = 5,
  maxSizeMb = 10,
  disabled,
  className,
}: FileUploadProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleFiles(list: FileList | null) {
    if (!list?.length) return;
    const next = [...value];
    const maxBytes = maxSizeMb * 1024 * 1024;
    setUploading(true);
    setLocalError(null);
    try {
      for (const file of Array.from(list)) {
        if (!multiple && next.length >= 1) break;
        if (next.length >= maxFiles) break;
        if (file.size > maxBytes) {
          setLocalError(`${file.name} exceeds ${maxSizeMb}MB`);
          break;
        }
        const uploaded = await uploadFileViaPresign(file, {
          presignPath,
          purpose,
          folder,
        });
        next.push(uploaded);
      }
      onChange?.(multiple ? next : next.slice(-1));
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className={['ui-field', className].filter(Boolean).join(' ')}>
      {label ? (
        <label htmlFor={inputId} className="ui-field-label">
          {label}
        </label>
      ) : null}
      {hint ? <p className="ui-field-hint mb-2">{hint}</p> : null}
      <div className="ui-file-upload">
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          className="sr-only"
          accept={accept}
          multiple={multiple}
          disabled={disabled || uploading}
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          isDisabled={disabled || uploading}
          isPending={uploading}
          onPress={() => inputRef.current?.click()}
        >
          {uploading ? 'Uploading…' : 'Choose file'}
        </Button>
        <ul className="ui-file-upload-list">
          {value.map((f) => (
            <li key={f.fileKey} className="ui-file-upload-item">
              <span className="truncate">{f.originalFileName}</span>
              <button
                type="button"
                className="ui-file-upload-remove"
                disabled={disabled}
                onClick={() =>
                  onChange?.(value.filter((x) => x.fileKey !== f.fileKey))
                }
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </div>
      {localError || error ? (
        <p className="ui-field-error">{localError || error}</p>
      ) : null}
    </div>
  );
}
