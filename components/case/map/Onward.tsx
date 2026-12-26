'use client';

import { InkButton, useStage } from '@/components/kit';
import { act, usePending } from '@/lib/client/case-store';
import { present } from '@/lib/client/moments';
import { selfOf } from '@/lib/client/view';
import type { CaseAction } from '@/types/case';

import { WaitForLead } from '../shell/WaitForLead';
import { useView } from '../useView';
import './Onward.css';

/** Enough is known to go on. The host decides; everybody is told whether there is a way back. */
export function Onward() {
  const { stage, nextStage, detectives } = useView();
  const { layout } = useStage();
  const advance: CaseAction = { type: 'advance', from: stage };
  const pending = usePending(advance);
  const report = nextStage === 'accusation';
  const label = report ? '写结案呈文' : '进入下一幕';
  const note = pending ? '稍等' : report ? '落印之前，随时能回来再查' : '去过的地方，以后都能再来';

  if (!selfOf(detectives)?.isHost) return <p className="map-waiting"><WaitForLead text={name => `线索够了，等${name}决定要不要${label}`} /></p>;
  return (
    <div className="map-onward">
      {layout === 'short' && <p>{note}</p>}
      <InkButton
        label={label}
        note={layout === 'short' ? undefined : note}
        className="max-w-[420px] short:min-h-12 short:w-[260px]"
        onPress={() => void act(advance).then(outcome => present(outcome))}
      />
    </div>
  );
}
