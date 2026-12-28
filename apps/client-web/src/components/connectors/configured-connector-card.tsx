import { Button } from '@heroui/react';
import { Cog6ToothIcon, TrashIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import {
  CONNECTOR_ACTION_PERMISSIONS,
  PermissionGate,
} from '../../lib/permissions/index.js';
import { cn } from '../../features/form-builder/lib/utils.js';
import type { ConnectorListItem } from '../../features/connectors/api/types.js';
import {
  ConnectorCardActions,
  ConnectorCardBody,
  ConnectorCardShell,
  ConnectorIconWell,
} from './connector-card-shell.js';
import {
  CONNECTOR_TYPE_ICONS,
  configSummary,
} from './lib/connector-config-fields.js';
import { connectorBtn, connectorStyles } from './lib/connector-styles.js';
import { offerMetaForType } from './lib/marketplace-catalog.js';

type Props = {
  connector: ConnectorListItem;
  categoryLabel: string;
  typeLabel: string;
  onManage: (connector: ConnectorListItem) => void;
  onDelete: (connector: ConnectorListItem) => void;
};

export function ConfiguredConnectorCard({
  connector,
  categoryLabel,
  typeLabel,
  onManage,
  onDelete,
}: Props) {
  const { t } = useTranslation();
  const meta = offerMetaForType(connector.connectorType);
  const Icon = CONNECTOR_TYPE_ICONS[connector.connectorType];
  const summary = configSummary(connector.connectorType, connector.config);

  return (
    <ConnectorCardShell>
      <ConnectorCardBody>
        <div className="flex items-start gap-3">
          <ConnectorIconWell>
            <Icon className={cn('h-5 w-5', meta.accentClass)} aria-hidden />
          </ConnectorIconWell>
          <div className="min-w-0 flex-1 space-y-1">
            <p className={connectorStyles.category}>
              {categoryLabel} · {typeLabel}
            </p>
            <h3 className={connectorStyles.title}>{connector.name}</h3>
            <p className={connectorStyles.meta}>
              <span
                className={cn(
                  'me-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle',
                  connector.isActive ? 'bg-emerald-500' : 'bg-brand-border',
                )}
              />
              {connector.isActive
                ? t('connectors:activeBadge')
                : t('connectors:inactiveBadge')}
              {connector.isDefault ? ` · ${t('connectors:defaultBadge')}` : ''}
            </p>
          </div>
        </div>

        <div className={connectorStyles.inset}>
          <p className={connectorStyles.category}>
            {t('connectors:connectionLabel')}
          </p>
          <p
            className="text-brand-ink/80 mt-0.5 truncate font-mono text-xs"
            title={summary}
          >
            {summary}
          </p>
        </div>
      </ConnectorCardBody>

      <ConnectorCardActions>
        <PermissionGate permission={CONNECTOR_ACTION_PERMISSIONS.edit}>
          <Button
            variant="secondary"
            size="sm"
            className={cn(connectorBtn.inlineSecondary, 'w-auto shrink-0')}
            onPress={() => onManage(connector)}
          >
            <Cog6ToothIcon className="me-1.5 h-4 w-4 shrink-0" />
            {t('connectors:marketplace.manage')}
          </Button>
        </PermissionGate>
        <PermissionGate permission={CONNECTOR_ACTION_PERMISSIONS.delete}>
          <Button
            variant="ghost"
            size="sm"
            isIconOnly
            className="text-brand-muted shrink-0 cursor-pointer"
            aria-label={t('connectors:deleteConnector')}
            onPress={() => onDelete(connector)}
          >
            <TrashIcon className="h-4 w-4" />
          </Button>
        </PermissionGate>
      </ConnectorCardActions>
    </ConnectorCardShell>
  );
}
