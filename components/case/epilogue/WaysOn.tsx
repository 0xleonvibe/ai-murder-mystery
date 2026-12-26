'use client';

import { InkButton, Stub, Stubs, TextButton } from '@/components/kit';
import { act } from '@/lib/client/case-store';
import { present } from '@/lib/client/moments';
import { useNav } from '@/lib/client/nav';
import { hostOf } from '@/lib/client/view';

import { WaitForLead } from '../shell/WaitForLead';
import { useView } from '../useView';
import './WaysOn.css';

/** One step further than the two ways: the back key takes it back. */
const GIVING_UP = 'giving-up';

/**
 * The case got away and the truth is still hidden. Back to the investigation, or give up and read it, after which there
 * is no going back: the host decides, everybody else reads that they do.
 */
export function WaysOn() {
  const { detectives } = useView();
  const { layers, openLayer, closeLayer } = useNav();
  const host = hostOf(detectives);
  const retry = async () => void present(await act({ type: 'retry' }));
  const reveal = async () => {
    void present(await act({ type: 'reveal' }));
    closeLayer(GIVING_UP);
  };

  if (!host?.isSelf) {
    return <p className="ways-wait"><b><WaitForLead text={name => `接下来由${name}决定`} /></b><span>回到现场再查，或者就此收手，看真相。</span></p>;
  }
  if (layers.includes(GIVING_UP)) {
    return (
      <div className="ways-giving">
        <p>看了真相，这个案子就不能再查，评级记作 C。</p>
        <InkButton label="按住，看真相" hold onPress={() => void reveal()} />
        <TextButton label="再想想" onPress={() => closeLayer(GIVING_UP)} />
      </div>
    );
  }
  return (
    <Stubs className="ways-on">
      <Stub label="回到现场" note="线索都在，评级最高 B" onPress={() => void retry()} />
      <Stub label="看真相" note="不能再查，评级记作 C" tone="zhu" onPress={() => openLayer(GIVING_UP)} />
    </Stubs>
  );
}
