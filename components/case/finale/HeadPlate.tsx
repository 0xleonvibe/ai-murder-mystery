'use client';

import type { ReactNode } from 'react';

import { Layer, Plate, useStage } from '@/components/kit';
import { Settings } from '@/components/shared/settings';
import { useConnection } from '@/lib/client/case-store';
import { useNav } from '@/lib/client/nav';

/**
 * The brass plate of the last three stages, where there is no navigation any more: what the screen engraves on it, the
 * settings, and trouble with the connection, which takes the place of everything else.
 */
export function HeadPlate({ children }: { children?: ReactNode }) {
  const { layers, openLayer, closeLayer } = useNav();
  const { layout } = useStage();
  const offline = useConnection() === 'reconnecting';
  return (
    <>
      <Plate
        fit
        // It shares the upper edge of the page with the title there, and costs it no height.
        className="short:right-(--edge) short:z-7"
        status={offline ? (layout === 'short' ? '断线' : '断线，正在重连') : undefined}
        onSettings={() => openLayer('settings')}
      >
        {children}
      </Plate>
      <Layer open={layers.includes('settings')} title="设置" surface="brass" onClose={() => closeLayer('settings')}><Settings /></Layer>
    </>
  );
}
