import { parseSendTestTypes } from './send-notification-test.js';

const allowed = ['approved', 'pending', 'welcome'];

if (parseSendTestTypes('all', allowed).join() !== 'approved,pending,welcome') {
  throw new Error('all should expand to every allowed type');
}
if (parseSendTestTypes('pending, approved', allowed).join() !== 'pending,approved') {
  throw new Error('comma list should keep order and trim');
}

let unknown = false;
try {
  parseSendTestTypes('nope', allowed);
} catch {
  unknown = true;
}
if (!unknown) throw new Error('unknown type should be rejected');

console.log('send-notification-test.check: ok');
