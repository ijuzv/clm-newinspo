import { Button, Modal, useOverlayState } from '@heroui/react';
import { useEffect, useState } from 'react';
import { useTranslation } from '@clm/language';
import { cn } from '../../features/form-builder/lib/utils.js';
import type {
  ConnectorCategory,
  ConnectorListItem,
  ConnectorType,
  CreateConnectorBody,
  UpdateConnectorBody,
} from '../../features/connectors/api/types.js';
import { connectorsApi } from '../../features/connectors/api/connectors-api.js';
import {
  toastError,
  toastSuccess,
} from '../../features/user-management/components/shared/toast-feedback.js';
import { CONNECTOR_CONFIG_FIELDS } from './lib/connector-config-fields.js';
import {
  buildConnectorName,
  connectorBtn,
  connectorStyles,
} from './lib/connector-styles.js';
import {
  ConnectorForm,
  connectorToFormValues,
  emptyConnectorForm,
  type ConnectorFormValues,
} from './connector-form.js';

type Props = {
  connector: ConnectorListItem | null;
  categories: Array<{ code: ConnectorCategory; label: string }>;
  defaultCategory?: ConnectorCategory;
  defaultConnectorType?: ConnectorType;
  typeLabel?: string;
  categoryLabel?: string;
  configuredCountForType?: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (body: CreateConnectorBody) => void;
  onUpdate: (id: string, body: UpdateConnectorBody) => void;
  onSaved: () => void;
};

export function ConnectorFormModal({
  connector,
  categories,
  defaultCategory = 'notification',
  defaultConnectorType,
  typeLabel,
  categoryLabel,
  configuredCountForType = 0,
  open,
  onOpenChange,
  onCreate,
  onUpdate,
  onSaved,
}: Props) {
  const { t } = useTranslation();
  const isEdit = Boolean(connector);
  const [values, setValues] = useState<ConnectorFormValues>(
    emptyConnectorForm(defaultCategory),
  );
  const [configErrors, setConfigErrors] = useState<
    Partial<Record<string, string>>
  >({});
  const [saving, setSaving] = useState(false);

  const state = useOverlayState({ isOpen: open, onOpenChange });

  useEffect(() => {
    if (!open) return;
    setValues(
      connector
        ? connectorToFormValues(connector)
        : emptyConnectorForm(defaultCategory, defaultConnectorType),
    );
    setConfigErrors({});
  }, [connector, defaultCategory, defaultConnectorType, open]);

  const validate = (): boolean => {
    if (values.category === 'esign' && values.useHostedCredentials) {
      setConfigErrors({});
      return true;
    }
    const nextConfigErrors: typeof configErrors = {};
    for (const field of CONNECTOR_CONFIG_FIELDS[values.connectorType] ?? []) {
      if (!field.required) continue;
      const val = values.config[field.key]?.trim();
      const alreadySet =
        isEdit &&
        Boolean(
          connector?.config?.[`${field.key}Set`] ||
            (field.type === 'password' &&
              connector?.config?.[field.key] != null),
        );
      if ((!val || val === '••••••••') && !alreadySet) {
        nextConfigErrors[field.key] = t('connectors:form.fieldRequired');
      }
    }
    setConfigErrors(nextConfigErrors);
    return Object.keys(nextConfigErrors).length === 0;
  };

  const handleSave = () => {
    if (!validate()) return;

    const resolvedName = isEdit
      ? values.name.trim() || connector!.name
      : buildConnectorName(
          typeLabel ?? values.connectorType,
          configuredCountForType,
        );

    const body: CreateConnectorBody = {
      name: resolvedName,
      category: values.category,
      connectorType: values.connectorType,
      config: values.config,
      isDefault: values.category === 'esign' ? false : values.isDefault,
      active: values.active,
      useHostedCredentials:
        values.category === 'esign' ? values.useHostedCredentials : false,
    };

    setSaving(true);
    void (async () => {
      try {
        if (values.category === 'esign') {
          await connectorsApi.testEsign({
            connectorType: values.connectorType,
            useHostedCredentials: values.useHostedCredentials,
            config: values.config,
            connectorId: isEdit ? connector?.id : undefined,
          });
          toastSuccess(
            values.connectorType === 'docusign'
              ? t('connectors:form.testOkDocusign')
              : t('connectors:form.testOkDocuseal'),
          );
          const { count } = await connectorsApi.inFlightCount();
          if (count > 0) {
            const ok = window.confirm(
              t('connectors:form.migrateConfirm', { count }),
            );
            if (!ok) return;
          }
        }
        if (isEdit && connector) {
          onUpdate(connector.id, body);
        } else {
          onCreate(body);
        }
        onSaved();
        onOpenChange(false);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : t('connectors:form.testFailed');
        toastError(message || t('connectors:form.testFailed'));
        setConfigErrors({ apiKey: message });
      } finally {
        setSaving(false);
      }
    })();
  };

  const heading = isEdit
    ? t('connectors:editHeading')
    : typeLabel
      ? t('connectors:form.configureType', { type: typeLabel })
      : t('connectors:createHeading');

  return (
    <Modal state={state}>
      <Modal.Backdrop className="bg-black/20 backdrop-blur-sm">
        <Modal.Container size="lg">
          <Modal.Dialog
            className={cn(
              'flex max-h-[90vh] max-w-lg flex-col overflow-hidden shadow-2xl',
              connectorStyles.modal,
            )}
          >
            <Modal.Header className="border-brand-border/50 shrink-0 border-b">
              <Modal.Heading className="text-base font-semibold">
                {heading}
              </Modal.Heading>
            </Modal.Header>
            <Modal.Body className="clm-scroll-hidden min-h-0 flex-1 overflow-y-auto p-5">
              <ConnectorForm
                categories={categories}
                types={[]}
                values={values}
                onChange={setValues}
                configErrors={configErrors}
                disabled={saving}
                isCreate={!isEdit}
                typeLabel={typeLabel}
                categoryLabel={categoryLabel}
                webhookListenerUrl={connector?.webhookListenerUrl}
              />
            </Modal.Body>
            <Modal.Footer className="border-brand-border/50 flex shrink-0 flex-col-reverse gap-2 border-t bg-clm-surface px-5 py-3 sm:flex-row sm:justify-end">
              <Button
                variant="secondary"
                size="sm"
                className={cn(connectorBtn.inlineSecondary, 'w-full sm:w-auto')}
                onPress={() => onOpenChange(false)}
                isDisabled={saving}
              >
                {t('connectors:cancel')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                className={cn(connectorBtn.inlinePrimary, 'w-full sm:w-auto')}
                onPress={handleSave}
                isDisabled={saving}
              >
                {isEdit
                  ? t('connectors:save')
                  : t('connectors:marketplace.get')}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}
