import { Button } from '@heroui/react';
import { CheckCircleIcon } from '@heroicons/react/24/solid';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { useTranslation } from '@clm/language';
import { cn } from '../../features/form-builder/lib/utils.js';
import type {
  ConnectorType,
  ConnectorTypeMeta,
} from '../../features/connectors/api/types.js';
import {
  ConnectorCardActions,
  ConnectorCardBody,
  ConnectorCardShell,
  ConnectorIconWell,
} from './connector-card-shell.js';
import { CONNECTOR_TYPE_ICONS } from './lib/connector-config-fields.js';
import { connectorBtn, connectorStyles } from './lib/connector-styles.js';
import { offerMetaForType } from './lib/marketplace-catalog.js';

type Props = {
  offer: ConnectorTypeMeta;
  categoryLabel: string;
  configuredCount: number;
  onConfigure: (type: ConnectorType) => void;
};

export function MarketplaceOfferCard({
  offer,
  categoryLabel,
  configuredCount,
  onConfigure,
}: Props) {
  const { t } = useTranslation();
  const meta = offerMetaForType(offer.code);
  const Icon = CONNECTOR_TYPE_ICONS[offer.code];
  const isConfigured = configuredCount > 0;

  const features = Array.from({ length: meta.featureCount }, (_, i) =>
    t(`connectors:offers.${offer.code}.features.${i}`),
  ).filter(Boolean);

  return (
    <ConnectorCardShell>
      <ConnectorCardBody>
        <div className="flex items-start gap-3">
          <ConnectorIconWell>
            <Icon className={cn('h-5 w-5', meta.accentClass)} aria-hidden />
          </ConnectorIconWell>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className={connectorStyles.category}>
                  {t(`connectors:${meta.publisherKey}`)} · {categoryLabel}
                </p>
                <h3 className={connectorStyles.title}>{offer.label}</h3>
              </div>
              {isConfigured ? (
                <span
                  className={cn(
                    connectorStyles.badge,
                    'max-w-[45%] shrink-0 truncate',
                  )}
                >
                  <CheckCircleIcon
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden
                  />
                  {configuredCount > 1
                    ? configuredCount
                    : t('connectors:marketplace.configured')}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <p className={cn(connectorStyles.description, 'line-clamp-3')}>
          {t(`connectors:offers.${offer.code}.description`, {
            defaultValue: offer.description,
          })}
        </p>

        {features.length > 0 ? (
          <ul className="text-brand-muted space-y-1.5 text-xs">
            {features.slice(0, 2).map((feature) => (
              <li key={feature} className="flex items-start gap-2">
                <span className="text-primary mt-0.5 shrink-0">✓</span>
                <span className="line-clamp-2">{feature}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </ConnectorCardBody>

      <ConnectorCardActions>
        <Button
          variant={isConfigured ? 'secondary' : 'primary'}
          size="sm"
          className={cn(
            isConfigured
              ? connectorBtn.inlineSecondary
              : connectorBtn.inlinePrimary,
            'w-auto shrink-0',
          )}
          onPress={() => onConfigure(offer.code)}
        >
          {isConfigured
            ? t('connectors:marketplace.configureAnother')
            : t('connectors:marketplace.get')}
          <ArrowRightIcon className="ms-1.5 h-4 w-4 shrink-0" aria-hidden />
        </Button>
      </ConnectorCardActions>
    </ConnectorCardShell>
  );
}
