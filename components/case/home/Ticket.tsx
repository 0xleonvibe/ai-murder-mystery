'use client';

import { Paper, Perforation, Stamp, useControl } from '@/components/kit';
import { Phrases } from '@/components/shared/Phrases';

interface TicketProps {
  label: string;
  /** What one does there, and what else there is to say about it where the ticket has room. */
  how: string;
  more: string;
  /** For how many. */
  who: string;
  chosen: boolean;
  /** There is nothing left to find out. */
  spoilt: boolean;
  onChoose: () => void;
  disabledReason?: string;
}

/** 撕票: one of two ways to play. The one that is taken is torn off and circled in red pencil. */
export function Ticket({ label, how, more, who, chosen, spoilt, onChoose, disabledReason }: TicketProps) {
  const control = useControl(onChoose, disabledReason);
  return (
    <button type="button" role="radio" aria-checked={chosen} tabIndex={chosen ? 0 : -1} className="ticket" {...control}>
      <Paper cut="chit" lift={chosen ? 'low' : 'flat'} className="ticket-paper">
        <span className="ticket-label">{label}</span>
        <Perforation className="ticket-tear" />
        <Perforation vertical className="ticket-tear-side" />
        <span className="ticket-text">
          <span><Phrases text={how} /></span>
          <span className="ticket-more"><Phrases text={more} /></span>
        </span>
        <span className="ticket-who">{who}</span>
        {spoilt && <Stamp kind="closed" className="ticket-stamp" />}
      </Paper>
    </button>
  );
}
