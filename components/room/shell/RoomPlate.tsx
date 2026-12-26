'use client';

import type { ReactNode } from 'react';

import { Plate } from '@/components/kit';
import { useConnection } from '@/lib/client/classic/store';

/** The standing plate of this mode: what `children` say about the game, and the settings. */
export function RoomPlate({ children, onSettings }: { children: ReactNode; onSettings: () => void }) {
  const isOffline = useConnection() === 'reconnecting';
  return <Plate className="classic-room-plate" status={isOffline ? '断线，正在重连' : undefined} onSettings={onSettings}>{children}</Plate>;
}
