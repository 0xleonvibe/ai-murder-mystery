import type { CardView, CaseView } from '@/types/case';

interface TimelineMoment {
  /** In minutes. */
  at: number;
  time: string;
  /** Minutes since the one before it. */
  since: number;
  /** Beyond doubt. */
  known: string[];
  /** Somebody says so. */
  claimed: CardView[];
}

/** 「21:30」 in minutes. Any other wording comes with a key to sort by. */
function minutesOf(time: string): number {
  const [, hours, minutes] = /^(\d{1,2}):(\d{2})$/.exec(time) ?? [];
  return hours ? Number(hours) * 60 + Number(minutes) : Infinity;
}

/**
 * Public events and dated statements in one row. What is said about the same time ends up side by side, also when the
 * same words (「戌时」) stand for two moments that follow each other.
 */
export function momentsOf({ statements, case: { publicTimeline } }: Pick<CaseView, 'statements' | 'case'>): TimelineMoment[] {
  const moments = new Map<number, Omit<TimelineMoment, 'since'>>();
  const at = (time: string, key = minutesOf(time)) => {
    const moment = moments.get(key) ?? { at: key, time, known: [], claimed: [] };
    moments.set(key, moment);
    return moment;
  };
  for (const event of publicTimeline) at(event.time, event.at).known.push(event.text);
  for (const statement of statements) if (statement.time) at(statement.time, statement.at).claimed.push(statement);

  const row: TimelineMoment[] = [];
  for (const moment of [...moments.values()].sort((a, b) => a.at - b.at)) {
    const before = row.at(-1);
    if (before?.time === moment.time) {
      before.known.push(...moment.known);
      before.claimed.push(...moment.claimed);
    } else row.push({ ...moment, since: before ? moment.at - before.at : 0 });
  }
  return row;
}
