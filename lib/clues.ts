// Most clues begin with their name: 「名称：正文」.

const NAME = /^([^：:，。！？\n]{1,16})[：:]\s*/;

/** Takes a clue apart. Without a name, `text` is all of it. */
export function readClueText(content: string): { name?: string; text: string } {
  const start = NAME.exec(content);
  const text = start ? content.slice(start[0].length) : content;
  // A name and nothing after it is not a name.
  return start && text.trim() ? { name: start[1], text } : { text: content };
}
