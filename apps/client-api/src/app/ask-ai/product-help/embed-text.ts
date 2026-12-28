/**
 * Ephemeral Titan text embeddings for Ask AI product-help retrieval.
 */

import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from '@aws-sdk/client-bedrock-runtime';
import { fromNodeProviderChain } from '@aws-sdk/credential-providers';

const DEFAULT_EMBED_MODEL = 'amazon.titan-embed-text-v2:0';

let client: BedrockRuntimeClient | null = null;

function bedrockClient(): BedrockRuntimeClient {
  if (!client) {
    const region =
      process.env.BEDROCK_REGION?.trim() ||
      process.env.AWS_REGION?.trim() ||
      'ap-southeast-2';
    client = new BedrockRuntimeClient({
      region,
      credentials: fromNodeProviderChain(),
    });
  }
  return client;
}

export function guideEmbedModel(): string {
  return (
    process.env.BEDROCK_EMBED_MODEL?.trim() ||
    process.env.GUIDE_EMBED_MODEL?.trim() ||
    DEFAULT_EMBED_MODEL
  );
}

export async function embedText(text: string): Promise<number[]> {
  const modelId = guideEmbedModel();
  const response = await bedrockClient().send(
    new InvokeModelCommand({
      modelId,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify({
        inputText: text.slice(0, 8000),
        dimensions: 1024,
        normalize: true,
      }),
    }),
  );
  const payload = JSON.parse(new TextDecoder().decode(response.body)) as {
    embedding?: number[];
  };
  const embedding = payload.embedding;
  if (!Array.isArray(embedding) || embedding.length === 0) {
    throw new Error('Bedrock returned an empty embedding');
  }
  return embedding;
}

export function vectorLiteral(embedding: number[]): string {
  return `[${embedding.map((n) => Number(n)).join(',')}]`;
}
