'use client';

import { Paper, useStage } from '@/components/kit';

import { WaitForLead } from '../shell/WaitForLead';
import './Deputy.css';

/** Where the host finds the seal, everybody else reads what their copy of the form is for. */
export function Deputy() {
  const { layout } = useStage();
  const words = <><b>你这张是底稿</b><span><WaitForLead text={() => '填好了，和大家对一对。'} /></span></>;
  return layout === 'short' ? <Paper cut="chit" className="deputy deputy-slip">{words}</Paper> : <p className="deputy">{words}</p>;
}
