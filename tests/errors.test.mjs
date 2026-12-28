import test from 'node:test';
import assert from 'node:assert/strict';
import { appError, messageOf } from '../js/lib/errors.js';

test('our errors are shown as they are, and those of the browser as a general text', (t) => {
  const log = t.mock.method(console, 'error', () => {});
  assert.equal(messageOf(appError('Tick a file.', { field: 'files' })), 'Tick a file.');
  assert.equal(log.mock.callCount(), 0);
  for (const error of [new TypeError('x is undefined'), new RangeError('Out of range'), undefined])
    assert.equal(messageOf(error), 'Something went wrong. Try again.');
  assert.equal(log.mock.callCount(), 3, 'the details are in the console');
});
