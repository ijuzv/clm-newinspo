export class CreateNotificationTemplateRequestDto {
  name!: string;
  typeId!: string;
  subject!: string;
  message!: string;
  triggerType?: string;
  active?: boolean;
}

export class UpdateNotificationTemplateRequestDto {
  name?: string;
  typeId?: string;
  subject?: string;
  message?: string;
  triggerType?: string;
  active?: boolean;
}

export class NotificationTemplateListFilterDto {
  page?: number | string;
  limit?: number | string;
  search?: string;
  sortBy?: string;
  sortDirection?: 'asc' | 'desc' | string;
  typeId?: string;
  moduleId?: string;
  active?: boolean | string;
}
