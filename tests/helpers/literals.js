// Finds strings in code: { tag, text, at, end, quote }. In `text` the insertions are {0}, {1}… Nested templates are separate entries.
export function literals(src) {
  const out = [];
  let i = 0;
  let last = ''; // last meaningful character: tells whether "/" starts a regular expression
  const code = (stop) => {
    for (let depth = 0; i < src.length;) {
      const c = src[i];
      const two = src.slice(i, i + 2);
      if (two === '//') {
        while (i < src.length && src[i] !== '\n') i++;
        continue;
      }
      if (two === '/*') {
        i = src.indexOf('*/', i) + 2;
        continue;
      }
      if (c === '"' || c === "'") {
        const at = i;
        let text = '';
        for (i++; src[i] !== c; i++) {
          if (src[i] === '\\') {
            i++;
            text += src[i] === 'n' ? '\n' : src[i];
          } else text += src[i];
        }
        i++;
        out.push({ tag: '', text, at, end: i, quote: c });
        last = c;
        continue;
      }
      if (c === '`') {
        template();
        last = '`';
        continue;
      }
      if (
        c === '/' &&
        (/[=(,:[!&|?{};+\-*%~^<>]/.test(last) ||
          !last ||
          /\b(return|typeof)\s*$/.test(src.slice(Math.max(0, i - 10), i)))
      ) {
        for (let set = false, go = true; go;) {
          i++;
          if (src[i] === '\\') i++;
          else if (src[i] === '[') set = true;
          else if (src[i] === ']') set = false;
          else if (src[i] === '/' && !set) go = false;
        }
        i++;
        while (/[a-z]/.test(src[i])) i++;
        last = '/';
        continue;
      }
      if (c === '{') depth++;
      if (c === '}') {
        if (stop && !depth) return;
        depth--;
      }
      if (/\S/.test(c)) last = c;
      i++;
    }
  };
  const template = () => {
    const at = i;
    const tag = /([\w$]+)$/.exec(src.slice(Math.max(0, i - 20), i))?.[1] || '';
    const me = { tag, text: '', at, quote: '`' };
    let n = 0;
    out.push(me);
    for (i++; src[i] !== '`';) {
      if (src[i] === '\\') {
        me.text += src[i + 1] === 'n' ? '\n' : src[i + 1];
        i += 2;
      } else if (src.startsWith('${', i)) {
        i += 2;
        last = '{';
        me.text += `{${n++}}`;
        code(true);
        i++;
      } else me.text += src[i++];
    }
    i++;
    me.end = i;
  };
  code(false);
  return out;
}
