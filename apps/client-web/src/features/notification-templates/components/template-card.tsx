import { PencilSquareIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import {
  NT_ACTION_PERMISSIONS,
  PermissionGate,
} from '../../../lib/permissions/index.js';
import { Badge } from '../../form-builder/ui/badge.js';
import { cn } from '../../form-builder/lib/utils.js';
import { MetaField } from '../../../components/meta-field.js';
import { ntCardClass } from '../styles/nt-styles.js';
import {
  ntModuleBadgeClass,
  ntTriggerBadgeClass,
  ntTypeBadgeClass,
} from '../nt-badge-colors.js';
import type { NotificationTemplateListItem } from '../api/types.js';
import { stripHtml } from '../utils/strip-html.js';
import { formatAppDate } from '../../../lib/datetime/format-app-date.js';
import React from 'react';

const cardActionClass =
  'inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-brand-border bg-clm-surface text-brand-muted transition hover:border-primary/40 hover:text-primary';

const badgeBaseClass =
  'min-w-0 max-w-full truncate text-[10px] leading-tight';

type Props = {
  template: NotificationTemplateListItem;
  onPreview: (id: string) => void;
  onEdit: (id: string) => void;
};

export function TemplateCard({ template, onPreview, onEdit }: Props) {
  const { t } = useTranslation();
  const preview = stripHtml(template.message);
  const typeCode = template.type.code ?? template.type.name;
  const trigger = template.triggerType;
  const moduleName = template.type.module?.name?.trim() || null;

  return (
    <article
      className={cn(
        ntCardClass,
        'group min-w-0 cursor-pointer hover:border-primary/25',
      )}
      onClick={() => onPreview(template.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onPreview(template.id);
        }
      }}
      role="link"
      tabIndex={0}
    >
      <div className="flex min-w-0 items-start gap-2">
        <h3 className="text-foreground group-hover:text-primary min-w-0 flex-1 truncate text-sm font-semibold transition-colors">
          {template.name}
        </h3>
        <Badge
          variant="outline"
          className={cn(
            badgeBaseClass,
            'max-w-[40%] shrink sm:max-w-[45%]',
            ntTypeBadgeClass(typeCode),
          )}
          title={template.type.name}
        >
          <span className="block truncate">{template.type.name}</span>
        </Badge>
      </div>

      <p className="text-brand-muted line-clamp-1 min-w-0 text-xs">
        {template.subject}
      </p>
      <p className="text-brand-ink/70 line-clamp-2 min-h-8 min-w-0 text-xs">
        {preview || '—'}
      </p>

      <div className="flex min-w-0 flex-wrap gap-1.5 overflow-hidden">
        <Badge
          variant="outline"
          className={cn(
            badgeBaseClass,
            moduleName ? 'max-w-[calc(50%-0.25rem)]' : 'max-w-full',
            ntTriggerBadgeClass(trigger),
          )}
          title={trigger}
        >
          <span className="block truncate">{trigger}</span>
        </Badge>
        {moduleName ? (
          <Badge
            variant="outline"
            className={cn(
              badgeBaseClass,
              'max-w-[calc(50%-0.25rem)]',
              ntModuleBadgeClass(moduleName),
            )}
            title={moduleName}
          >
            <span className="block truncate">{moduleName}</span>
          </Badge>
        ) : null}
      </div>

      <div
        className="border-brand-border mt-auto flex min-w-0 items-center justify-between gap-2 border-t pt-2"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 overflow-hidden text-[11px]">
          <span className="block truncate">
            <MetaField
              label={t('notificationTemplates:createdAt')}
              value={formatAppDate(template.createdAt)}
            />
            <span className="text-brand-ink/45"> · </span>
            <MetaField
              label={t('notificationTemplates:updatedAt')}
              value={formatAppDate(template.updatedAt)}
            />
          </span>
          {template.updatedByName?.trim() ? (
            <MetaField
              className="block truncate"
              label={t('notificationTemplates:updatedBy')}
              value={template.updatedByName.trim()}
            />
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <PermissionGate permission={NT_ACTION_PERMISSIONS.editTemplate}>
            <button
              type="button"
              className={cardActionClass}
              aria-label={t('notificationTemplates:editTemplate')}
              title={t('notificationTemplates:editTemplate')}
              onClick={() => onEdit(template.id)}
            >
              <PencilSquareIcon className="h-4 w-4" />
            </button>
          </PermissionGate>
        </div>
      </div>
    </article>
  );
}
