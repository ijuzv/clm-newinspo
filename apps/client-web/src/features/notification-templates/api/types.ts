export type NotificationTemplateModuleRef = {
  id: string;
  name: string;
};

export type NotificationTemplateTypePair = {
  id: string;
  name: string;
  /** From `notificationTemplateTypes.code` when provided by dropdown/details. */
  code?: string;
  /** Placeholder keys from DB `notificationParams` (without braces). */
  parameters?: string[];
  module?: NotificationTemplateModuleRef;
};

export type NotificationTemplateModuleGroup = {
  module: NotificationTemplateModuleRef;
  types: NotificationTemplateTypePair[];
};

export type NotificationTemplateListItem = {
  id: string;
  name: string;
  type: NotificationTemplateTypePair;
  subject: string;
  message: string;
  active: boolean;
  lastUsedAt: string | null;
  createdById: string | null;
  /** Display name from creator profile (first + last). */
  createdByName?: string | null;
  createdAt: string;
  updatedById: string | null;
  /** Display name from updater profile (first + last). */
  updatedByName?: string | null;
  updatedAt: string;
  triggerType: string;
};

export type NotificationTemplateListResponse = {
  data: NotificationTemplateListItem[];
  total: number;
  page: number;
  limit: number;
};

export type NotificationTemplateDetailsResponse = {
  message: string;
  data: NotificationTemplateListItem;
};

export type NotificationTemplateTypeDropdownResponse = {
  message: string;
  data: NotificationTemplateModuleGroup[];
};

export type MutationMessageResponse = {
  message: string;
  id?: string;
  upserted?: boolean;
};

export type CreateNotificationTemplateBody = {
  name: string;
  typeId: string;
  subject: string;
  message: string;
  triggerType?: string;
  active?: boolean;
};

export type UpdateNotificationTemplateBody = {
  name?: string;
  typeId?: string;
  subject?: string;
  message?: string;
  triggerType?: string;
  active?: boolean;
};

export type TemplateListParams = {
  page?: number;
  limit?: number;
  typeId?: string;
  moduleId?: string;
  active?: boolean | 'true' | 'false' | 'all';
  search?: string;
};

export type TemplateStatusFilter = 'all' | 'active' | 'inactive';
