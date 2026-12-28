import { ArrowLeftIcon, PencilSquareIcon } from '@heroicons/react/24/outline';
import { Button, Spinner } from '@heroui/react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useTranslation } from '@clm/language';
import { Badge } from '../../form-builder/ui/badge.js';
import { cn } from '../../form-builder/lib/utils.js';
import {
  NT_ACTION_PERMISSIONS,
  PermissionGate,
} from '../../../lib/permissions/index.js';
import { useTemplateDetails } from '../api/queries.js';
import { TemplatePreviewPane } from '../components/template-preview-pane.js';
import {
  ntModuleBadgeClass,
  ntTriggerBadgeClass,
  ntTypeBadgeClass,
} from '../nt-badge-colors.js';
import { ntBackLinkClass, ntFormSectionClass } from '../styles/nt-styles.js';

export function NotificationTemplatePreviewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const params = useParams({ strict: false });
  const templateId =
    typeof params.templateId === 'string' ? params.templateId : undefined;

  const detailsQuery = useTemplateDetails(templateId);
  const data = detailsQuery.data;
  const typeCode = data?.type.code ?? data?.type.name ?? '';

  if (detailsQuery.isLoading) {
    return (
      <div className="flex min-h-[16rem] items-center justify-center py-16">
        <Spinner size="lg" aria-label={t('common:loading')} />
      </div>
    );
  }

  if (detailsQuery.isError || !data) {
    return (
      <div className="clm-page-panel space-y-4 p-4 sm:p-6">
        <Link to="/notification-templates" className={ntBackLinkClass}>
          <ArrowLeftIcon className="h-4 w-4" />
          {t('notificationTemplates:backToList')}
        </Link>
        <p className="text-danger text-sm">
          {t('notificationTemplates:loadFailed')}
        </p>
      </div>
    );
  }

  return (
    <div className="clm-page-panel w-full min-w-0 space-y-6 p-3 sm:p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <Link to="/notification-templates" className={ntBackLinkClass}>
            <ArrowLeftIcon className="h-4 w-4" />
            {t('notificationTemplates:backToList')}
          </Link>
          <h1 className="truncate text-lg font-semibold tracking-tight sm:text-xl">
            {data.name}
          </h1>
          <div className="flex min-w-0 flex-wrap gap-1.5">
            {data.type.module?.name ? (
              <Badge
                variant="outline"
                className={cn(
                  'min-w-0 max-w-full truncate text-[10px]',
                  ntModuleBadgeClass(data.type.module.name),
                )}
                title={data.type.module.name}
              >
                <span className="block truncate">{data.type.module.name}</span>
              </Badge>
            ) : null}
            <Badge
              variant="outline"
              className={cn(
                'min-w-0 max-w-full truncate text-[10px]',
                ntTypeBadgeClass(typeCode),
              )}
              title={data.type.name}
            >
              <span className="block truncate">{data.type.name}</span>
            </Badge>
            <Badge
              variant="outline"
              className={cn(
                'min-w-0 max-w-full truncate text-[10px]',
                ntTriggerBadgeClass(data.triggerType),
              )}
              title={data.triggerType}
            >
              <span className="block truncate">{data.triggerType}</span>
            </Badge>
          </div>
        </div>
        <PermissionGate permission={NT_ACTION_PERMISSIONS.editTemplate}>
          <Button
            variant="primary"
            size="sm"
            className="w-full cursor-pointer sm:w-auto"
            onPress={() =>
              void navigate({
                to: '/notification-templates/$templateId/edit',
                params: { templateId: data.id },
              })
            }
          >
            <PencilSquareIcon className="me-1.5 h-4 w-4" />
            {t('notificationTemplates:editTemplate')}
          </Button>
        </PermissionGate>
      </div>

      <section className={cn(ntFormSectionClass, 'h-full overflow-y-auto scrollbar-none !rounded-lg')}>
        <TemplatePreviewPane
          subject={data.subject}
          messageHtml={data.message}
        />
      </section>
    </div>
  );
}
