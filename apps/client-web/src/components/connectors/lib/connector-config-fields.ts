import type { ComponentType, SVGProps } from 'react';
import {
  ArrowsRightLeftIcon,
  BellAlertIcon,
  BuildingLibraryIcon,
  ChatBubbleLeftRightIcon,
  CircleStackIcon,
  DevicePhoneMobileIcon,
  EnvelopeIcon,
  GlobeAltIcon,
  PencilSquareIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline';
import type {
  ConnectorCategory,
  ConnectorType,
} from '../../../features/connectors/api/types.js';

export type ConfigField = {
  key: string;
  labelKey: string;
  placeholderKey?: string;
  type?: 'text' | 'url' | 'password' | 'textarea' | 'select';
  required?: boolean;
  options?: Array<{ value: string; labelKey: string }>;
};

export const CONNECTOR_TYPE_ICONS: Record<
  ConnectorType,
  ComponentType<SVGProps<SVGSVGElement>>
> = {
  email: EnvelopeIcon,
  teams: UserGroupIcon,
  slack: ChatBubbleLeftRightIcon,
  google_chat: ChatBubbleLeftRightIcon,
  sms: DevicePhoneMobileIcon,
  webhook: GlobeAltIcon,
  push: BellAlertIcon,
  sap: BuildingLibraryIcon,
  oracle_fusion: CircleStackIcon,
  intra: ArrowsRightLeftIcon,
  docuseal: PencilSquareIcon,
  docusign: PencilSquareIcon,
};

export const CONNECTOR_CONFIG_FIELDS: Record<ConnectorType, ConfigField[]> = {
  email: [
    {
      key: 'fromEmail',
      labelKey: 'form.fromEmail',
      placeholderKey: 'form.fromEmailPlaceholder',
      type: 'text',
      required: true,
    },
    {
      key: 'replyTo',
      labelKey: 'form.replyTo',
      placeholderKey: 'form.replyToPlaceholder',
      type: 'text',
    },
    {
      key: 'provider',
      labelKey: 'form.emailProvider',
      type: 'select',
      options: [
        { value: 'ses', labelKey: 'form.providerSes' },
        { value: 'smtp', labelKey: 'form.providerSmtp' },
      ],
    },
    { key: 'smtpHost', labelKey: 'form.smtpHost', type: 'text' },
    { key: 'smtpPort', labelKey: 'form.smtpPort', type: 'text' },
    { key: 'smtpUser', labelKey: 'form.smtpUser', type: 'text' },
    { key: 'smtpPassword', labelKey: 'form.smtpPassword', type: 'password' },
  ],
  teams: [
    {
      key: 'webhookUrl',
      labelKey: 'form.webhookUrl',
      placeholderKey: 'form.teamsWebhookPlaceholder',
      type: 'password',
      required: true,
    },
  ],
  slack: [
    {
      key: 'webhookUrl',
      labelKey: 'form.webhookUrl',
      placeholderKey: 'form.slackWebhookPlaceholder',
      type: 'password',
      required: true,
    },
    {
      key: 'defaultChannel',
      labelKey: 'form.slackChannel',
      placeholderKey: 'form.slackChannelPlaceholder',
      type: 'text',
    },
  ],
  google_chat: [
    {
      key: 'webhookUrl',
      labelKey: 'form.webhookUrl',
      placeholderKey: 'form.gchatWebhookPlaceholder',
      type: 'password',
      required: true,
    },
  ],
  sms: [
    {
      key: 'provider',
      labelKey: 'form.smsProvider',
      type: 'select',
      options: [
        { value: 'twilio', labelKey: 'form.providerTwilio' },
        { value: 'console', labelKey: 'form.providerConsole' },
      ],
    },
    {
      key: 'fromNumber',
      labelKey: 'form.fromNumber',
      placeholderKey: 'form.fromNumberPlaceholder',
      type: 'text',
    },
    { key: 'apiKey', labelKey: 'form.apiKey', type: 'password' },
  ],
  webhook: [
    {
      key: 'url',
      labelKey: 'form.webhookEndpoint',
      placeholderKey: 'form.webhookEndpointPlaceholder',
      type: 'password',
      required: true,
    },
    {
      key: 'method',
      labelKey: 'form.httpMethod',
      type: 'select',
      options: [
        { value: 'POST', labelKey: 'form.methodPost' },
        { value: 'PUT', labelKey: 'form.methodPut' },
      ],
    },
    { key: 'authHeader', labelKey: 'form.authHeader', type: 'password' },
  ],
  push: [
    {
      key: 'provider',
      labelKey: 'form.pushProvider',
      type: 'select',
      options: [
        { value: 'fcm', labelKey: 'form.providerFcm' },
        { value: 'noop', labelKey: 'form.providerNoop' },
      ],
    },
  ],
  sap: [
    {
      key: 'baseUrl',
      labelKey: 'form.baseUrl',
      placeholderKey: 'form.sapBaseUrlPlaceholder',
      type: 'text',
      required: true,
    },
    { key: 'clientId', labelKey: 'form.clientId', type: 'text' },
    { key: 'clientSecret', labelKey: 'form.clientSecret', type: 'password' },
    {
      key: 'systemId',
      labelKey: 'form.systemId',
      placeholderKey: 'form.systemIdPlaceholder',
      type: 'text',
    },
  ],
  oracle_fusion: [
    {
      key: 'baseUrl',
      labelKey: 'form.baseUrl',
      placeholderKey: 'form.fusionBaseUrlPlaceholder',
      type: 'text',
      required: true,
    },
    { key: 'username', labelKey: 'form.username', type: 'text' },
    { key: 'password', labelKey: 'form.password', type: 'password' },
    { key: 'integrationId', labelKey: 'form.integrationId', type: 'text' },
  ],
  intra: [
    {
      key: 'baseUrl',
      labelKey: 'form.baseUrl',
      placeholderKey: 'form.intraBaseUrlPlaceholder',
      type: 'text',
      required: true,
    },
    { key: 'tenantId', labelKey: 'form.tenantId', type: 'text' },
    { key: 'apiKey', labelKey: 'form.apiKey', type: 'password' },
  ],
  docuseal: [
    {
      key: 'baseUrl',
      labelKey: 'form.docusealBaseUrl',
      placeholderKey: 'form.docusealBaseUrlPlaceholder',
      type: 'url',
      required: true,
    },
    { key: 'apiKey', labelKey: 'form.apiKey', type: 'password', required: true },
    {
      key: 'templateId',
      labelKey: 'form.docusealTemplateId',
      placeholderKey: 'form.docusealTemplateIdPlaceholder',
      type: 'text',
      required: true,
    },
    {
      key: 'signingHost',
      labelKey: 'form.signingHost',
      placeholderKey: 'form.signingHostPlaceholder',
      type: 'url',
      required: true,
    },
    {
      key: 'webhookSecret',
      labelKey: 'form.webhookSecret',
      type: 'password',
      required: true,
    },
  ],
  docusign: [
    {
      key: 'basePath',
      labelKey: 'form.docusignBasePath',
      placeholderKey: 'form.docusignBasePathPlaceholder',
      type: 'url',
      required: true,
    },
    {
      key: 'oauthBasePath',
      labelKey: 'form.docusignOauthBasePath',
      placeholderKey: 'form.docusignOauthPlaceholder',
      type: 'text',
    },
    {
      key: 'integrationKey',
      labelKey: 'form.integrationKey',
      type: 'text',
      required: true,
    },
    {
      key: 'userId',
      labelKey: 'form.docusignUserId',
      type: 'text',
      required: true,
    },
    {
      key: 'accountId',
      labelKey: 'form.docusignAccountId',
      type: 'text',
      required: true,
    },
    {
      key: 'rsaPrivateKey',
      labelKey: 'form.rsaPrivateKey',
      type: 'textarea',
      required: true,
    },
    {
      key: 'webhookHmacKey',
      labelKey: 'form.webhookHmacKey',
      type: 'password',
      required: true,
    },
    {
      key: 'connectConfigurationId',
      labelKey: 'form.connectConfigurationId',
      type: 'text',
    },
  ],
};

export function defaultConfigForType(
  type: ConnectorType,
): Record<string, string> {
  switch (type) {
    case 'email':
      return { provider: 'ses' };
    case 'sms':
      return { provider: 'twilio' };
    case 'webhook':
      return { method: 'POST' };
    case 'push':
      return { provider: 'fcm' };
    case 'docuseal':
      return {
        baseUrl: 'https://api.docuseal.com',
        signingHost: 'https://docuseal.com',
      };
    case 'docusign':
      return {
        basePath: 'https://demo.docusign.net/restapi',
        oauthBasePath: 'account-d.docusign.com',
      };
    default:
      return {};
  }
}

export function defaultTypeForCategory(
  category: ConnectorCategory,
): ConnectorType {
  switch (category) {
    case 'notification':
      return 'email';
    case 'sap':
      return 'sap';
    case 'oracle_fusion':
      return 'oracle_fusion';
    case 'intra':
      return 'intra';
    case 'esign':
      return 'docuseal';
  }
}

export function configSummary(
  type: ConnectorType,
  config: Record<string, unknown>,
): string {
  switch (type) {
    case 'email':
      return String(config.fromEmail ?? '—');
    case 'teams':
    case 'slack':
    case 'google_chat':
      return config.webhookUrlSet || config.webhookUrl
        ? 'Webhook configured'
        : 'Not configured';
    case 'sms':
      return String(config.fromNumber ?? config.provider ?? '—');
    case 'webhook':
      return config.urlSet || config.url
        ? 'Endpoint configured'
        : 'Not configured';
    case 'push':
      return String(config.provider ?? '—');
    case 'sap':
    case 'oracle_fusion':
    case 'intra':
      return String(config.baseUrl ?? '—');
    case 'docuseal':
      return String(config.baseUrl ?? config.signingHost ?? '—');
    case 'docusign':
      return String(config.basePath ?? '—');
    default:
      return '—';
  }
}
