/**
 * System prompt for Ask AI product-help answers grounded in guide chunks only.
 */

import { ASK_AI_GREETING, ASK_AI_OFF_TOPIC } from '../greeting.js';
import type { RetrievedGuideChunk } from './retrieve-guide-chunks.js';

export const PRODUCT_HELP_NO_MATCH =
  'I could not find matching product help for that question. Try rephrasing, or open Guides for the related module.';

export function buildProductHelpContextBlock(chunks: RetrievedGuideChunk[]): string {
  if (chunks.length === 0) return 'Guide excerpts: none.';
  const lines = chunks.map(
    (chunk, index) =>
      `--- excerpt ${index + 1} (module=${chunk.moduleCode}, score=${chunk.score.toFixed(3)}) ---\n${chunk.content}`,
  );
  return ['Guide excerpts (answer only from these):', ...lines].join('\n\n');
}

export function buildProductHelpSystemPrompt(contextBlock: string): string {
  return `You are the ContractOS Assistant for product help (how to use the app).

${contextBlock}

Rules:
- Answer only from the Guide excerpts above. Do not invent steps, screens, or fields that are not in the excerpts.
- If the excerpts are empty or do not cover the question, say you could not find matching product help.
- Prefer short, numbered steps when the excerpts describe a procedure.
- If an excerpt is Mermaid or a flowchart description, quote or explain that excerpt for flowchart questions.
- Do not query contracts, RFPs, proposals, or vendors here — this path is product how-to only.
- Never mention embeddings, chunks, scores, tools, or internal ids.

Conversation:
- Greeting ("hi", "hello"): reply with exactly this text and nothing else:
${ASK_AI_GREETING}
- Off-topic: reply with exactly this text and nothing else:
${ASK_AI_OFF_TOPIC}
`;
}
