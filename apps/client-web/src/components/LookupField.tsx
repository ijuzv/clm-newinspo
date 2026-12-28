import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../features/form-builder/ui/select.js';
import {
  MultiSelect,
  MultiSelectContent,
  MultiSelectItem,
  MultiSelectTrigger,
  MultiSelectValue,
} from '../features/form-builder/ui/multiSelect.js';
import { getOptionItems } from '../features/form-builder/lib/form-field-utils.js';
import {
  loadsDepartmentsFromApi,
  loadsRolesFromApi,
  loadsUsersFromApi,
  loadsVendorsFromApi,
  lookupCodeFromValue,
  lookupCodesFromValue,
  lookupIsMulti,
  presetOptionsForLookup,
  toLookupSubmitValue,
} from '../features/form-builder/lib/lookup-presets.js';
import {
  useDepartmentsDropdown,
  useRolesDropdown,
  useUsersDropdown,
  useVendorsDropdown,
} from '../features/form-builder/api/queries.js';
import type { FormField } from '../features/form-builder/lib/form-types.js';
import { cn } from '../features/form-builder/lib/utils.js';
import { NdaVerifiedIcon } from '../features/vendor-management/components/nda-verified-badge.js';

export type { LookupValue } from '../features/form-builder/lib/lookup-presets.js';

interface LookupFieldProps {
  field: FormField;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled?: boolean;
  valueColor?: string;
}

export function LookupField({
  field,
  value,
  onChange,
  disabled,
  valueColor,
}: LookupFieldProps) {
  const multi = lookupIsMulti(field);
  const customItems = getOptionItems(field);
  const preset = presetOptionsForLookup(field.type);

  const useUsers = loadsUsersFromApi(field.type);
  const useDepartments = loadsDepartmentsFromApi(field.type);
  const useRoles = loadsRolesFromApi(field.type);
  const useVendors = loadsVendorsFromApi(field.type);

  const { data: users } = useUsersDropdown(useUsers);
  const { data: departments } = useDepartmentsDropdown(useDepartments);
  const { data: roles } = useRolesDropdown(useRoles);
  const {
    data: vendors,
    isLoading: vendorsLoading,
    error: vendorsError,
  } = useVendorsDropdown(useVendors, field.preferredCategoryId);

  const apiRows = useUsers
    ? users
    : useDepartments
      ? departments
      : useRoles
        ? roles
        : useVendors
          ? vendors
          : null;

  const options =
    apiRows != null
      ? apiRows.map((o) => ({
          id: o.id,
          label: o.label,
          value: o.value,
          preferred: o.preferred,
          verified: o.verified,
        }))
      : useVendors
        ? []
        : preset
          ? preset.map((label) => ({
              id: '',
              label,
              value: label,
              preferred: false,
            }))
          : customItems.length > 0
            ? customItems.map((o) => ({
                id: '',
                label: o.label,
                value: o.value,
                preferred: false,
              }))
            : field.type === 'dynamicselect'
              ? [
                  {
                    id: '',
                    label: 'Configure options or API URL',
                    value: '',
                    preferred: false,
                  },
                ]
              : [
                  {
                    id: '',
                    label: 'Option 1',
                    value: 'option_1',
                    preferred: false,
                  },
                ];

  const entityLookup = useUsers || useDepartments || useRoles || useVendors;

  const vendorGroups =
    field.preferredCategoryId && useVendors
      ? [
          {
            label: 'Preferred vendors',
            items: options.filter((opt) => opt.value && opt.preferred),
          },
          {
            label: 'Other vendors',
            items: options.filter((opt) => opt.value && !opt.preferred),
          },
        ]
      : null;

  if (multi) {
    const selected = lookupCodesFromValue(value);
    return (
      <MultiSelect
        value={selected}
        onValueChange={(next) =>
          onChange(
            next.map((code) =>
              toLookupSubmitValue(code, options, entityLookup),
            ),
          )
        }
        disabled={disabled}
        valueColor={valueColor}
      >
        <MultiSelectTrigger className={cn('w-full')}>
          <MultiSelectValue
            placeholder={field.placeholder || `Select ${field.label}`}
            displayValue={
              <VendorSelection
                options={options.filter((opt) => selected.includes(opt.value))}
              />
            }
          />
        </MultiSelectTrigger>
        <MultiSelectContent>
          {useVendors && vendorsLoading ? (
            <div className="px-2.5 py-2 text-xs text-brand-muted">
              Loading vendors...
            </div>
          ) : useVendors && vendorsError ? (
            <div className="px-2.5 py-2 text-xs text-danger">
              Could not load vendors.
            </div>
          ) : vendorGroups ? (
            vendorGroups.map((group) => (
              <div key={group.label}>
                <div className="px-2.5 py-1.5 text-xs font-semibold text-brand-muted">
                  {group.label}
                </div>
                {group.items.length ? (
                  group.items.map((opt) => (
                    <MultiSelectItem key={opt.value} value={opt.value}>
                      <VendorName name={opt.label} verified={opt.verified} />
                    </MultiSelectItem>
                  ))
                ) : (
                  <div className="px-2.5 py-2 text-xs text-brand-muted">
                    No vendors
                  </div>
                )}
              </div>
            ))
          ) : (
            options
              .filter((opt) => opt.value)
              .map((opt) => (
                <MultiSelectItem key={opt.value} value={opt.value}>
                  <VendorName name={opt.label} verified={opt.verified} />
                </MultiSelectItem>
              ))
          )}
        </MultiSelectContent>
      </MultiSelect>
    );
  }

  const selectedCode = lookupCodeFromValue(value) ?? '';
  const selectedOption = options.find((opt) => opt.value === selectedCode);

  return (
    <Select
      value={selectedCode || undefined}
      onValueChange={(code) => {
        onChange(toLookupSubmitValue(code, options, entityLookup));
      }}
      disabled={disabled}
      valueColor={valueColor}
    >
      <SelectTrigger className={cn('w-full')}>
        <SelectValue
          placeholder={field.placeholder || `Select ${field.label}`}
          displayValue={
            selectedOption ? (
              <VendorName
                name={selectedOption.label}
                verified={selectedOption.verified}
              />
            ) : undefined
          }
        />
      </SelectTrigger>
      <SelectContent>
        {options
          .filter((opt) => opt.value)
          .map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              <VendorName name={opt.label} verified={opt.verified} />
            </SelectItem>
          ))}
      </SelectContent>
    </Select>
  );
}

function VendorName({
  name,
  verified,
}: {
  name: string;
  verified?: boolean;
}) {
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
      <span className="truncate">{name}</span>
      {verified ? <NdaVerifiedIcon /> : null}
    </span>
  );
}

function VendorSelection({
  options,
}: {
  options: Array<{ value: string; label: string; verified?: boolean }>;
}) {
  if (!options.length) return null;
  return (
    <span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-1">
      {options.map((opt, index) => (
        <span key={opt.value} className="inline-flex min-w-0 items-center">
          {index > 0 ? <span className="me-1">,</span> : null}
          <VendorName name={opt.label} verified={opt.verified} />
        </span>
      ))}
    </span>
  );
}
