import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

export type RequestActorPermissions = {
  permissions: string[];
  isAdmin: boolean;
  isGuest: boolean;
};

export type RequestActorStore = {
  profileId?: string;
  permissions?: RequestActorPermissions;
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
