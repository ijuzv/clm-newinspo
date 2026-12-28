import { useTranslation } from '@clm/language';
import { Label } from '../../form-builder/ui/label.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../form-builder/ui/select.js';
import { cn } from '../../form-builder/lib/utils.js';
import { useDocumentCategories } from '../api/document-categories-queries.js';

export function ClarificationCategoryField({
  id,
  value,
  onChange,
  disabled,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (categoryId: string) => void;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const { t } = useTranslation();
  const categoriesQuery = useDocumentCategories();
  const categories = categoriesQuery.data?.items ?? [];

  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs font-medium text-foreground">
        {t('proposals:clarifications.category', { defaultValue: 'Category' })}
        <span className="ms-0.5 text-red-600" aria-hidden>
          *
        </span>
      </Label>
      <Select
        value={value || undefined}
        onValueChange={onChange}
        disabled={
          disabled || categoriesQuery.isLoading || categoriesQuery.isError
        }
      >
        <SelectTrigger
          id={id}
          className={cn(
            'h-9',
            invalid && 'border-danger ring-2 ring-danger/20',
          )}
        >
          <SelectValue
            placeholder={
              categoriesQuery.isError
                ? t('proposals:clarifications.categoryLoadFailed', {
                    defaultValue: 'Failed to load categories',
                  })
                : categoriesQuery.isLoading
                  ? t('common:loading', { defaultValue: 'Loading…' })
                  : t('proposals:clarifications.selectCategory', {
                      defaultValue: 'Select a category…',
                    })
            }
          />
        </SelectTrigger>
        <SelectContent>
          {categories.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {c.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {categoriesQuery.isError ? (
        <p className="text-xs text-danger">
          {t('proposals:clarifications.categoryLoadFailed', {
            defaultValue: 'Could not load categories. Refresh and try again.',
          })}
        </p>
      ) : null}
      {invalid ? (
        <p className="text-xs text-danger">
          {t('proposals:clarifications.questionCategoryRequired', {
            defaultValue: 'Select a category before sending.',
          })}
        </p>
      ) : null}
    </div>
  );
}

export function clarificationCategoryLabel(item: {
  categoryName?: string | null;
  documents?: Array<{ categoryName?: string | null }>;
}): string | null {
  return (
    item.categoryName?.trim() ||
    item.documents?.[0]?.categoryName?.trim() ||
    null
  );
}

export function ClarificationCategoryNote({
  name,
}: {
  name?: string | null;
}) {
  const { t } = useTranslation();
  const label = name?.trim();
  if (!label) return null;
  return (
    <p className="text-xs text-brand-ink/70">
      <span className="font-medium">
        {t('proposals:clarifications.category', { defaultValue: 'Category' })}
      </span>
      {': '}
      {label}
    </p>
  );
}
