export const AI_AGENT_CONTEXT_KINDS = [
  'contract',
  'vendor',
  'proposal',
  'rfp',
] as const;

export type AiAgentContextKind = (typeof AI_AGENT_CONTEXT_KINDS)[number];

export type AiAgentContextItem = {
  id: string;
  kind: AiAgentContextKind;
  label: string;
  hint?: string;
};

export function isAiAgentContextKind(
  kind: string,
): kind is AiAgentContextKind {
  return (AI_AGENT_CONTEXT_KINDS as readonly string[]).includes(kind);
}

/** One context item per kind: picking a second contract (or vendor) replaces the first. */
export function withContextItem(
  prev: AiAgentContextItem[],
  item: AiAgentContextItem,
): AiAgentContextItem[] {
  return [...prev.filter((c) => c.kind !== item.kind), item];
}
