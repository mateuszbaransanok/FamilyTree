/** The bigger memory of the browser, which holds also photos, Set and Map. When it is blocked or full, nothing is remembered, and the site works without it. */
const NAME = 'familytree';
const SHELF = 'kept';

const answerOf = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

function open() {
  const request = indexedDB.open(NAME, 1);
  request.onupgradeneeded = () => request.result.createObjectStore(SHELF);
  return answerOf(request);
}

let last = Promise.resolve(); // one thing at a time, so that an earlier write never lands after a later one

function inTurn(mode, action) {
  last = last.then(async () => {
    try {
      const db = await open();
      try {
        return await answerOf(action(db.transaction(SHELF, mode).objectStore(SHELF)));
      } finally {
        db.close(); // once what was started is done
      }
    } catch (error) {
      console.warn(error);
      return null;
    }
  });
  return last;
}

export const bigStore = {
  getItem: (key) => inTurn('readonly', (shelf) => shelf.get(key)),
  setItem: (key, value) => inTurn('readwrite', (shelf) => shelf.put(value, key)),
  removeItem: (key) => inTurn('readwrite', (shelf) => shelf.delete(key)),
};
