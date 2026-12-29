// The site works also when the browser does not let it remember anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import { localStore, readJson, tabStore, writeJson } from '../js/lib/storage.js';

test('blocked storage remembers nothing and breaks nothing', () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('blocked');
    },
  });
  try {
    writeJson(localStore, 'key', { a: 1 });
    assert.equal(readJson(localStore, 'key'), null);
    localStore.removeItem('key');
  } finally {
    Object.defineProperty(globalThis, 'localStorage', old);
  }
});

test('a full storage does not stop the site', () => {
  globalThis.sessionStorage = {
    setItem() {
      throw new Error('full');
    },
  };
  writeJson(tabStore, 'key', 1);
  delete globalThis.sessionStorage;
});
