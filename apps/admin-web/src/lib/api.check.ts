import { ApiHttpError, getErrorStatus } from './api.js';

function assert(cond: boolean, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

assert(getErrorStatus(new ApiHttpError(404, 'Tenant x not found')) === 404, '404');
assert(getErrorStatus(new ApiHttpError(403, 'Forbidden')) === 403, '403');
assert(getErrorStatus(new Error('Tenant x not found')) === undefined, 'generic');
assert(getErrorStatus(undefined) === undefined, 'empty');
