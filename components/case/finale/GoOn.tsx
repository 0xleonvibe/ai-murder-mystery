'use client';

import { useRef } from 'react';

import './GoOn.css';
import { useFocusOnArrival } from './useFocusOnArrival';

/** As large as the screen, while there is something to watch or to read: a tap anywhere goes on, and so does the keyboard. */
export function GoOn({ label = '继续', onPress }: { label?: string; onPress: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useFocusOnArrival(button);
  return <button ref={button} type="button" aria-label={label} className="go-on" onClick={onPress} />;
}
