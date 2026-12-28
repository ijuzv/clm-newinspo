import { RotateCcw } from '../features/form-builder/components/icons.js';
import { Button } from '../features/form-builder/ui/button.js';
import { Input } from '../features/form-builder/ui/input.js';
import { Label } from '../features/form-builder/ui/label.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../features/form-builder/ui/select.js';
import {
  FIELD_COLOR_PRESETS,
  normalizeHexColor,
} from '../features/form-builder/lib/field-colors.js';

/** Fallback for native `<input type="color">` only — browsers require a valid hex. */
const COLOR_INPUT_FALLBACK = '#1e3a5f';

interface FieldColorPickerProps {
  title: string;
  value?: string;
  onChange: (color: string | undefined) => void;
}

export function FieldColorPicker({
  title,
  value,
  onChange,
}: FieldColorPickerProps) {
  const swatch =
    value && normalizeHexColor(value)
      ? normalizeHexColor(value)!
      : COLOR_INPUT_FALLBACK;

  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{title}</Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={swatch}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-9 shrink-0 cursor-pointer rounded-md border border-input bg-background p-1"
          title={`Pick ${title.toLowerCase()}`}
        />
        <Input
          className="flex-1 font-mono text-xs !h-8"
          placeholder="Default theme"
          value={value ?? ''}
          onChange={(e) => {
            const next = e.target.value.trim();
            if (!next) {
              onChange(undefined);
              return;
            }
            const hex = normalizeHexColor(next);
            onChange(hex ?? next);
          }}
        />
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0"
            title="Reset to default"
            onClick={() => onChange(undefined)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
      <Select
        value={value || undefined}
        onValueChange={(v) => onChange(v)}
      >
        <SelectTrigger className="!h-8 text-xs">
          <SelectValue placeholder="Preset" />
        </SelectTrigger>
        <SelectContent className="bg-clm-surface">
          {FIELD_COLOR_PRESETS.map((p) => (
            <SelectItem className="text-xs" key={p.label} value={p.value}>
              <span className="flex items-center gap-2">
                <span
                  className="inline-block h-3 w-3 rounded-full border border-border"
                  style={{ backgroundColor: p.value }}
                />
                {p.label}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
