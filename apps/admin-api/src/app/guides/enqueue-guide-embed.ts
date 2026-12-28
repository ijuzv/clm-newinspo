/**
 * Enqueue tenant guide-article embed jobs on the document processing queue.
 * Worker routes on kind=guide_article_embed (same Lambda as DOC_PROCESSOR).
 * Queue: tenant infra sqsQueueName, else DOC_PROCESSOR_QUEUE_URL. Never silent-skip.
 */

import {
  GetQueueUrlCommand,
  SQSClient,
  SendMessageCommand,
} from '@aws-sdk/client-sqs';

const client = new SQSClient({
  region: process.env.AWS_REGION ?? 'ap-southeast-2',
});

function queueNameOf(raw: string): string {
  return raw.includes('/') ? (raw.split('/').pop() ?? raw) : raw;
} 

async function resolveQueueUrl(input: {
  tenantSlug: string;
  queueNameOrUrl?: string | null;
  queueUrl?: string | null;
}): Promise<string> {
  const fromInfra = input.queueNameOrUrl?.trim() || null;
  const fromEnv = process.env.DOC_PROCESSOR_QUEUE_URL?.trim() || null;
  const raw = fromInfra || input.queueUrl?.trim() || fromEnv;

  if (!raw) {
    throw new Error(
      `no DocumentQueue for "${input.tenantSlug}": set tenant infra sqsQueueName or DOC_PROCESSOR_QUEUE_URL`,
    );
  }

  if (/^https?:\/\//i.test(raw)) {
    console.log(
      `[guides] embed queue for "${input.tenantSlug}": ${fromInfra ? 'infra/url' : 'DOC_PROCESSOR_QUEUE_URL'}`,
    );
    return raw;
  }

  try {
    const out = await client.send(
      new GetQueueUrlCommand({ QueueName: queueNameOf(raw) }),
    );
    const url = out.QueueUrl?.trim();
    if (!url) {
      throw new Error(`GetQueueUrl returned empty for queue name "${raw}"`);
    }
    console.log(
      `[guides] embed queue for "${input.tenantSlug}": resolved name "${queueNameOf(raw)}"`,
    );
    return url;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(
      `GetQueueUrl failed for "${input.tenantSlug}" queue "${raw}": ${message}`,
    );
  }
}

export async function enqueueGuideArticleEmbeds(input: {
  tenantSlug: string;
  articleIds: string[];
  secretArn?: string | null;
  databaseHost?: string | null;
  /** Tenant DocumentQueue name or full URL (infra.sqsQueueName). */
  queueNameOrUrl?: string | null;
  queueUrl?: string | null;
}): Promise<void> {
  if (input.articleIds.length === 0) {
    console.log(
      `[guides] embed enqueue skipped for "${input.tenantSlug}": no synced article ids`,
    );
    return;
  }

  const url = await resolveQueueUrl(input);

  for (const guideArticleId of input.articleIds) {
    try {
      await client.send(
        new SendMessageCommand({
          QueueUrl: url,
          MessageBody: JSON.stringify({
            kind: 'guide_article_embed',
            tenantSlug: input.tenantSlug,
            guideArticleId,
            secretArn: input.secretArn ?? undefined,
            databaseHost: input.databaseHost ?? undefined,
          }),
        }),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(
        `SendMessage failed for article ${guideArticleId} on "${input.tenantSlug}": ${message}`,
      );
    }
  }
  console.log(
    `[guides] enqueued ${input.articleIds.length} guide_article_embed job(s) for "${input.tenantSlug}"`,
  );
}
