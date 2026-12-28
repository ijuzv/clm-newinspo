/** E-sign helpers — catalog types come from public."connectorTypes". */
export const ESIGN_CATEGORY = 'esign';
export const ESIGN_TYPES = ['docuseal', 'docusign'] as const;

export function isEsignConnectorType(type: string): boolean {
  return (ESIGN_TYPES as readonly string[]).includes(type);
}

const CATEGORY_META: Record<
  string,
  { label: string; description: string }
> = {
  notification: {
    label: 'Notification',
    description: 'Email, Teams, Slack, Google Chat, SMS, webhooks, and push.',
  },
  sap: {
    label: 'SAP',
    description: 'Connect to SAP S/4HANA or SAP BTP integrations.',
  },
  oracle_fusion: {
    label: 'Oracle Fusion',
    description: 'Oracle Fusion Cloud ERP and HCM integrations.',
  },
  intra: {
    label: 'Intra',
    description: 'Internal enterprise messaging and workflow bus.',
  },
  esign: {
    label: 'E-sign',
    description: 'Electronic signature providers (DocuSeal, DocuSign).',
  },
};

export function categoryMeta(code: string) {
  return (
    CATEGORY_META[code] ?? {
      label: code,
      description: '',
    }
  );
}
