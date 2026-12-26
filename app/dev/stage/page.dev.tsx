import type { Metadata } from 'next';
import { Suspense } from 'react';

import { miniAssets } from '@/tests/fixtures/mini-case';

import { StageLab } from './StageLab';

export const metadata: Metadata = { title: '舞台陈列页' };

/** The pictures are handed over from here: imported on the other side, the whole development case would come along. */
export default function StageLabPage() {
  const { scenes, sprites, evidence } = miniAssets;
  return (
    <Suspense>
      <StageLab scenes={Object.values(scenes)} people={[...Object.values(sprites), undefined]} evidence={Object.values(evidence)[0]} />
    </Suspense>
  );
}
