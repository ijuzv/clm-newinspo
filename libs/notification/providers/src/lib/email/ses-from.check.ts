import { formatSesSource } from './ses-from.js';

const named = formatSesSource(undefined, {
  ENV: 'dev',
  NOTIFICATION_FROM_EMAIL: 'no-reply@dev.sstcloud.app',
});
if (named.source !== 'CLM <no-reply@dev.sstcloud.app>') {
  throw new Error(`expected named From, got ${named.source}`);
}
if (named.replyTo !== 'no-reply@dev.sstcloud.app') {
  throw new Error(`expected replyTo from address, got ${named.replyTo}`);
}

const already = formatSesSource('CLM Admin <ops@sstcloud.app>', {});
if (already.source !== 'CLM Admin <ops@sstcloud.app>') {
  throw new Error(`should keep explicit Source, got ${already.source}`);
}
if (already.replyTo !== 'ops@sstcloud.app') {
  throw new Error(`should parse Reply-To from Source, got ${already.replyTo}`);
}

const prod = formatSesSource(undefined, { ENV: 'prod' });
if (prod.source !== 'CLM <no-reply@sstcloud.app>') {
  throw new Error(`prod From should use apex domain, got ${prod.source}`);
}

console.log('ses-from.check: ok');
