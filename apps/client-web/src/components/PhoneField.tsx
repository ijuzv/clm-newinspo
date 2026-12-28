import { useState } from 'react';
import { Check, ChevronsUpDown } from '../features/form-builder/components/icons.js';
import { Button } from '../features/form-builder/ui/button.js';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '../features/form-builder/ui/command.js';
import { Input } from '../features/form-builder/ui/input.js';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '../features/form-builder/ui/popover.js';
import {
  COUNTRY_CODES,
  findCountry,
} from '../features/form-builder/lib/country-codes.js';
import { clampNumericInput } from '../features/form-builder/lib/clamp-numeric-input.js';
import type { PhoneValue } from '../features/form-builder/lib/form-types.js';
import { valueColorStyle } from '../features/form-builder/lib/field-colors.js';
import { cn } from '../features/form-builder/lib/utils.js';

interface PhoneFieldProps {
  value: PhoneValue | undefined;
  onChange: (v: PhoneValue) => void;
  defaultIso?: string;
  disabled?: boolean;
  placeholder?: string;
  valueColor?: string;
  /** Max digit count for the national number. */
  max?: number;
  className?: string;
}

function normalizeValue(
  value: PhoneValue | undefined,
  defaultIso: string,
): PhoneValue {
  const country = findCountry(value?.iso ?? defaultIso);
  return {
    iso: country.iso,
    dialCode: value?.dialCode ?? country.dial,
    number: value?.number ?? '',
  };
}

export function PhoneField({
  value,
  onChange,
  defaultIso = 'US',
  disabled,
  placeholder = 'Phone number',
  valueColor,
  max,
  className,
}: PhoneFieldProps) {
  const [open, setOpen] = useState(false);
  const current = normalizeValue(value, defaultIso);
  const selected = findCountry(current.iso);

  function update(patch: Partial<PhoneValue>) {
    onChange({ ...current, ...patch });
  }

  return (
    <div className={cn('flex gap-2', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className="h-9 shrink-0 gap-1 px-2.5 font-normal"
          >
            <span className="text-xs text-muted-foreground">
              {selected.iso}
            </span>
            <span>{selected.dial}</span>
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[280px] p-0 bg-clm-surface dark:bg-clm-surface" align="start">
          <Command>
            <CommandInput placeholder="Search country..." />
            <CommandList>
              <CommandEmpty>No country found.</CommandEmpty>
              <CommandGroup>
                {COUNTRY_CODES.map((country) => (
                  <CommandItem
                    key={country.iso}
                    value={`${country.name} ${country.iso} ${country.dial}`}
                    onSelect={() => {
                      update({ iso: country.iso, dialCode: country.dial });
                      setOpen(false);
                    }}
                  >
                    <Check
                      className={cn(
                        'mr-2 h-4 w-4',
                        current.iso === country.iso
                          ? 'opacity-100'
                          : 'opacity-0',
                      )}
                    />
                    <span className="flex-1 truncate">{country.name}</span>
                    <span className="ml-2 text-muted-foreground">
                      {country.dial}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <Input
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        value={current.number}
        onChange={(e) =>
          update({
            number: clampNumericInput(
              e.target.value.replace(/[^\d\s\-().+]/g, ''),
              max,
            ),
          })
        }
        placeholder={placeholder}
        disabled={disabled}
        className="min-w-0 flex-1"
        style={valueColorStyle(valueColor)}
      />
    </div>
  );
}
