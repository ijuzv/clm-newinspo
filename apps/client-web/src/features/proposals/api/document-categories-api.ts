import { clientFetch } from '../../../lib/query.js';

export type DocumentCategory = {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
};

export const documentCategoriesApi = {
  list: (all = false) =>
    clientFetch<{ items: DocumentCategory[] }>(
      `/document-categories${all ? '?all=true' : ''}`,
    ),
};
