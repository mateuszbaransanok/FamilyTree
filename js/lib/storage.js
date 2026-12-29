/** The memory of the browser. When it is blocked or full, nothing is remembered, and the site works without it. */
const safe = (storageOf) => {
  const attempt = (action) => {
    try {
      return action(storageOf()); // when it is blocked, even reaching for it throws
    } catch {
      return null;
    }
  };
  return {
    getItem: (key) => attempt((storage) => storage.getItem(key)),
    setItem: (key, value) => attempt((storage) => storage.setItem(key, value)),
    removeItem: (key) => attempt((storage) => storage.removeItem(key)),
  };
};
export const localStore = safe(() => localStorage);
/** Only for this tab. */
export const tabStore = safe(() => sessionStorage);

export function readJson(store, key) {
  try {
    return JSON.parse(store.getItem(key));
  } catch {
    return null;
  }
}

export const writeJson = (store, key, value) => store.setItem(key, JSON.stringify(value));
