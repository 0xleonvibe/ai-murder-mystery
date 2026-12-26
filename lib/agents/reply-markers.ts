// Takes our markers out of a reply while it is still arriving: `[angry]我早就说过了。[tp_04]`. The player must never see
// one, not even half of it, so anything that could still turn into a marker is held back until it is complete.
// Brackets of every kind go, whatever they hold: besides markers, models only put stage directions there.

const OPEN = '[［【〔（(';
const CLOSE = '\\]］】〕）)';
/** A bracket with its content, a stray closing bracket, or a bare Latin word: some replies forget the brackets. */
const CANDIDATE = new RegExp(`([${OPEN}][^${CLOSE}]*[${CLOSE}]|[${CLOSE}]|\\w+)`);
/** The same, still open at the end of what has arrived. */
const UNFINISHED = new RegExp(`(?:[${OPEN}][^${CLOSE}]*|\\w+)$`);

interface MarkerFilter {
  push: (chunk: string) => void;
  /** Call it once the reply is complete. What stands behind an unclosed bracket is dropped. */
  end: () => void;
}

/** Reports `markers` (lower-case words) and spoken text in the order they come. Unknown markers disappear silently. */
export function filterMarkers(markers: ReadonlySet<string>, on: { marker: (marker: string) => void; text: (text: string) => void }): MarkerFilter {
  let held = '';

  function release(ready: string): void {
    ready.split(CANDIDATE).forEach((piece, i) => {
      const words = i % 2 ? (piece.toLowerCase().match(/\w+/g) ?? []) : [];
      const known = words.filter(word => markers.has(word));
      known.forEach(on.marker);
      const spoken = i % 2 === 0 || (/^\w/.test(piece) && !known.length && !/^tp_/i.test(piece));
      if (spoken && piece) on.text(piece);
    });
  }

  return {
    push(chunk) {
      held += chunk;
      const start = held.search(UNFINISHED);
      const ready = start < 0 ? held : held.slice(0, start);
      held = held.slice(ready.length);
      release(ready);
    },
    end() {
      release(/^\w/.test(held) ? held : `${held}]`);
      held = '';
    },
  };
}
