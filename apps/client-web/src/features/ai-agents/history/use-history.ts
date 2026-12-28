import { useCallback, useEffect, useState } from 'react';
import { listAiHistoryThreads, type AiHistoryThread } from './api.js';

type UseAiChatHistoryOpts = {
  /** When false, skip fetch-on-mount (panel should load only when opened). */
  autoLoad?: boolean;
};

/** Ask AI history thread list for panel + full page (the conversation lives in ask-ai-conversation). */
export function useAiChatHistory(opts?: UseAiChatHistoryOpts) {
  const autoLoad = opts?.autoLoad !== false;
  const [threads, setThreads] = useState<AiHistoryThread[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const refreshThreads = useCallback(async () => {
    setHistoryLoading(true);
    try {
      setThreads(await listAiHistoryThreads(false));
    } catch {
      setThreads([]);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!autoLoad) return;
    void refreshThreads();
  }, [autoLoad, refreshThreads]);

  return { threads, setThreads, historyLoading, refreshThreads };
}
