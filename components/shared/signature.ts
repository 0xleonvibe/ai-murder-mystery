'use client';

import { useState } from 'react';

import { readStored, writeStored } from '@/lib/client/storage';
import { NAME_LENGTH } from '@/lib/limits';
import { PEN_NAMES } from '@/lib/pen-names';

const KEY = 'mm:signature';

/**
 * How the player signs, remembered from the last time. Spread it into a <Field>. The pen name stands on the empty line,
 * so nobody has to type before the game starts. Needs the browser: only below <Stage>.
 */
export function useSignature() {
  const [penName] = useState(() => PEN_NAMES[Math.floor(Math.random() * PEN_NAMES.length)]);
  const [name, setName] = useState(() => String(readStored(KEY) ?? '').slice(0, NAME_LENGTH));
  return {
    field: { value: name, onChange: setName, placeholder: penName, maxLength: NAME_LENGTH },
    /** The name to use from now on. */
    sign(): string {
      const signed = name.trim() || penName;
      writeStored(KEY, signed);
      return signed;
    },
  };
}
