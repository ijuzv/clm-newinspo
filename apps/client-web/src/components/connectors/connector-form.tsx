import { Input, Label } from '@heroui/react';
import { useTranslation } from '@clm/language';
import { cn } from '../../features/form-builder/lib/utils.js';
import { Switch } from '../../features/form-builder/ui/switch.js';
import { UmSelect } from '../../features/user-management/components/shared/um-select.js';
import { RequiredLabel } from '../../features/user-management/components/shared/field-label.js';
import {
  ntFieldErrorClass,
  ntInputClass,
  ntInputErrorClass,
} from '../../features/notification-templates/styles/nt-styles.js';
import type {
  ConnectorCategory,
  ConnectorType,
} from '../../features/connectors/api/types.js';
import {
  CONNECTOR_CONFIG_FIELDS,
  CONNECTOR_TYPE_ICONS,
  defaultConfigForType,
  defaultTypeForCategory,
} from './lib/connector-config-fields.js';
import { connectorStyles } from './lib/connector-styles.js';
import { offerMetaForType } from './lib/marketplace-catalog.js';

export type ConnectorFormValues = {
  name: string;
  category: ConnectorCategory;
  connectorType: ConnectorType;
  description: string;
  config: Record<string, string>;
  isDefault: boolean;
  active: boolean;
  useHostedCredentials: boolean;
};

type Props = {
  categories: Array<{ code: ConnectorCategory; label: string }>;
  types: Array<{ code: ConnectorType; label: string }>;
  values: ConnectorFormValues;
  onChange: (values: ConnectorFormValues) => void;
  configErrors?: Partial<Record<string, string>>;
  disabled?: boolean;
  isCreate?: boolean;
  typeLabel?: string;
  categoryLabel?: string;
  webhookListenerUrl?: string | null;
};

export function ConnectorForm({
  values,
  onChange,
  configErrors,
  disabled,
  isCreate,
  typeLabel,
  categoryLabel,
  webhookListenerUrl,
}: Props) {
  const { t } = useTranslation();
  const meta = offerMetaForType(values.connectorType);
  const Icon = CONNECTOR_TYPE_ICONS[values.connectorType];
  const inputClass = cn(ntInputClass, connectorStyles.input);

  const patch = (partial: Partial<ConnectorFormValues>) => {
    onChange({ ...values, ...partial });
  };

  const patchConfig = (key: string, value: string) => {
    onChange({ ...values, config: { ...values.config, [key]: value } });
  };

  const fields = CONNECTOR_CONFIG_FIELDS[values.connectorType] ?? [];

  return (
    <div className="grid gap-4">
      {isCreate && typeLabel ? (
        <div className={cn('flex items-center gap-3', connectorStyles.panel)}>
          <div className={connectorStyles.iconWell}>
            <Icon className={cn('h-6 w-6', meta.accentClass)} aria-hidden />
          </div>
          <div className="min-w-0">
            <p className={connectorStyles.category}>{categoryLabel}</p>
            <p className={connectorStyles.title}>{typeLabel}</p>
            <p className={cn(connectorStyles.meta, 'mt-0.5')}>
              {t('connectors:form.autoNameHint')}
            </p>
          </div>
        </div>
      ) : null}

      {!isCreate ? (
        <div className="grid gap-1.5">
          <Label className="text-sm">{t('connectors:form.displayName')}</Label>
          <Input
            value={values.name}
            onChange={(e) => patch({ name: e.target.value })}
            disabled={disabled}
            className={inputClass}
            placeholder={t('connectors:form.displayNamePlaceholder')}
          />
        </div>
      ) : null}

      <div className={cn('p-3', connectorStyles.panel)}>
        <p className="text-brand-ink/70 mb-3 text-sm font-medium">
          {t('connectors:form.connectionSettings')}
        </p>
        <div className="grid gap-3">
          {fields.map((field) => {
            if (
              values.category === 'esign' &&
              values.useHostedCredentials
            ) {
              return null;
            }
            const label = t(`connectors:${field.labelKey}`);
            const placeholder = field.placeholderKey
              ? t(`connectors:${field.placeholderKey}`)
              : undefined;

            if (field.type === 'select' && field.options) {
              return (
                <div key={field.key} className="grid gap-1.5">
                  <Label className="text-sm">{label}</Label>
                  <UmSelect
                    value={
                      values.config[field.key] ?? field.options[0]?.value ?? ''
                    }
                    onChange={(v) => patchConfig(field.key, v)}
                    options={field.options.map((opt) => ({
                      id: opt.value,
                      label: t(`connectors:${opt.labelKey}`),
                    }))}
                    disabled={disabled}
                    popoverLayer="modal"
                    aria-label={label}
                  />
                </div>
              );
            }

            return (
              <div key={field.key} className="grid gap-1.5">
                {field.required ? (
                  <RequiredLabel>{label}</RequiredLabel>
                ) : (
                  <Label className="text-sm">{label}</Label>
                )}
                {field.type === 'textarea' ? (
                  <textarea
                    value={values.config[field.key] ?? ''}
                    onChange={(e) => patchConfig(field.key, e.target.value)}
                    disabled={disabled}
                    rows={8}
                    spellCheck={false}
                    autoComplete="off"
                    placeholder={placeholder}
                    className={
                      configErrors?.[field.key]
                        ? `${ntInputErrorClass} min-h-32 w-full font-mono text-xs`
                        : `${inputClass} min-h-32 w-full font-mono text-xs`
                    }
                  />
                ) : (
                  <Input
                    type={field.type === 'password' ? 'password' : 'text'}
                    value={values.config[field.key] ?? ''}
                    onChange={(e) => patchConfig(field.key, e.target.value)}
                    disabled={disabled}
                    className={
                      configErrors?.[field.key]
                        ? ntInputErrorClass
                        : inputClass
                    }
                    placeholder={placeholder}
                  />
                )}
                {configErrors?.[field.key] ? (
                  <p className={ntFieldErrorClass}>{configErrors[field.key]}</p>
                ) : null}
              </div>
            );
          })}
          {webhookListenerUrl ? (
            <div className="grid gap-1.5">
              <Label className="text-sm">
                {t('connectors:form.webhookListenerUrl')}
              </Label>
              <Input
                readOnly
                value={webhookListenerUrl}
                className={inputClass}
              />
              <p className={cn(connectorStyles.meta)}>
                {t('connectors:form.webhookListenerHint')}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <div
        className={cn(
          'flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between',
          connectorStyles.inset,
        )}
      >
        {values.category === 'esign' ? (
          <label className="text-brand-ink/70 flex items-center gap-2 text-sm">
            <Switch
              checked={values.useHostedCredentials}
              onCheckedChange={(checked) =>
                patch({ useHostedCredentials: checked })
              }
              disabled={disabled}
            />
            {t('connectors:form.useHostedCredentials')}
          </label>
        ) : (
          <label className="text-brand-ink/70 flex items-center gap-2 text-sm">
            <Switch
              checked={values.isDefault}
              onCheckedChange={(checked) => patch({ isDefault: checked })}
              disabled={disabled}
            />
            {t('connectors:form.isDefault')}
          </label>
        )}
        <label className="text-brand-ink/70 flex items-center gap-2 text-sm">
          <Switch
            checked={values.active}
            onCheckedChange={(checked) => patch({ active: checked })}
            disabled={disabled}
          />
          {t('connectors:form.active')}
        </label>
      </div>
    </div>
  );
}

export function emptyConnectorForm(
  category: ConnectorCategory = 'notification',
  connectorType?: ConnectorType,
): ConnectorFormValues {
  const type = connectorType ?? defaultTypeForCategory(category);
  return {
    name: '',
    category,
    connectorType: type,
    description: '',
    config: defaultConfigForType(type),
    isDefault: false,
    active: true,
    useHostedCredentials: false,
  };
}

export function connectorToFormValues(connector: {
  name: string;
  category: ConnectorCategory;
  connectorType: ConnectorType;
  description: string | null;
  config: Record<string, unknown>;
  isDefault: boolean;
  isActive: boolean;
  useHostedCredentials?: boolean;
}): ConnectorFormValues {
  const config: Record<string, string> = {};
  for (const [key, value] of Object.entries(connector.config)) {
    if (key.endsWith('Set')) continue;
    if (typeof value === 'string') config[key] = value;
  }
  return {
    name: connector.name,
    category: connector.category,
    connectorType: connector.connectorType,
    description: connector.description ?? '',
    config: { ...defaultConfigForType(connector.connectorType), ...config },
    isDefault: connector.isDefault,
    active: connector.isActive,
    useHostedCredentials: !!connector.useHostedCredentials,
  };
}
