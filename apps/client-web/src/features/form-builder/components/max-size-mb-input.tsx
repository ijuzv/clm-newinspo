import { useEffect, useState } from 'react';
import { Input } from '../ui/input.js';
import {
  clampFileUploadMaxSizeMb,
  FILE_UPLOAD_MAX_SIZE_MB,
} from '../lib/file-upload-limits.js';

type Props = {
  value: number | undefined;
  onChange: (maxSizeMB: number) => void;
  className?: string;
};

/** Numeric max-size editor — allows clearing while typing; caps at {@link FILE_UPLOAD_MAX_SIZE_MB}. */
export function MaxSizeMbInput({ value, onChange, className }: Props) {
  const [draft, setDraft] = useState(() =>
    String(value ?? FILE_UPLOAD_MAX_SIZE_MB),
  );

  useEffect(() => {
    if (value != null && value > FILE_UPLOAD_MAX_SIZE_MB) {
      onChange(FILE_UPLOAD_MAX_SIZE_MB);
      setDraft(String(FILE_UPLOAD_MAX_SIZE_MB));
      return;
    }
    setDraft(String(value ?? FILE_UPLOAD_MAX_SIZE_MB));
    // ponytail: onChange omitted — clamp runs only when `value` changes
  }, [value]);

  return (
    <Input
      className={className}
      type="number"
      min={1}
      max={FILE_UPLOAD_MAX_SIZE_MB}
      value={draft}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        if (raw === '') return;
        const n = Number(raw);
        if (!Number.isFinite(n)) return;
        if (n > FILE_UPLOAD_MAX_SIZE_MB) {
          const capped = String(FILE_UPLOAD_MAX_SIZE_MB);
          setDraft(capped);
          onChange(FILE_UPLOAD_MAX_SIZE_MB);
          return;
        }
        if (n >= 1) onChange(Math.trunc(n));
      }}
      onBlur={() => {
        const raw = draft.trim();
        const n =
          raw === '' || !Number.isFinite(Number(raw))
            ? FILE_UPLOAD_MAX_SIZE_MB
            : clampFileUploadMaxSizeMb(Number(raw));
        setDraft(String(n));
        onChange(n);
      }}
    />
  );
}
