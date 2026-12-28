/** Required config keys for hasDefaultConfig types (mirrors client CONNECTOR_CONFIG_FIELDS). */
export const REQUIRED_CONFIG_BY_CODE: Record<string, string[]> = {
  docuseal: [
    'baseUrl',
    'apiKey',
    'templateId',
    'signingHost',
    'webhookSecret',
  ],
  docusign: [
    'basePath',
    'integrationKey',
    'userId',
    'accountId',
    'rsaPrivateKey',
    'webhookHmacKey',
  ],
};

export function missingRequiredConfigKeys(
  code: string,
  config: Record<string, unknown>,
): string[] {
  const required = REQUIRED_CONFIG_BY_CODE[code] ?? [];
  return required.filter((key) => {
    const v = config[key];
    return v == null || String(v).trim() === '';
  });
}
