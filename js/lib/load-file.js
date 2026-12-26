const loading = new Map();

function add(tag, attributes) {
  return new Promise((resolve, reject) => {
    const el = Object.assign(document.createElement(tag), attributes);
    el.onload = resolve;
    el.onerror = () => {
      el.remove();
      reject(new Error(el.src || el.href));
    };
    // First in the page, so that the site's own styles can still override a library.
    document.head.prepend(el);
  });
}

/** Adds a script or a style to the page once. After a failure the next call tries again. */
export function loadFile(tag, attributes) {
  const address = attributes.src || attributes.href;
  if (!loading.has(address))
    loading.set(
      address,
      add(tag, attributes).catch((error) => {
        loading.delete(address);
        throw error;
      }),
    );
  return loading.get(address);
}
