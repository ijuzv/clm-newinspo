import { useMemo, useState } from 'react';
import { PlusIcon } from '@heroicons/react/24/outline';
import { Button, Input, Modal, useOverlayState } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { PERMISSIONS, usePermission } from '../../../lib/permissions/index.js';
import {
  EmptyState,
  EntityCollection,
  EntitySearch,
  EntityToolbar,
  ListPageFrame,
  ListPagination,
  ListViewSwitcher,
  StatusBadge,
  formatSortValue,
  parseSortValue,
  sortParams,
  UM_PAGE_SIZE,
  UM_PAGE_SIZE_OPTIONS,
  useClampListPage,
  useListPage,
  useListViewMode,
} from '../../user-management/components/shared/entity-ui.js';
import {
  PrimarySecondaryCell,
  type RowTableColumn,
} from '../../user-management/components/shared/row-table.js';
import {
  toastError,
  toastSuccess,
} from '../../user-management/components/shared/toast-feedback.js';
import {
  umFieldErrorClass,
  umFormSectionClass,
  umInputClass,
  umInputErrorClass,
} from '../../user-management/components/shared/um-styles.js';
import { useCreateRfpCategory, useRfpCategoriesQuery } from '../api/queries.js';
import type { RfpCategory } from '../api/types.js';

const CATEGORY_SORT_KEYS = [
  'nameAsc',
  'nameDesc',
  'newest',
  'oldest',
] as const;

function AddCategoryDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const state = useOverlayState({
    isOpen: open,
    onOpenChange: (value) => !value && onClose(),
  });
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const createCategory = useCreateRfpCategory();

  const close = () => {
    setName('');
    setError('');
    onClose();
  };

  const submit = async () => {
    const normalizedName = name.trim().replace(/\s+/g, ' ');
    let message = '';
    if (!normalizedName) message = t('configurations:category.nameRequired');
    else if (
      !/^[A-Za-z &]+$/.test(normalizedName) ||
      !/[A-Za-z]/.test(normalizedName)
    )
      message = t('configurations:category.nameInvalid');
    if (message) {
      setError(message);
      return;
    }
    try {
      await createCategory.mutateAsync(normalizedName);
      toastSuccess(t('configurations:category.created'));
      close();
    } catch (cause) {
      const message =
        cause instanceof Error &&
        cause.message.includes('matching category already exists')
          ? t('configurations:category.duplicate')
          : cause instanceof Error
            ? cause.message
            : t('configurations:category.createFailed');
      setError(message);
      toastError(message);
    }
  };

  return (
    <Modal state={state}>
      <Modal.Backdrop>
        <Modal.Container size="lg" className="mx-3 w-full sm:mx-auto">
          <Modal.Dialog className="flex max-h-[80vh] flex-col overflow-hidden">
            <Modal.Header className="bg-clm-surface sticky top-0 z-10">
              <Modal.Heading>
                {t('configurations:category.addTitle')}
              </Modal.Heading>
            </Modal.Header>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <Modal.Body className="space-y-5">
                <div className={umFormSectionClass}>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="rfp-category-name"
                      className="text-sm font-medium text-brand-ink"
                    >
                      {t('configurations:category.name')}{' '}
                      <span aria-hidden="true">*</span>
                    </label>
                    <Input
                      id="rfp-category-name"
                      autoFocus
                      maxLength={150}
                      className={error ? umInputErrorClass : umInputClass}
                      placeholder={t('configurations:category.namePlaceholder')}
                      value={name}
                      onChange={(event) => {
                        setError('');
                        setName(event.target.value.replace(/[^A-Za-z &]/g, ''));
                      }}
                      aria-invalid={Boolean(error)}
                      aria-describedby={
                        error ? 'rfp-category-error' : 'rfp-category-hint'
                      }
                    />
                    {error ? (
                      <p id="rfp-category-error" className={umFieldErrorClass}>
                        {error}
                      </p>
                    ) : (
                      <p
                        id="rfp-category-hint"
                        className="text-xs text-brand-ink/60"
                      >
                        {t('configurations:category.nameHint')}
                      </p>
                    )}
                  </div>
                </div>
              </Modal.Body>
              <Modal.Footer className="bg-clm-surface sticky bottom-0 z-10 pt-4">
                <Button
                  variant="ghost"
                  className="cursor-pointer rounded-lg"
                  onPress={close}
                >
                  {t('common:cancel')}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  className="cursor-pointer rounded-lg"
                  isPending={createCategory.isPending}
                >
                  {t('common:submit')}
                </Button>
              </Modal.Footer>
            </form>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}

export function RfpCategoriesPanel() {
  const { t } = useTranslation();
  const canEdit = usePermission(PERMISSIONS.EDIT_CONFIGURATIONS_PAGE);
  const { page, setPage, resetPage, clampPage } = useListPage();
  const [pageSize, setPageSize] = useState(UM_PAGE_SIZE);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [sortValue, setSortValue] = useState('nameAsc');
  const [viewMode, setViewMode] = useListViewMode();
  const [addOpen, setAddOpen] = useState(false);

  const params = useMemo(
    () => ({
      page,
      pageSize,
      search: search.trim(),
      ...sortParams(sortValue),
    }),
    [page, pageSize, search, sortValue],
  );
  const query = useRfpCategoriesQuery(params);
  useClampListPage(query.data?.totalPages, clampPage);
  const { sortBy, sortOrder } = parseSortValue(sortValue);

  const columns = useMemo<RowTableColumn<RfpCategory>[]>(
    () => [
      {
        id: 'name',
        header: t('configurations:category.name'),
        sortKey: 'name',
        width: 'minmax(9rem, 1fr)',
        render: (row) => <PrimarySecondaryCell primary={row.name} />,
      },
      {
        id: 'status',
        header: t('configurations:category.status'),
        width: '6.5rem',
        render: (row) => (
          <StatusBadge status={row.isActive ? 'active' : 'inactive'} />
        ),
      },
    ],
    [t],
  );

  const showRows = query.isSuccess && query.data.items.length > 0;

  return (
    <section className="clm-config-page__list flex min-h-0 flex-col gap-4">
      <div className="shrink-0">
        <h2 className="clm-section-title">
          {t('configurations:category.title')}
        </h2>
        <p className="mt-0.5 text-sm text-brand-ink/60">
          {t('configurations:category.description')}
        </p>
      </div>
      <ListPageFrame
        toolbar={
          <EntityToolbar
            sortValue={sortValue}
            sortKeys={CATEGORY_SORT_KEYS}
            onSortChange={(value) => {
              setSortValue(value);
              resetPage();
            }}
            leading={
              <EntitySearch
                value={searchInput}
                onChange={setSearchInput}
                onSubmit={(value) => {
                  const next = value.trim();
                  if (next === search) return;
                  setSearch(next);
                  resetPage();
                }}
                label={t('configurations:category.search')}
                placeholder={t('configurations:category.search')}
              />
            }
            primaryAction={
              canEdit ? (
                <Button
                  variant="primary"
                  className="h-9 cursor-pointer whitespace-nowrap rounded-lg"
                  onPress={() => setAddOpen(true)}
                >
                  <PlusIcon className="size-4" aria-hidden />
                  {t('configurations:category.add')}
                </Button>
              ) : undefined
            }
            trailing={
              <ListViewSwitcher value={viewMode} onChange={setViewMode} />
            }
          />
        }
        footer={
          showRows ? (
            <ListPagination
              page={query.data.page}
              totalPages={query.data.totalPages}
              total={query.data.total}
              pageSize={query.data.pageSize}
              onPage={setPage}
              pageSizeOptions={UM_PAGE_SIZE_OPTIONS}
              onPageSizeChange={(value) => {
                setPageSize(value);
                resetPage();
              }}
            />
          ) : null
        }
      >
        {query.isLoading ? (
          <p className="text-brand-muted text-sm">{t('common:loading')}</p>
        ) : null}
        {query.isError ? (
          <p className="text-danger text-sm">
            {t('configurations:category.loadFailed')}
          </p>
        ) : null}
        {query.isSuccess && query.data.items.length === 0 ? (
          <EmptyState message={t('configurations:category.empty')} />
        ) : null}
        {showRows ? (
          <EntityCollection
            mode={viewMode}
            items={query.data.items}
            rowKey={(row) => row.id}
            columns={columns}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSortColumn={(column, order) => {
              setSortValue(formatSortValue(column, order));
              resetPage();
            }}
            getCard={(row) => ({
              title: row.name,
              status: row.isActive ? 'active' : 'inactive',
            })}
            minWidth="16rem"
          />
        ) : null}
      </ListPageFrame>
      {addOpen ? (
        <AddCategoryDialog open={addOpen} onClose={() => setAddOpen(false)} />
      ) : null}
    </section>
  );
}
