export type ConnectorCategory =
  | 'notification'
  | 'sap'
  | 'oracle_fusion'
  | 'intra'
  | 'esign';

export type ConnectorType =
  | 'email'
  | 'teams'
  | 'slack'
  | 'google_chat'
  | 'sms'
  | 'webhook'
  | 'push'
  | 'sap'
  | 'oracle_fusion'
  | 'intra'
  | 'docuseal'
  | 'docusign';

export type ConnectorListItem = {
  id: string;
  name: string;
  category: ConnectorCategory;
  connectorType: ConnectorType;
  connectorTypeId?: string;
  description: string | null;
  config: Record<string, unknown>;
  isDefault: boolean;
  isActive: boolean;
  useHostedCredentials?: boolean;
  createdAt: string;
  updatedAt: string;
  /** Present for saved e-sign connectors — paste into DocuSeal / DocuSign Connect. */
  webhookListenerUrl?: string | null;
};

export type ConnectorListParams = {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  connectorType?: string;
  active?: boolean;
};

export type ConnectorListResponse = {
  data: ConnectorListItem[];
  total: number;
  page: number;
  limit: number;
};

export type ConnectorDetailsResponse = { data: ConnectorListItem };

export type ConnectorCategoryMeta = {
  code: ConnectorCategory;
  label: string;
  description: string;
};

export type ConnectorTypeMeta = {
  id?: string;
  code: ConnectorType;
  category: ConnectorCategory;
  label: string;
  description: string;
  hasDefaultConfig?: boolean;
};

export type CategoryCatalogResponse = { data: ConnectorCategoryMeta[] };
export type TypeCatalogResponse = { data: ConnectorTypeMeta[] };

export type CreateConnectorBody = {
  name: string;
  category: ConnectorCategory;
  connectorType: ConnectorType;
  description?: string;
  config: Record<string, unknown>;
  isDefault?: boolean;
  active?: boolean;
  useHostedCredentials?: boolean;
};

export type UpdateConnectorBody = Partial<CreateConnectorBody>;
export type MutationMessageResponse = {
  message: string;
  id: string;
  migrationJobId?: string;
};
