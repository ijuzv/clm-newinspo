export type MyActivityScope = 'mine' | 'all';

export type MyActivityEntityType = 'vendor' | 'contract' | 'approval';

export type MyActivityQuery = {
  scope?: MyActivityScope;
  limit?: number;
};

export type MyActivityItemDto = {
  id: string;
  entityType: MyActivityEntityType;
  entityId: string | null;
  entityLabel: string;
  entityHref: string | null;
  summary: string;
  actorEmail: string | null;
  at: string;
};

export type MyActivityResponseDto = {
  items: MyActivityItemDto[];
};
