import { useId, useRef, type ReactNode } from 'react';
import { cn } from '../../features/form-builder/lib/utils.js';
import {
  uploadFileViaPresign,
  type PresignUploadRequest,
  type UploadedFileMeta,
} from './upload-api.js';

/** Allowed avatar/image MIME types (no SVG — XSS risk in <img> contexts). */
const ACCEPTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

const ACCEPTED_IMAGE_ACCEPT = ACCEPTED_IMAGE_TYPES.join(',');

function isAcceptedImage(file: File): boolean {
  if (
    ACCEPTED_IMAGE_TYPES.includes(
      file.type as (typeof ACCEPTED_IMAGE_TYPES)[number],
    )
  ) {
    return true;
  }
  // Some browsers leave type empty — fall back to extension.
  return /\.(jpe?g|png|webp)$/i.test(file.name);
}

export type ImageUploaderProps = {
  value?: string | null;
  onChange?: (
    file: File | null,
    previewUrl: string | null,
    uploaded?: UploadedFileMeta | null,
  ) => void;
  shape?: 'circle' | 'square';
  disabled?: boolean;
  label?: string;
  /** Label for the clear-image control (shown when `value` is set). */
  removeLabel?: string;
  accept?: string;
  /** Called when the picked file is not an allowed image type. */
  onInvalidType?: () => void;
  /** Passed to presign request (default: avatar). */
  uploadPurpose?: PresignUploadRequest['purpose'];
  /**
   * Feature-owned presign path (no `/storage` module).
   * @example `/profile/presign-upload`
   */
  presignPath?: string;
  /** Fallback content when no image (e.g. initials). */
  placeholder?: ReactNode;
  className?: string;
};

/**
 * Reusable image picker with preview.
 * Uploads via private S3 using a feature-owned presign endpoint.
 */
export function ImageUploader({
  value,
  onChange,
  shape = 'circle',
  disabled,
  label,
  removeLabel = 'Remove',
  accept = ACCEPTED_IMAGE_ACCEPT,
  onInvalidType,
  uploadPurpose = 'avatar',
  presignPath = '/profile/presign-upload',
  placeholder,
  className,
}: ImageUploaderProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const clearImage = () => {
    if (inputRef.current) inputRef.current.value = '';
    onChange?.(null, null, null);
  };

  const onFile = (file: File | null) => {
    if (!file) {
      clearImage();
      return;
    }

    if (!isAcceptedImage(file)) {
      onInvalidType?.();
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    onChange?.(file, previewUrl, null);

    void uploadFileViaPresign(file, {
      presignPath,
      purpose: uploadPurpose,
    })
      .then((uploaded) => {
        onChange?.(file, previewUrl, uploaded);
      })
      .catch((err) => {
        console.error('[ImageUploader] upload failed', err);
      });
  };

  return (
    <div className={cn('flex flex-col items-start gap-2', className)}>
      {label ? (
        <label
          htmlFor={inputId}
          className="text-sm font-medium text-foreground"
        >
          {label}
        </label>
      ) : null}
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className={cn(
            'flex h-16 w-16 items-center justify-center overflow-hidden border border-brand-border bg-sky-600 text-lg font-semibold text-white transition-opacity',
            shape === 'circle' ? 'rounded-full' : 'rounded-xl',
            disabled
              ? 'cursor-not-allowed opacity-60'
              : 'cursor-pointer hover:opacity-90',
          )}
          aria-label={label ?? 'Upload image'}
        >
          {value ? (
            <img src={value} alt="" className="h-full w-full object-cover" />
          ) : (
            <span aria-hidden>{placeholder ?? '?'}</span>
          )}
        </button>
        {value && !disabled ? (
          <button
            type="button"
            onClick={clearImage}
            className="text-danger text-sm font-medium hover:underline"
          >
            {removeLabel}
          </button>
        ) : null}
      </div>
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        disabled={disabled}
        onChange={(e) => onFile(e.target.files?.[0] ?? null)}
      />
    </div>
  );
}
