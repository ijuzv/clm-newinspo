import type { NextFunction, Request, Response } from 'express';

const SESSION_COOKIE = 'better-auth.session_token';

/** Docs/Swagger send Authorization: Bearer <session>; FE/Postman send the cookie. Map Bearer onto the cookie Nest's auth guard already reads. */
export function bearerToSessionCookie(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const auth = req.headers.authorization;
  if (!auth || !auth.toLowerCase().startsWith('bearer ')) {
    next();
    return;
  }

  let token = auth.slice(7).trim();
  const prefix = `${SESSION_COOKIE}=`;
  if (token.startsWith(prefix)) token = token.slice(prefix.length);
  if (!token) {
    next();
    return;
  }

  const cookie = req.headers.cookie ?? '';
  if (cookie.includes(`${SESSION_COOKIE}=`)) {
    next();
    return;
  }

  req.headers.cookie = cookie ? `${cookie}; ${prefix}${token}` : `${prefix}${token}`;
  next();
}
