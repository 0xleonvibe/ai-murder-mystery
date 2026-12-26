import { useState } from 'react';

/** What was written and never sent, by room and person: whoever is called away in the middle of it finds it again. */
const unsent = new Map<string, string>();

export function useUnsent(to: string) {
  const [text, setText] = useState(() => unsent.get(to) ?? '');
  const write = (next: string) => {
    unsent.set(to, next);
    setText(next);
  };
  return {
    text,
    write,
    /** It did not get through. Whatever has been written since is the player's, too. */
    takeBack: (question: string) => write(unsent.get(to) || question),
  };
}
