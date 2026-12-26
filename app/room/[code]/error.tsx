'use client';

import { RoomCrash } from '@/components/shared/RoomProblem';

/** The last resort. A single screen that breaks is caught further down, and the rest of the room goes on. */
export default function RoomError({ reset }: { reset: () => void }) {
  return <RoomCrash onRetry={reset} />;
}
