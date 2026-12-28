// Dividing a name into lines, the same way as on the cards of the tree.

/** The longest beginning of a text that fits, at least one letter. */
function fitting(text, fits) {
  let end = text.length;
  while (end > 1 && !fits(text.slice(0, end))) end -= 1;
  return end;
}

function shorten(text, fits) {
  let end = text.length;
  while (end > 1 && !fits(`${text.slice(0, end).trimEnd()}…`)) end -= 1;
  return `${text.slice(0, end).trimEnd()}…`;
}

/** Breaks after a space or a hyphen, and inside a word only when it is longer than a line. `fits` tells whether a text fits in a line. */
export function linesOfText(text, fits, maxLines = 2) {
  const lines = [''];
  const waiting = text.match(/[^\s-]+-?\s*|\s+|-/g) || [];
  while (waiting.length) {
    const part = waiting.shift();
    if (fits((lines.at(-1) + part).trimEnd())) lines[lines.length - 1] += part;
    else if (lines.at(-1)) {
      lines.push('');
      waiting.unshift(part);
    } else {
      const end = fitting(part, fits);
      lines[lines.length - 1] = part.slice(0, end);
      if (part.slice(end)) waiting.unshift(part.slice(end));
    }
  }
  const all = lines.map((line) => line.trim()).filter(Boolean);
  if (all.length <= maxLines) return all;
  return [...all.slice(0, maxLines - 1), shorten(all.slice(maxLines - 1).join(' '), fits)];
}
