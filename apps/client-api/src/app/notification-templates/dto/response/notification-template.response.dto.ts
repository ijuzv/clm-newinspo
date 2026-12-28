export class NotificationTemplateModuleRefDto {
  id!: string;
  name!: string;
}

export class NotificationTemplateTypePairDto {
  id!: string;
  name!: string;
  /** Stable key from `notificationTemplateTypes.code` (e.g. rejected). */
  code?: string;
  /** Placeholder keys from `notificationParams` (without braces). */
  parameters?: string[];
  module?: NotificationTemplateModuleRefDto;
}

export class NotificationTemplateTypeModuleGroupDto {
  module!: NotificationTemplateModuleRefDto;
  types!: NotificationTemplateTypePairDto[];
}

export class UpdateNotificationTemplateResponseDto {
  message!: string;
  /** Template id (always set on create/upsert). */
  id?: string;
  /** True when create updated an existing template for the same type. */
  upserted?: boolean;
}

export class NotificationTemplateListItemResponseDto {
  id!: string;
  name!: string;
  type!: NotificationTemplateTypePairDto;
  subject!: string;
  message!: string;
  active!: boolean;
  lastUsedAt!: string | null;
  createdById!: string | null;
  /** Display name from creator userProfiles (first + last). */
  createdByName!: string | null;
  createdAt!: string;
  updatedById!: string | null;
  /** Display name from updater userProfiles (first + last). */
  updatedByName!: string | null;
  updatedAt!: string;
  triggerType!: string;
}

export class GetNotificationTemplateListResponseDto {
  data!: NotificationTemplateListItemResponseDto[];
  total!: number;
  page!: number;
  limit!: number;
}

export class NotificationTemplateDetailsResponseDto {
  message!: string;
  data!: NotificationTemplateListItemResponseDto;
}

export class NotificationTemplateTypeDropdownResponseDto {
  message!: string;
  data!: NotificationTemplateTypeModuleGroupDto[];
}
