// Loaded before every test file: the tests check the English texts. Polish ones have polish.test.mjs.
globalThis.localStorage = { getItem: () => 'en' };
