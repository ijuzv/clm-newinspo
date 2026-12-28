import assert from 'node:assert/strict';
import { roleBadgeSolid } from './role-badge-tone.js';

assert.match(roleBadgeSolid('Finance'), /bg-amber-500/);
assert.match(roleBadgeSolid('Legal'), /bg-indigo-500/);
assert.match(roleBadgeSolid('Finance Manager'), /bg-amber-500/);
assert.match(roleBadgeSolid('UnknownRole'), /bg-brand/);
assert.match(roleBadgeSolid('Finance'), /dark:bg-amber-600/);

console.log('role-badge-tone.selfcheck: ok');
