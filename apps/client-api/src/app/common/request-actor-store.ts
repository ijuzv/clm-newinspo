import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

export type RequestActorPermissions = {
  permissions: string[];
  isAdmin: boolean;
  /** Always false on client; kept for shared shape with admin memo. */
  isGuest: boolean;
};

/** First userMapping load this request — reused by permissions resolve. */
export type RequestActorMappingSnapshot = {
  roleIds: string[];
  isAdmin: boolean;
};

export type RequestActorStore = {
  profileId?: string;
  permissions?: RequestActorPermissions;
  mappingSnapshot?: RequestActorMappingSnapshot;
};

const als = new AsyncLocalStorage<RequestActorStore>();

/** Current request's actor memo, or undefined outside an HTTP request (e.g. cron). */
export function getRequestActorStore(): RequestActorStore | undefined {
  return als.getStore();
}

/** Run `fn` inside a fresh request actor memo (HTTP middleware + tests). */
export function runWithRequestActorStore<T>(fn: () => T): T {
  return als.run({}, fn);
}

/** Open an empty actor memo for the lifetime of this HTTP request. */
export function requestActorStoreMiddleware(
  _req: Request,
  _res: Response,
  next: NextFunction,
): void {
  runWithRequestActorStore(() => next());
}
