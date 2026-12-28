/**
 * Run: npx tsx apps/client-web/src/features/ai-agents/chat/conversation.check.ts
 * Stubs fetch so the shared conversation store can be driven without a server.
 */
export {};

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const saved: string[] = [];
let releaseStream: () => void = () => undefined;
const encoder = new TextEncoder();
const frame = (event: string, data: unknown) =>
  encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

globalThis.fetch = (async (url: string, init?: RequestInit) => {
  if (url.endsWith('/ai/chat')) {
    const gate = new Promise<void>((r) => (releaseStream = r));
    const body = new ReadableStream<Uint8Array>({
      async start(c) {
        init?.signal?.addEventListener('abort', () =>
          c.error(new DOMException('Aborted', 'AbortError')),
        );
        c.enqueue(frame('chunk', 'Hel'));
        await gate;
        if (init?.signal?.aborted) return;
        c.enqueue(frame('chunk', 'lo'));
        c.close();
      },
    });
    return new Response(body, { status: 200 });
  }
  if (url.endsWith('/threads')) {
    return Response.json({ id: 't1', title: null, isPinned: false });
  }
  const status = JSON.parse(String(init?.body)).messageStatus as string;
  saved.push(status);
  return Response.json({ id: `m${saved.length}`, messageStatus: status });
}) as typeof fetch;

const tick = () => new Promise((r) => setTimeout(r, 10));

async function main() {
  const { useAskAiConversation: store, sendAskAi, resetAskAiConversation, openAskAiThread } =
    await import('./conversation.js');
  const opts = { locale: 'en', cancelledText: 'Cancelled' };

  // Streaming answer lives in the store, so it survives the panel ↔ page switch.
  const first = sendAskAi('hi', opts);
  await tick();
  assert(store.getState().isPending, 'pending while streaming');
  assert(store.getState().turns[1]?.text === 'Hel', 'partial answer kept in store');
  releaseStream();
  await first;
  const done = store.getState();
  assert(done.turns[1]?.text === 'Hello' && !done.turns[1]?.streaming, 'answer completes');
  assert(!done.isPending && done.threadId === 't1', 'thread saved');
  assert(saved.join() === 'completed', 'one completed history row');

  // Opening the chat that is already on screen must not cancel its answer.
  store.setState({ threadId: 't1' });
  const kept = sendAskAi('stay', opts);
  await tick();
  await openAskAiThread('t1');
  assert(store.getState().isPending, 'same thread stays in flight');
  assert(store.getState().turns.at(-1)?.text === 'Hel', 'partial answer kept');
  releaseStream();
  await kept;

  // New chat mid-stream must not let the old request clear the new request's pending flag.
  resetAskAiConversation();
  const stale = sendAskAi('one', opts);
  await tick();
  const releaseStale = releaseStream;
  resetAskAiConversation();
  const fresh = sendAskAi('two', opts);
  await tick();
  releaseStale();
  await stale;
  assert(store.getState().isPending, 'fresh request still pending after stale abort');
  assert(store.getState().turns[0]?.text === 'two', 'stale turns gone');
  releaseStream();
  await fresh;
  assert(!store.getState().isPending, 'fresh request finishes');

  resetAskAiConversation();
  const s = store.getState();
  assert(!s.turns.length && !s.threadId && !s.isPending, 'reset clears conversation');

  console.log('ask-ai-conversation.check: ok');
}

void main().catch((err) => {
  console.error(err);
  process.exit(1);
});
