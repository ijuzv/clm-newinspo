import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from '@clm/language';
import {
  FileUploadField,
  PDF_DOC_ACCEPT,
  type FileRef,
  type FileUploadFieldProps,
} from '../../../components/FileUploadField.js';
import { cn } from '../../form-builder/lib/utils.js';
import { Button } from '../../form-builder/ui/button.js';
import { Label } from '../../form-builder/ui/label.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../form-builder/ui/select.js';
import { Textarea } from '../../form-builder/ui/textarea.js';
import { useDocumentCategories } from '../api/document-categories-queries.js';

export type CategorizedFileRef = FileRef & {
  categoryId: string;
  categoryName?: string;
  description?: string | null;
};

export type ClarificationDocumentPayload = {
  fileKey: string;
  originalFileName: string;
  fileType: string;
  sizeInBytes: number;
  categoryId?: string;
  description?: string;
};

/** True when every uploaded file has a category (empty list is ok). */
export function allFilesCategorized(files: CategorizedFileRef[]): boolean {
  return files.every((f) => Boolean(f.categoryId?.trim()));
}

export function hasUncategorizedDocuments(
  files: CategorizedFileRef[],
): boolean {
  return files.some((f) => Boolean(f.path) && !f.categoryId?.trim());
}

export function toClarificationDocumentPayloads(
  files: CategorizedFileRef[],
  categoryId?: string,
): ClarificationDocumentPayload[] {
  const inherited = categoryId?.trim() ?? '';
  return files
    .filter((f) => f.path)
    .map((f) => ({
      fileKey: f.path,
      originalFileName: f.name,
      fileType: f.type,
      sizeInBytes: f.size,
      categoryId: inherited || f.categoryId,
      ...(f.description ? { description: f.description } : {}),
    }));
}

type DocumentSection = {
  key: string;
  file: FileRef | null;
  categoryId: string;
  description: string;
};

type Props = Omit<
  FileUploadFieldProps,
  'value' | 'onChange' | 'multiple' | 'maxFiles'
> & {
  value: CategorizedFileRef[];
  onChange: (files: CategorizedFileRef[]) => void;
  maxFiles?: number;
  /** Ignored — each section is single-file; use Add for more. */
  multiple?: boolean;
  /** Show category errors (set true after a failed Send attempt). */
  showCategoryErrors?: boolean;
  /** Hide per-file category; question-level category is used instead. */
  hideCategory?: boolean;
};

function newSection(): DocumentSection {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    file: null,
    categoryId: '',
    description: '',
  };
}

function toEmittedFiles(
  sections: DocumentSection[],
  categoryNameById: Map<string, string>,
): CategorizedFileRef[] {
  return sections.flatMap((section) => {
    if (!section.file?.path) return [];
    const categoryId = section.categoryId.trim();
    return [
      {
        ...section.file,
        categoryId,
        categoryName: categoryId
          ? categoryNameById.get(categoryId)
          : undefined,
        description: section.description.trim() || null,
      },
    ];
  });
}

function sectionsFromValue(value: CategorizedFileRef[]): DocumentSection[] {
  if (!value.length) return [newSection()];
  return value.map((file) => ({
    key: file.path,
    file: {
      path: file.path,
      name: file.name,
      size: file.size,
      type: file.type,
    },
    categoryId: file.categoryId,
    description: file.description?.trim() ?? '',
  }));
}

export function CategorizedFileUploadField({
  value,
  onChange,
  maxFiles,
  disabled,
  fieldId,
  folder,
  accept,
  className,
  multiple: _multiple,
  showCategoryErrors = false,
  hideCategory = false,
  ...uploadProps
}: Props) {
  const { t } = useTranslation();
  const baseId = useId();
  const categoriesQuery = useDocumentCategories();
  const categories = categoriesQuery.data?.items ?? [];
  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  const [sections, setSections] = useState<DocumentSection[]>(() =>
    sectionsFromValue(value),
  );
  const prevCompleteCount = useRef(value.filter((f) => f.path).length);

  // Reset drafts only when parent clears after a successful submit (had files → empty).
  useEffect(() => {
    const completeCount = value.filter((f) => f.path).length;
    if (value.length === 0 && prevCompleteCount.current > 0) {
      setSections([newSection()]);
    }
    prevCompleteCount.current = completeCount;
  }, [value]);

  function emit(next: DocumentSection[]) {
    setSections(next);
    onChange(toEmittedFiles(next, categoryNameById));
  }

  function updateSection(key: string, patch: Partial<DocumentSection>) {
    emit(
      sections.map((section) =>
        section.key === key ? { ...section, ...patch } : section,
      ),
    );
  }

  function addSection() {
    if (disabled) return;
    if (maxFiles != null && sections.length >= maxFiles) return;
    emit([...sections, newSection()]);
  }

  function removeSection(key: string) {
    if (sections.length <= 1) {
      emit([newSection()]);
      return;
    }
    emit(sections.filter((section) => section.key !== key));
  }

  return (
    <div className="space-y-3">
      {sections.map((section, index) => {
        const categoryFieldId = `${baseId}-category-${section.key}`;
        const descriptionFieldId = `${baseId}-description-${section.key}`;
        const needsCategory =
          !hideCategory && Boolean(section.file) && !section.categoryId.trim();
        const categoryInvalid = showCategoryErrors && needsCategory;
        return (
          <div
            key={section.key}
            className="rounded-lg border border-brand-border bg-clm-surface p-3"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-brand-muted">
                {t('proposals:clarifications.documentSection', {
                  defaultValue: 'Document {{n}}',
                  n: index + 1,
                })}
              </p>
              {sections.length > 1 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  disabled={disabled}
                  onClick={() => removeSection(section.key)}
                >
                  {t('common:remove', { defaultValue: 'Remove' })}
                </Button>
              ) : null}
            </div>

            <div
              className={
                hideCategory
                  ? 'space-y-1.5'
                  : 'grid grid-cols-1 gap-x-3 gap-y-1.5 sm:grid-cols-2'
              }
            >
              <Label className="text-xs font-medium text-foreground sm:col-start-1">
                {t('proposals:clarifications.file', {
                  defaultValue: 'File',
                })}
              </Label>
              {hideCategory ? null : (
                <Label
                  htmlFor={categoryFieldId}
                  className="text-xs font-medium text-foreground sm:col-start-2 sm:row-start-1"
                >
                  {t('proposals:clarifications.category', {
                    defaultValue: 'Category',
                  })}{' '}
                  *
                </Label>
              )}

              <div
                className={
                  hideCategory
                    ? 'min-w-0'
                    : 'min-w-0 sm:col-start-1 sm:row-span-3 sm:row-start-2'
                }
              >
                <FileUploadField
                  {...uploadProps}
                  type="clarification"
                  fieldId={`${fieldId}-${section.key}`}
                  folder={folder}
                  accept={accept ?? PDF_DOC_ACCEPT}
                  multiple={false}
                  maxFiles={1}
                  disabled={disabled}
                  className={cn('min-h-[8.5rem] h-full', className)}
                  value={section.file ? [section.file] : []}
                  onChange={(files) =>
                    updateSection(section.key, { file: files[0] ?? null })
                  }
                />
              </div>

              {hideCategory ? null : (
              <div className="min-w-0 space-y-1 sm:col-start-2 sm:row-start-2">
                <Select
                  value={section.categoryId || undefined}
                  onValueChange={(next) =>
                    updateSection(section.key, { categoryId: next })
                  }
                  disabled={
                    disabled ||
                    categoriesQuery.isLoading ||
                    categoriesQuery.isError
                  }
                >
                  <SelectTrigger
                    id={categoryFieldId}
                    className={cn(
                      'h-9',
                      categoryInvalid &&
                        'border-danger ring-2 ring-danger/20',
                    )}
                  >
                    <SelectValue
                      placeholder={
                        categoriesQuery.isError
                          ? t('proposals:clarifications.categoryLoadFailed', {
                              defaultValue: 'Failed to load categories',
                            })
                          : categoriesQuery.isLoading
                            ? t('common:loading', {
                                defaultValue: 'Loading…',
                              })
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
                      defaultValue:
                        'Could not load categories. Refresh and try again.',
                    })}
                  </p>
                ) : null}
                {categoryInvalid ? (
                  <p className="text-xs text-danger">
                    {t('proposals:clarifications.categoryRequired', {
                      defaultValue:
                        'Select a category for this file before sending.',
                    })}
                  </p>
                ) : null}
              </div>
              )}

              <div
                className={
                  hideCategory
                    ? 'flex min-h-0 min-w-0 flex-col space-y-1'
                    : 'flex min-h-0 min-w-0 flex-col space-y-1 sm:col-start-2 sm:row-span-2 sm:row-start-3'
                }
              >
                <Label
                  htmlFor={descriptionFieldId}
                  className="text-xs font-medium text-foreground"
                >
                  {t('proposals:clarifications.documentDescription', {
                    defaultValue: 'Description (optional)',
                  })}
                </Label>
                <Textarea
                  id={descriptionFieldId}
                  rows={3}
                  className="min-h-[4.5rem] flex-1 resize-none"
                  value={section.description}
                  disabled={disabled}
                  onChange={(e) =>
                    updateSection(section.key, {
                      description: e.target.value,
                    })
                  }
                  placeholder={t(
                    'proposals:clarifications.documentDescriptionPlaceholder',
                    {
                      defaultValue: 'Short note about this document…',
                    },
                  )}
                />
              </div>
            </div>
          </div>
        );
      })}

      {maxFiles == null || sections.length < maxFiles ? (
        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            variant="accent"
            disabled={disabled}
            onClick={addSection}
          >
            {t('proposals:clarifications.addDocumentShort', {
              defaultValue: '+ Document',
            })}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
