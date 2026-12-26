export const directionsUrl = ([lat, lng]) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

export const searchUrl = (text) =>
  `https://www.google.com/maps/search/?${new URLSearchParams({ api: 1, query: text })}`;
