import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { Button, Input } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { umInputClass } from '../../user-management/components/shared/um-styles.js';
import { UmSelect } from '../../user-management/components/shared/um-select.js';
import type { NotificationTemplateModuleGroup } from '../api/types.js';
import {
  assignedModuleGroups,
  typesForModule,
} from '../lib/type-groups.js';

const MIN_SEARCH_LENGTH = 3;

type Props = {
  groups: NotificationTemplateModuleGroup[];
  moduleId: string;
  onModuleChange: (moduleId: string) => void;
  typeId: string;
  onTypeChange: (typeId: string) => void;
  search: string;
  onSearchChange: (search: string) => void;
  disabled?: boolean;
  trailing?: ReactNode;
};

/** UM-style search + module / type filters (types scoped to selected module). */
export function TemplateListFilters({
  groups,
  moduleId,
  onModuleChange,
  typeId,
  onTypeChange,
  search,
  onSearchChange,
  disabled,
  trailing,
}: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(search);

  useEffect(() => {
    setDraft(search);
  }, [search]);

  const trimmedDraft = draft.trim();
  const trimmedApplied = search.trim();
  const canSearch =
    (trimmedDraft.length >= MIN_SEARCH_LENGTH &&
      trimmedDraft !== trimmedApplied) ||
    (trimmedDraft.length === 0 && trimmedApplied.length > 0);

  const applySearch = useCallback(() => {
    if (!canSearch) return;
    onSearchChange(trimmedDraft);
  }, [canSearch, trimmedDraft, onSearchChange]);

  const moduleOptions = useMemo(
    () => [
      { id: '', label: t('notificationTemplates:allModules') },
      ...assignedModuleGroups(groups).map((g) => ({
        id: g.module.id,
        label: g.module.name,
      })),
    ],
    [groups, t],
  );

  const typeOptions = useMemo(() => {
    const types = typesForModule(groups, moduleId);
    return [
      { id: '', label: t('notificationTemplates:allTypes') },
      ...types.map((type) => ({ id: type.id, label: type.name })),
    ];
  }, [groups, moduleId, t]);

  useEffect(() => {
    if (!typeId || !moduleId) return;
    const allowed = typesForModule(groups, moduleId).some((t) => t.id === typeId);
    if (!allowed) onTypeChange('');
  }, [groups, moduleId, onTypeChange, typeId]);

  return (
    <div className="flex w-full min-w-0 flex-col gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-2">
      <div className="relative flex h-9 w-full min-w-0 items-center lg:max-w-xs lg:flex-none">
        <Input
          type="search"
          className={`${umInputClass} clm-search-input h-9 w-full !ps-9 text-base sm:text-sm shadow-none focus:ring-0 focus:shadow-none`}
          value={draft}
          disabled={disabled}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              applySearch();
            }
          }}
          placeholder={t('notificationTemplates:searchPlaceholder')}
        />
        <span className="absolute start-1 top-1/2 -translate-y-1/2">
          <Button
            size="sm"
            variant="ghost"
            isIconOnly
            className="cursor-pointer rounded-lg"
            aria-label={t('notificationTemplates:search')}
            isDisabled={!canSearch || disabled}
            onPress={applySearch}
          >
            <MagnifyingGlassIcon className="size-4" />
          </Button>
        </span>
      </div>
      <div className="flex h-9 w-full min-w-0 items-center gap-2 lg:w-auto lg:flex-none lg:justify-end">
        <UmSelect
          filter
          className="min-w-0 w-full flex-1 lg:!w-40 lg:flex-none lg:shrink-0"
          value={moduleId}
          onChange={(v) => {
            onModuleChange(v);
            onTypeChange('');
          }}
          disabled={disabled}
          aria-label={t('notificationTemplates:moduleFilter')}
          placeholder={t('notificationTemplates:allModules')}
          options={moduleOptions}
        />
        <UmSelect
          filter
          className="min-w-0 w-full flex-1 lg:!w-40 lg:flex-none lg:shrink-0"
          value={typeId}
          onChange={onTypeChange}
          disabled={disabled || !moduleId}
          aria-label={t('notificationTemplates:typeFilter')}
          placeholder={t('notificationTemplates:allTypes')}
          options={typeOptions}
        />
        {trailing ? (
          <div className="flex h-9 shrink-0 items-center">{trailing}</div>
        ) : null}
      </div>
    </div>
  );
}
