import { interpolate } from './template-renderer.js';

if (interpolate('Hello {{name}}', { name: 'CLM' }) !== 'Hello CLM') {
  throw new Error('template interpolate failed');
}
