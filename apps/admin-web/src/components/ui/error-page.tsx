import type { ReactNode } from 'react';
import { BackLink, Button } from './index.js';
import { getErrorMessage, getErrorStatus } from '../../lib/api.js';

const STATUS_COPY: Record<number, { title: string; message: string }> = {
  400: {
    title: 'Bad request',
    message: 'The request could not be processed. Check your input and try again.',
  },
  401: {
    title: 'Unauthorized',
    message: 'You need to sign in again to continue.',
  },
  403: {
    title: 'Forbidden',
    message: 'You do not have permission to view this resource.',
  },
  404: {
    title: 'Not found',
    message: 'The item you are looking for does not exist or was removed.',
  },
  409: {
    title: 'Conflict',
    message: 'This action conflicts with the current state. Refresh and try again.',
  },
  422: {
    title: 'Unprocessable',
    message: 'Some fields are invalid. Review the form and try again.',
  },
  429: {
    title: 'Too many requests',
    message: 'Slow down and try again in a moment.',
  },
  500: {
    title: 'Server error',
    message: 'Something went wrong on our side. Try again shortly.',
  },
  502: {
    title: 'Bad gateway',
    message: 'Upstream service is unavailable. Try again shortly.',
  },
  503: {
    title: 'Service unavailable',
    message: 'The service is temporarily unavailable. Try again shortly.',
  },
};

export type ErrorPageProps = {
  /** HTTP status when known (404, 403, 500, …). */
  status?: number;
  /** Thrown error — status/message inferred when possible. */
  error?: unknown;
  title?: string;
  message?: string;
  /** Optional back navigation. */
  backTo?: string;
  backLabel?: string;
  onRetry?: () => void;
  retryLabel?: string;
  actions?: ReactNode;
  className?: string;
  compact?: boolean;
};

/**
 * Shared error surface for real failures (permission, not found, API/client).
 * Do not use for empty lists or missing nested data — those are empty states.
 */
export function ErrorPage({
  status: statusProp,
  error,
  title,
  message,
  backTo,
  backLabel = 'Back',
  onRetry,
  retryLabel = 'Try again',
  actions,
  className,
  compact,
}: ErrorPageProps) {
  const status = statusProp ?? getErrorStatus(error);
  const defaults = (status ? STATUS_COPY[status] : undefined) ?? {
    title: 'Something went wrong',
    message: 'An unexpected error occurred.',
  };
  const resolvedTitle = title ?? defaults.title;
  const resolvedMessage =
    message ??
    (error ? getErrorMessage(error, defaults.message) : defaults.message);

  return (
    <div
      className={[
        'ui-error-page',
        compact ? 'is-compact' : null,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      role="alert"
    >
      {backTo ? <BackLink to={backTo} label={backLabel} /> : null}
      {status ? <p className="ui-error-status">{status}</p> : null}
      <h1 className="ui-error-title">{resolvedTitle}</h1>
      <p className="ui-error-message">{resolvedMessage}</p>
      <div className="ui-error-actions">
        {onRetry ? (
          <Button size="sm" onPress={onRetry}>
            {retryLabel}
          </Button>
        ) : null}
        {actions}
      </div>
    </div>
  );
}
