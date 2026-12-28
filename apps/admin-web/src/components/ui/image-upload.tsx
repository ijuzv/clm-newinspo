import { useId, useRef, useState, type ReactNode } from 'react';
import { Button } from './button.js';
import {
  uploadFileViaPresign,
  type UploadedFileMeta,
} from './upload-api.js';

const ACCEPTED = 'image/jpeg,image/png,image/webp';

export type ImageUploadProps = {
  label?: string;
  hint?: string;
  error?: string | null;
  value?: string | null;
  onChange?: (previewUrl: string | null, uploaded?: UploadedFileMeta | null) => void;
  /** Feature-owned presign endpoint */
  presignPath: string;
  purpose?: string;
  shape?: 'circle' | 'square';
  disabled?: boolean;
  placeholder?: ReactNode;
  className?: string;
};

/**
 * S3 image upload with preview (client-web ImageUploader pattern).
 */
export function ImageUpload({
  label,
  hint,
  error,
  value,
  onChange,
  presignPath,
  purpose = 'avatar',
  shape = 'circle',
  disabled,
  placeholder,
  className,
}: ImageUploadProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  async function onFile(file: File | null) {
    if (!file) {
      onChange?.(null, null);
      return;
    }
    if (!ACCEPTED.split(',').includes(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
      setLocalError('Use JPEG, PNG, or WebP');
      return;
    }
    const preview = URL.createObjectURL(file);
    onChange?.(preview, null);
    setUploading(true);
    setLocalError(null);
    try {
      const uploaded = await uploadFileViaPresign(file, { presignPath, purpose });
      onChange?.(preview, uploaded);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Upload failed');
      onChange?.(null, null);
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
      <div className="ui-image-upload">
        <div
          className={`ui-image-upload-preview is-${shape}`}
          aria-hidden={!value}
        >
          {value ? (
            <img src={value} alt="" />
          ) : (
            <span className="ui-image-upload-placeholder">
              {placeholder ?? '—'}
            </span>
          )}
        </div>
        <div className="ui-image-upload-actions">
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={ACCEPTED}
            className="sr-only"
            disabled={disabled || uploading}
            onChange={(e) => void onFile(e.target.files?.[0] ?? null)}
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            isDisabled={disabled || uploading}
            isPending={uploading}
            onPress={() => inputRef.current?.click()}
          >
            {uploading ? 'Uploading…' : value ? 'Change' : 'Upload'}
          </Button>
          {value ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              isDisabled={disabled || uploading}
              onPress={() => onFile(null)}
            >
              Remove
            </Button>
          ) : null}
        </div>
      </div>
      {localError || error ? (
        <p className="ui-field-error">{localError || error}</p>
      ) : null}
    </div>
  );
}
