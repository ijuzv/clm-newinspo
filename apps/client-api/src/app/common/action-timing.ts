import { Logger } from '@nestjs/common';

/** Warn when a step or the whole action exceeds this (ms). */
export const ACTION_TIMING_SLOW_MS = 1000;

export type ActionTimingDomain =
  | 'contract'
  | 'rfp'
  | 'proposal_evaluation';

/** `http` = client wait path; `after_response` = fire-and-forget side work. */
export type ActionTimingPath = 'http' | 'after_response';

type TimingMeta = {
  domain: ActionTimingDomain;
  action: string;
  entityId: string;
  path?: ActionTimingPath;
};

export type ActionTiming = {
  setMeta: (patch: Partial<Pick<TimingMeta, 'action' | 'entityId'>>) => void;
  /** Start a named step; closes and logs the previous step if any. */
  mark: (step: string) => void;
  finish: (result: { ok: boolean; error?: string }) => void;
  /** Test/helper: recorded step durations (ms). */
  steps: () => Readonly<Record<string, number>>;
  totalMs: () => number;
};

/**
 * Per-request wall-clock timing for workflow action APIs.
 * HTTP path: `action_step` + `action_done`.
 * After-response path: `action_side_step` + `action_side_done` (same step names as before).
 */
export function createActionTiming(meta: TimingMeta): ActionTiming {
  const logger = new Logger('ActionTiming');
  const startedAt = nowMs();
  let lastAt = startedAt;
  let currentStep: string | null = null;
  const steps: Record<string, number> = {};
  let finished = false;
  let action = meta.action;
  let entityId = meta.entityId;
  const { domain } = meta;
  const path: ActionTimingPath = meta.path ?? 'http';
  const stepMsg = path === 'after_response' ? 'action_side_step' : 'action_step';
  const doneMsg = path === 'after_response' ? 'action_side_done' : 'action_done';

  function baseFields() {
    return { domain, action, entityId, path };
  }

  function closeCurrentStep(): void {
    if (!currentStep) return;
    const ms = Math.round(nowMs() - lastAt);
    steps[currentStep] = (steps[currentStep] ?? 0) + ms;
    const payload = {
      msg: stepMsg,
      ...baseFields(),
      step: currentStep,
      ms,
    };
    if (ms > ACTION_TIMING_SLOW_MS) {
      logger.warn(payload);
    } else {
      logger.log(payload);
    }
    currentStep = null;
    lastAt = nowMs();
  }

  return {
    setMeta(patch) {
      if (patch.action != null) action = patch.action;
      if (patch.entityId != null) entityId = patch.entityId;
    },
    mark(step) {
      if (finished) return;
      closeCurrentStep();
      currentStep = step;
      lastAt = nowMs();
    },
    finish(result) {
      if (finished) return;
      finished = true;
      closeCurrentStep();
      const totalMs = Math.round(nowMs() - startedAt);
      const payload = {
        msg: doneMsg,
        ...baseFields(),
        totalMs,
        ok: result.ok,
        ...(result.error ? { error: result.error } : {}),
        steps: { ...steps },
      };
      if (totalMs > ACTION_TIMING_SLOW_MS) {
        logger.warn(payload);
      } else {
        logger.log(payload);
      }
    },
    steps: () => steps,
    totalMs: () => Math.round(nowMs() - startedAt),
  };
}

function nowMs(): number {
  return typeof performance !== 'undefined' &&
    typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}
