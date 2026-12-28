import { Dialog, Input } from '../../../components/ui/index.js';

export type CredentialField = {
  key: string;
  label: string;
  secret?: boolean;
  required?: boolean;
};

export const CREDENTIAL_FIELDS: Record<string, CredentialField[]> = {
  docuseal: [
    { key: 'baseUrl', label: 'Base URL', required: true },
    { key: 'apiKey', label: 'API key', secret: true, required: true },
    { key: 'templateId', label: 'Template ID', required: true },
    { key: 'signingHost', label: 'Signing host', required: true },
    { key: 'webhookSecret', label: 'Webhook secret', secret: true, required: true },
  ],
  docusign: [
    { key: 'basePath', label: 'Base path', required: true },
    { key: 'oauthBasePath', label: 'OAuth base path' },
    { key: 'integrationKey', label: 'Integration key', required: true },
    { key: 'userId', label: 'User ID', required: true },
    { key: 'accountId', label: 'Account ID', required: true },
    { key: 'rsaPrivateKey', label: 'RSA private key', secret: true, required: true },
    { key: 'webhookHmacKey', label: 'Webhook HMAC key', secret: true, required: true },
    { key: 'connectConfigurationId', label: 'Connect configuration ID' },
  ],
};

export const DEFAULT_CREDENTIALS: Record<string, Record<string, string>> = {
  docuseal: {
    baseUrl: 'https://api.docuseal.com',
    signingHost: 'https://docuseal.com',
  },
  docusign: {
    basePath: 'https://demo.docusign.net/restapi',
    oauthBasePath: 'account-d.docusign.com',
  },
};

export function requiredCredentialsFilled(
  fields: CredentialField[],
  draft: Record<string, string>,
): boolean {
  return fields
    .filter((f) => f.required)
    .every((f) => String(draft[f.key] ?? '').trim().length > 0);
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  fields: CredentialField[];
  draft: Record<string, string>;
  onChange: (key: string, value: string) => void;
  confirmLabel: string;
  confirming?: boolean;
  confirmDisabled?: boolean;
  onConfirm: () => void;
};

export function ConnectorCredentialsDialog({
  open,
  onOpenChange,
  title,
  fields,
  draft,
  onChange,
  confirmLabel,
  confirming,
  confirmDisabled,
  onConfirm,
}: Props) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description="Connection settings"
      confirmLabel={confirmLabel}
      cancelLabel="Cancel"
      confirming={confirming}
      confirmDisabled={confirmDisabled}
      onConfirm={onConfirm}
      size="lg"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((field) => (
          <div key={field.key} className="grid gap-1">
            <label className="text-xs font-medium text-[var(--ui-fg-muted)]">
              {field.label}
              {field.required ? (
                <span className="text-red-600" aria-hidden>
                  {' '}
                  *
                </span>
              ) : null}
            </label>
            <Input
              type={field.secret ? 'password' : 'text'}
              value={draft[field.key] ?? ''}
              onChange={(v) => onChange(field.key, v)}
              aria-label={field.label}
            />
          </div>
        ))}
      </div>
    </Dialog>
  );
}
