'use client';

import { AnimatePresence } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { leaveAtTop, Sheet, Stub, Stubs, Tabs, useStage } from '@/components/kit';
import { useNextGame } from '@/components/shared/useNextGame';
import { useCast } from '@/lib/client/classic/cast';
import { useSections } from '@/lib/client/classic/nav';
import { readVerdict, useUnread } from '@/lib/client/classic/seen';
import { useRoom } from '@/lib/client/classic/store';
import type { RevealInfo } from '@/types/game';

import { Cast } from '../cast/Cast';
import { Picture } from '../shell/Picture';
import './reveal.css';
import { Scores } from './Scores';
import { Truth } from './Truth';
import { Verdict } from './Verdict';
import { Votes } from './Votes';

const TABS = [
  { id: 'truth', label: '真相' },
  { id: 'votes', label: '票数' },
  { id: 'scores', label: '得分' },
] as const;
type TabId = (typeof TABS)[number]['id'];

/** 揭晓: the verdict is played once. After that everything lies open, for as long as the players like to talk about it. */
export function Reveal() {
  const { reveal } = useRoom();
  const { verdict: unseen } = useUnread();
  if (!reveal) return null;
  return (
    <>
      <AnimatePresence>{unseen && <Verdict key="verdict" reveal={reveal} onDone={readVerdict} />}</AnimatePresence>
      {!unseen && <Results reveal={reveal} />}
    </>
  );
}

function Results({ reveal }: { reveal: RevealInfo }) {
  const router = useRouter();
  const { room } = useRoom();
  const nextGame = useNextGame(room.id, room.nextGameBy);
  const { layout } = useStage();
  const { openScript } = useSections();
  const people = useCast();
  const [tab, setTab] = useState<TabId>('truth');
  const wayOut = <Stubs><Stub {...nextGame} /><Stub label="回首页" onPress={() => router.push('/')} /></Stubs>;
  const isLow = layout === 'short'; // every line counts, so the way out waits at the end
  return (
    <>
      <Picture>
        <Cast label="这一局的角色" people={people} lit={[reveal.killerCharacterId]} action={() => '看剧本：'} onPick={openScript} className="classic-cast-tabbed" />
      </Picture>
      <Sheet label="真相揭晓" tabs={<Tabs label="这一局的结果" tabs={TABS} current={tab} onSelect={setTab} />} footer={isLow ? undefined : wayOut}>
        <div key={tab} ref={leaveAtTop} className="classic-results">
          {tab === 'truth' && <Truth reveal={reveal} />}
          {tab === 'votes' && <Votes reveal={reveal} />}
          {tab === 'scores' && <Scores reveal={reveal} />}
        </div>
        {isLow && wayOut}
      </Sheet>
    </>
  );
}
