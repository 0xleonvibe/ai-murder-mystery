import { Paper, Pin, TextButton, Tied } from '@/components/kit';

import './Blank.css';

interface BlankProps {
  title: string;
  /** Where to find what is missing here. */
  text: string;
  action?: { label: string; onPress: () => void };
}

/** Nothing here yet: a note pinned to the empty page says how it gets filled. */
export function Blank({ title, text, action }: BlankProps) {
  return (
    <Paper stock="kraft" cut="chit" className="blank-note">
      <Pin className="blank-note-pin" />
      <h3 className="text-sub">{title}</h3>
      <p className="text-body font-semibold"><Tied text={text} /></p>
      {action && <TextButton label={action.label} onPress={action.onPress} />}
    </Paper>
  );
}
