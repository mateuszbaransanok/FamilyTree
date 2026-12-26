export function readJson(storage, key) {
  try {
    return JSON.parse(storage.getItem(key));
  } catch {
    return null;
  }
}

export const writeJson = (storage, key, value) => storage.setItem(key, JSON.stringify(value));
