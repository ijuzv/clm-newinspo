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
import { clampNumericInput } from '../features/form-builder/lib/clamp-numeric-input.js';
import {
  CURRENCY_CODES,
  currencyAmount,
  currencyCodeFromValue,
  findCurrency,
} from '../features/form-builder/lib/currency-codes.js';
import type { CurrencyValue } from '../features/form-builder/lib/form-types.js';
import { valueColorStyle } from '../features/form-builder/lib/field-colors.js';
import { cn } from '../features/form-builder/lib/utils.js';

interface CurrencyFieldProps {
  value: unknown;
  onChange: (v: CurrencyValue | string) => void;
  defaultCode?: string;
  disabled?: boolean;
  placeholder?: string;
  valueColor?: string;
  min?: number;
  /** Max digit count for the amount (e.g. 3 allows 999). */
  max?: number;
  step?: number;
  /** When true, only the currency code picker is shown (no amount input). */
  codeOnly?: boolean;
  /** Disable only the currency picker; the amount stays editable. */
  lockCode?: boolean;
  className?: string;
}

function normalizeValue(value: unknown, defaultCode: string): CurrencyValue {
  const code = currencyCodeFromValue(value, defaultCode);
  const currency = findCurrency(code);
  return {
    currency: currency.code,
    amount: currencyAmount(value),
  };
}

export function CurrencyField({
  value,
  onChange,
  defaultCode = 'USD',
  disabled,
  placeholder = '0.00',
  valueColor,
  min,
  max,
  step,
  codeOnly = false,
  lockCode = false,
  className,
}: CurrencyFieldProps) {
  const [open, setOpen] = useState(false);
  const codeDisabled = disabled || lockCode;
  const current = normalizeValue(value, defaultCode);
  const selected = findCurrency(current.currency);
  const customValue = valueColorStyle(valueColor);

  function updateCode(code: string) {
    if (codeOnly) onChange(code);
    else onChange({ ...current, currency: code });
  }

  function updateAmount(amount: string) {
    // `max` is max digit count (same as number / phone fields).
    onChange({ ...current, amount: clampNumericInput(amount, max) });
  }

  return (
    <div className={cn(codeOnly ? 'w-full' : 'flex gap-2', className)}>
      <Popover
        open={codeDisabled ? false : open}
        onOpenChange={(next) => {
          if (codeDisabled) return;
          setOpen(next);
        }}
      >
        <PopoverTrigger
          asChild
          className={codeOnly ? 'flex w-full' : undefined}
        >
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={codeDisabled}
            className={cn(
              'h-10 gap-1 px-2.5 font-normal',
              codeOnly ? 'w-full justify-between' : 'shrink-0',
            )}
          >
            <span className="flex items-center gap-1">
              <span className="text-sm">{selected.symbol}</span>
              <span
                className={cn(
                  'text-xs',
                  codeDisabled ? 'text-brand-muted' : 'text-muted-foreground',
                )}
              >
                {selected.code}
              </span>
            </span>
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[280px] p-0 bg-clm-surface dark:bg-clm-surface" align="start">
          <Command>
            <CommandInput placeholder="Search currency..." />
            <CommandList>
              <CommandEmpty>No currency found.</CommandEmpty>
              <CommandGroup>
                {CURRENCY_CODES.map((currency) => (
                  <CommandItem
                    key={currency.code}
                    value={`${currency.code} ${currency.name}`}
                    onSelect={() => {
                      updateCode(currency.code);
                      setOpen(false);
                    }}
                  >
                    <Check
                      className={cn(
                        'mr-2 h-4 w-4',
                        current.currency === currency.code
                          ? 'opacity-100'
                          : 'opacity-0',
                      )}
                    />
                    <span className="mr-2 w-8 shrink-0 font-medium">
                      {currency.symbol}
                    </span>
                    <span className="mr-2 shrink-0 text-xs text-muted-foreground">
                      {currency.code}
                    </span>
                    <span className="truncate">{currency.name}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {!codeOnly && (
        <Input
          type="number"
          inputMode="decimal"
          value={current.amount}
          onChange={(e) => updateAmount(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          min={min}
          step={
            step ??
            (selected.decimals === 0
              ? 1
              : selected.decimals === 3
                ? 0.001
                : 0.01)
          }
          className="clm-num min-w-0 flex-1"
          style={disabled ? undefined : customValue}
        />
      )}
    </div>
  );
}
