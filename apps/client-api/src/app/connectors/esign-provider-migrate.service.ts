import { Injectable, Logger } from '@nestjs/common';
import {
  EsignNestService,
  type ResolvedEsignConnector,
} from '@clm/esign';
import type { ConnectorRow } from '@clm/notification-tenant';
import {
  createEsignMigrateJob,
  finishEsignMigrateJob,
  getRunningEsignMigrateJobId,
  markEsignMigrateRunning,
  recordEsignMigrateFailure,
  recordEsignMigrateSuccess,
} from './esign-migrate-jobs.js';

const CONCURRENCY = 8;

function formatMigrateError(err: unknown): string {
  if (err instanceof Error && err.message) {
    const axios = err as Error & {
      response?: { status?: number; data?: unknown };
    };
    const data = axios.response?.data;
    if (data != null) {
      const snippet =
        typeof data === 'string' ? data : JSON.stringify(data);
      return `${err.message} ${String(axios.response?.status ?? '')} ${snippet.slice(0, 500)}`;
    }
    return err.message;
  }
  return String(err);
}

async function runPool<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  const queue = [...items];
  const n = Math.min(limit, Math.max(1, queue.length));
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (queue.length) {
        const item = queue.shift();
        if (!item) return;
        await fn(item);
      }
    }),
  );
}

@Injectable()
export class EsignProviderMigrateService {
  private readonly logger = new Logger(EsignProviderMigrateService.name);

  constructor(private readonly esign: EsignNestService) {}

  isBusy(): boolean {
    return getRunningEsignMigrateJobId() != null;
  }

  async countInFlight(fromConnectorId: string): Promise<number> {
    const items = await this.esign.listInFlightBlocksForConnector(
      fromConnectorId,
    );
    return items.length;
  }

  async start(input: {
    fromConnectorId: string;
    toConnectorId: string;
    voidConnector?: ResolvedEsignConnector;
  }): Promise<{ migrationJobId: string; total: number }> {
    const items = await this.esign.listInFlightBlocksForConnector(
      input.fromConnectorId,
    );
    const job = createEsignMigrateJob({
      fromConnectorId: input.fromConnectorId,
      toConnectorId: input.toConnectorId,
      total: items.length,
    });
    if (items.length === 0) {
      return { migrationJobId: job.id, total: 0 };
    }

    markEsignMigrateRunning(job.id);
    void this.run(job.id, items, input.toConnectorId, input.voidConnector).catch(
      (err) => {
        this.logger.error(`esign migrate job ${job.id} crashed: ${String(err)}`);
        finishEsignMigrateJob(job.id);
      },
    );
    return { migrationJobId: job.id, total: items.length };
  }

  snapshotVoidConnector(row: ConnectorRow): Promise<ResolvedEsignConnector> {
    return this.esign.toResolved(row);
  }

  private async run(
    jobId: string,
    items: Awaited<
      ReturnType<EsignNestService['listInFlightBlocksForConnector']>
    >,
    toConnectorId: string,
    voidConnector?: ResolvedEsignConnector,
  ): Promise<void> {
    await runPool(items, CONCURRENCY, async (item) => {
      try {
        await this.esign.migrateInFlightBlock({
          contractSignatureId: item.contractSignatureId,
          block: item.block,
          levelKey: item.levelKey,
          oldEnvelopeId: item.oldEnvelopeId,
          fromConnectorId: item.fromConnectorId,
          toConnectorId,
          voidConnector:
            voidConnector && voidConnector.id === item.fromConnectorId
              ? voidConnector
              : undefined,
        });
        recordEsignMigrateSuccess(jobId);
      } catch (err) {
        this.logger.error(
          `esign migrate failed item=${item.itemId}: ${formatMigrateError(err)}`,
        );
        recordEsignMigrateFailure(jobId, item.itemId);
      }
    });
    finishEsignMigrateJob(jobId);
  }
}
