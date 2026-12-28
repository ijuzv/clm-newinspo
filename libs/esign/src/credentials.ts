/// <reference path="./docusign-esign.d.ts" />
/**
 * Leaf entry for admin credential checks.
 * Do not import this from index.ts, and do not import the package root from here.
 * A barrel cycle reads a const before it is assigned (TDZ).
 */
export { testEsignCredentials } from './lib/esign.credential-test.js';
export { assertHostedUrlsAllowed } from './lib/esign.hosted-config.js';
export { EsignError } from './lib/esign.types.js';
