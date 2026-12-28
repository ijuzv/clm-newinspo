import { clientFetch } from '../../../lib/query.js';
import type { OrganizationAnalysis } from './types.js';

export const vendorSentimentApi = {
  getDashboard: () =>
    clientFetch<OrganizationAnalysis>('/vendor-sentiment/dashboard'),
  analyze: () =>
    clientFetch<OrganizationAnalysis>('/vendor-sentiment/analyze', {
      method: 'POST',
      body: '{}',
    }),
};
