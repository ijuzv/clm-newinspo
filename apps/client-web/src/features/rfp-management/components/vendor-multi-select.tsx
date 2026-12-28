import { useMemo, useState } from 'react';
import { useTranslation } from '@clm/language';
import { Button } from '../../form-builder/ui/button.js';
import { Checkbox, Label } from '@heroui/react';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { fieldChromeClass } from '../../../lib/field-styles.js';
import {
  MultiSelect,
  type MultiSelectOption,
} from '../../user-management/components/shared/multi-select.js';
import {
  isNdaApproved,
  type VendorListItem,
} from '../../vendor-management/api/types.js';
import { NdaVerifiedIcon } from '../../vendor-management/components/nda-verified-badge.js';

type Props = {
  vendors: VendorListItem[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
};

function vendorLabel(v: VendorListItem) {
  return `${v.organisationName} · ${v.organisationCode}`;
}

export function VendorMultiSelect({
  vendors,
  selectedIds,
  onChange,
  disabled,
}: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');

  const options: MultiSelectOption[] = useMemo(
    () =>
      vendors.map((v) => ({
        value: v.id,
        label: vendorLabel(v),
        verified: isNdaApproved(v.verified),
      })),
    [vendors],
  );

  const vendorById = useMemo(() => {
    const map = new Map<string, VendorListItem>();
    for (const v of vendors) map.set(v.id, v);
    return map;
  }, [vendors]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter(
      (v) =>
        v.organisationName.toLowerCase().includes(q) ||
        v.organisationCode.toLowerCase().includes(q) ||
        (v.email?.toLowerCase().includes(q) ?? false),
    );
  }, [vendors, query]);

  const filteredIds = useMemo(() => filtered.map((v) => v.id), [filtered]);

  function toggle(id: string, checked: boolean) {
    if (checked) onChange([...new Set([...selectedIds, id])]);
    else onChange(selectedIds.filter((x) => x !== id));
  }

  function selectAllVisible() {
    onChange([...new Set([...selectedIds, ...filteredIds])]);
  }

  function clearAll() {
    onChange([]);
  }

  if (!vendors.length) {
    return (
      <p className="text-sm text-brand-muted">{t('rfp:create.noVendors')}</p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="clm-field">
        <span className="mb-1.5 block text-xs font-medium text-brand-muted">
          {t('rfp:create.multiSelectLabel')}
        </span>
        <MultiSelect
          options={options}
          value={selectedIds}
          onChange={onChange}
          placeholder={t('rfp:create.multiSelectPlaceholder')}
          searchable
          disabled={disabled}
          maxVisibleChips={4}
          className="w-full"
        />
      </div>

      {selectedIds.length > 0 ? (
        <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            {t('rfp:create.selectedVendorsTitle', {
              count: selectedIds.length,
            })}
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {selectedIds.map((id) => {
              const v = vendorById.get(id);
              if (!v) return null;
              return (
                <li
                  key={id}
                  className="rounded-lg border border-brand-border bg-clm-surface px-3 py-2 text-sm shadow-sm"
                >
                  <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-foreground">
                    <span className="truncate">{v.organisationName}</span>
                    {isNdaApproved(v.verified) ? <NdaVerifiedIcon /> : null}
                  </span>
                  <span className="mt-0.5 block text-xs text-brand-muted">
                    {v.organisationCode}
                    {v.email ? ` · ${v.email}` : ''}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-brand-border bg-clm-surface shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border bg-brand-hover/80 px-4 py-3">
          <p className="text-sm font-medium text-foreground">
            {t('rfp:create.browseVendors')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={disabled || filtered.length === 0}
              onClick={selectAllVisible}
            >
              {t('rfp:create.selectAllVisible')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={disabled || selectedIds.length === 0}
              onClick={clearAll}
            >
              {t('rfp:create.clearSelection')}
            </Button>
          </div>
        </div>
        <div className="border-b border-brand-border px-3 py-2">
          <div className="relative">
            <MagnifyingGlassIcon
              className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink/45"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('rfp:create.searchVendors')}
              disabled={disabled}
              className={`clm-search-input h-9 w-full rounded-lg border border-brand-border bg-clm-surface ps-9 pe-3 text-base text-foreground outline-none sm:text-sm ${fieldChromeClass}`}
              aria-label={t('rfp:create.searchVendors')}
            />
          </div>
        </div>
        <ul
          className="max-h-72 divide-y divide-brand-border overflow-y-auto"
          role="listbox"
          aria-multiselectable
          aria-label={t('rfp:fields.assignVendors')}
        >
          {filtered.map((v) => {
            const checked = selectedIds.includes(v.id);
            return (
              <li key={v.id}>
                <Label
                  className={`flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-hover ${checked ? 'bg-primary/5' : ''
                    }`}
                >
                  <Checkbox
                    isSelected={checked}
                    isDisabled={disabled}
                    onChange={(next) => toggle(v.id, next)}
                    aria-label={v.organisationName}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-medium text-foreground">
                      <span className="truncate">{v.organisationName}</span>
                      {isNdaApproved(v.verified) ? <NdaVerifiedIcon /> : null}
                    </span>
                    <span className="block text-xs text-brand-muted">
                      {v.organisationCode}
                      {v.email ? ` · ${v.email}` : ''}
                    </span>
                  </span>
                </Label>
              </li>
            );
          })}
          {filtered.length === 0 ? (
            <li className="px-4 py-8 text-center text-sm text-brand-muted">
              {t('rfp:create.noVendorMatches')}
            </li>
          ) : null}
        </ul>
        <div className="border-t border-brand-border bg-brand-hover/50 px-4 py-2 text-xs text-brand-muted">
          {t('rfp:create.vendorListFooter', {
            selected: selectedIds.length,
            total: vendors.length,
          })}
        </div>
      </div>
    </div>
  );
}
