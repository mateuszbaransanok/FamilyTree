import { tr } from '../i18n/i18n.js';

const loading = new Map();

export function loadScript(src) {
  if (!loading.has(src))
    loading.set(
      src,
      new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = () => {
          loading.delete(src);
          script.remove();
          reject(
            new Error(
              tr`Could not connect to Google. Check your internet connection or turn off script blocking for this site.`,
            ),
          );
        };
        document.head.append(script);
      }),
    );
  return loading.get(src);
}
