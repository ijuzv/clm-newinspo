import { Injectable, Logger } from '@nestjs/common';
import {
  CostExplorerClient,
  GetCostAndUsageCommand,
} from '@aws-sdk/client-cost-explorer';

export interface DailyTenantCostRecord {
  tenantSlug: string;
  usageDate: string; // YYYY-MM-DD
  service: string;
  amount: number;
  currency: string;
}

@Injectable()
export class CostExplorerService {
  private readonly logger = new Logger(CostExplorerService.name);
  private readonly ceClient = new CostExplorerClient({
    region: process.env.AWS_REGION ?? 'ap-southeast-2',
  });

  async fetchAllTenantsDailyCosts(
    startDate: string,
    endDate: string,
  ): Promise<DailyTenantCostRecord[]> {
    const results: DailyTenantCostRecord[] = [];
    let nextPageToken: string | undefined;

    try {
      do {
        const command = new GetCostAndUsageCommand({
          TimePeriod: {
            Start: startDate,
            End: endDate,
          },
          Granularity: 'DAILY',
          Metrics: ['UnblendedCost'],
          GroupBy: [
            { Type: 'TAG', Key: 'TenantId' },
            { Type: 'DIMENSION', Key: 'SERVICE' },
          ],
          NextPageToken: nextPageToken,
        });

        const response = await this.ceClient.send(command);
        nextPageToken = response.NextPageToken;

        for (const dayResult of response.ResultsByTime ?? []) {
          const usageDate = dayResult.TimePeriod?.Start;
          if (!usageDate) continue;

          for (const group of dayResult.Groups ?? []) {
            const rawTag = group.Keys?.[0] || '';
            const service = group.Keys?.[1] || 'Other';
            const amountStr = group.Metrics?.UnblendedCost?.Amount || '0';
            const currency = group.Metrics?.UnblendedCost?.Unit || 'USD';

            // Tag format in Cost Explorer: "TenantId$slug" or "TenantId$" (empty)
            const extractedSlug = (
              rawTag.includes('$')
                ? rawTag.split('$')[1]
                : rawTag.replace(/^TenantId=/, '')
            )?.trim();

            const tenantSlug =
              extractedSlug ||
              process.env.DEFAULT_TENANT_SLUG ||
              'acme-corporation';

            const amount = parseFloat(amountStr);
            if (tenantSlug && amount > 0) {
              results.push({
                tenantSlug,
                usageDate,
                service,
                amount: Number(amount.toFixed(6)),
                currency,
              });
            }
          }
        }
      } while (nextPageToken);
    } catch (err) {
      this.logger.error('Failed to query Cost Explorer for daily tenant costs:', err);
    }

    return results;
  }
}
