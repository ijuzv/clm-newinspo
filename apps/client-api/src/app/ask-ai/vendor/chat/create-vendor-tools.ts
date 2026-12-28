/**
 * Vendor Ask AI tools — list, detail, counts, completeness → VendorsAskAiService.
 */

import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import type { VendorsAskAiService } from '../data/vendors-ask-ai.service.js';
import { askedAskAiPageSize } from '../../asked-page-size.js';
import {
  formatVendorCompletenessProse,
  formatVendorDetailProse,
  formatVendorListProse,
  formatVendorStatisticsProse,
  vendorDetailVisual,
  vendorListVisual,
  vendorStatisticsVisual,
} from './package-vendor.js';

export const VENDOR_AI = {
  defaultPageSize: 10,
  maxPageSize: 100,
  maxToolSteps: 2,
} as const;

const optionalStr = z.string().optional();

export function createVendorAskAiTools(deps: {
  vendors: VendorsAskAiService;
  selectedVendorIds?: string[];
  message?: string;
}): ToolSet {
  const { vendors } = deps;
  const selectedVendorIds = deps.selectedVendorIds ?? [];

  return {
    queryVendors: tool({
      description:
        'List vendors or give a vendor summary. Default status is active. Omit pageSize. Industry and organisation type are filters, not search words. Copy summaryProse, including the numbered lines. Do not call again for the same list.',
      inputSchema: z.object({
        search: optionalStr.describe('Organisation name, code, legal name, or trade name.'),
        industry: optionalStr,
        organisationType: optionalStr,
        country: optionalStr,
        status: z.enum(['active', 'inactive']).optional(),
        exactMatch: z.boolean().optional(),
        sortBy: z
          .enum(['organisationName', 'organisationCode', 'industry', 'createdAt', 'updatedAt'])
          .optional(),
        sortOrder: z.enum(['asc', 'desc']).optional(),
      }),
      execute: async (params) => {
        const countryId = params.country ? await vendors.countryId(params.country) : undefined;
        const pageSize = askedAskAiPageSize(deps.message ?? '', VENDOR_AI.maxPageSize);
        let status: 'active' | 'inactive' | undefined = params.status ?? 'active';
        let page = await vendors.list({
          search: params.search,
          industry: params.industry,
          organisationType: params.organisationType,
          countryId,
          status,
          exactMatch: params.exactMatch,
          sortBy: params.sortBy,
          sortOrder: params.sortOrder,
          page: '1',
          pageSize: String(pageSize),
        });
        if (page.total === 0 && params.exactMatch && status === 'active') {
          status = undefined;
          page = await vendors.list({
            search: params.search,
            industry: params.industry,
            organisationType: params.organisationType,
            countryId,
            exactMatch: params.exactMatch,
            sortBy: params.sortBy,
            sortOrder: params.sortOrder,
            page: '1',
            pageSize: String(pageSize),
          });
        }
        return {
          total: page.total,
          summaryProse: formatVendorListProse(page.total, page.items),
          visual: vendorListVisual(page.total, page.items),
          instruction: 'Copy summaryProse exactly.',
        };
      },
    }),

    getVendor: tool({
      description:
        'One or more vendors by id. Selected chips are used when id is omitted. Copy summaryProse.',
      inputSchema: z.object({
        id: optionalStr,
        ids: z.array(z.string()).max(10).optional(),
      }),
      execute: async ({ id, ids }) => {
        const requested = [...(ids ?? []), ...(id ? [id] : [])];
        const all = [...new Set(requested.length ? requested : selectedVendorIds)].slice(0, 10);
        if (!all.length) {
          return { found: false, summaryProse: 'Please provide a vendor.' };
        }
        const details = [];
        for (const vendorId of all) {
          try {
            details.push(await vendors.detail(vendorId));
          } catch {
            details.push(undefined);
          }
        }
        const summaryProse = details
          .map((detail) => formatVendorDetailProse(detail))
          .join('\n\n');
        const found = details.filter((detail): detail is NonNullable<typeof detail> => Boolean(detail));
        const visual = found.length === 1 ? vendorDetailVisual(found[0]) : vendorListVisual(found.length, found);
        return { found: found.length > 0, summaryProse, visual, instruction: 'Copy summaryProse exactly.' };
      },
    }),

    getVendorStatistics: tool({
      description:
        'Vendor counts only. No groupBy and no status means every vendor. A groupBy defaults to active vendors. A vendor summary is queryVendors, not this tool. Copy summaryProse.',
      inputSchema: z.object({
        groupBy: z
          .enum(['industry', 'organisationType', 'country', 'state', 'city', 'zipCode'])
          .optional(),
        status: z.enum(['active', 'inactive', 'all']).optional(),
        sortOrder: z.enum(['asc', 'desc']).optional(),
        industry: optionalStr,
        organisationType: optionalStr,
        country: optionalStr,
      }),
      execute: async (params) => {
        const countryId = params.country ? await vendors.countryId(params.country) : undefined;
        const status = params.status ?? (params.groupBy ? 'active' : 'all');
        const stats = await vendors.statistics({
          groupBy: params.groupBy,
          status,
          sortOrder: params.sortOrder,
          industry: params.industry,
          organisationType: params.organisationType,
          countryId,
        });
        const buckets = 'buckets' in stats ? (stats.buckets as Array<Record<string, unknown>>) : undefined;
        const noun =
          status === 'inactive' ? 'inactive vendors' : status === 'active' ? 'active vendors' : 'vendors';
        const summaryProse = formatVendorStatisticsProse({
          total: stats.total,
          groupBy: 'groupBy' in stats ? stats.groupBy : undefined,
          buckets,
          status: status === 'all' ? undefined : status,
        });
        return {
          total: stats.total,
          summaryProse,
          visual: vendorStatisticsVisual({ total: stats.total, buckets, noun }),
          instruction: 'Copy summaryProse exactly.',
        };
      },
    }),

    getVendorCompleteness: tool({
      description:
        'Missing or present profile fields. Omit field for the overview. Copy summaryProse.',
      inputSchema: z.object({
        field: z
          .enum(['website', 'linkedin', 'logo', 'geo', 'industry', 'organisationType'])
          .optional(),
        state: z.enum(['missing', 'present']).optional(),
        status: z.enum(['active', 'inactive']).optional(),
      }),
      execute: async (params) => {
        const result = await vendors.completeness({
          field: params.field,
          state: params.state ?? (params.field ? 'missing' : undefined),
          status: params.status ?? 'active',
          page: '1',
          pageSize: String(askedAskAiPageSize(deps.message ?? '', VENDOR_AI.maxPageSize)),
        });
        return {
          summaryProse: formatVendorCompletenessProse({
            ...result,
            field: params.field,
            state: params.field ? (params.state ?? 'missing') : undefined,
          }),
          instruction: 'Copy summaryProse exactly.',
        };
      },
    }),
  };
}
