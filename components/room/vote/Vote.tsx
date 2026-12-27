'use client';

import { Fragment, useState } from 'react';

import { InkButton, Rule, Sheet, Stamp, Words } from '@/components/kit';
import { Phrases } from '@/components/shared/Phrases';
import { isLong, useCast, type Person } from '@/lib/client/classic/cast';
import { useBusy, useRoom, vote } from '@/lib/client/classic/store';
import { cn } from '@/lib/utils';

import { Cast } from '../cast/Cast';
import { Face } from '../cast/Face';
import { NextPhaseButton, useNextPhase } from '../shell/NextPhase';
import { Picture } from '../shell/Picture';
import { useWait } from '../shell/use-wait';
import './vote.css';

/** 投票: everybody stands in the dark until somebody is pointed at. The accusation is a paper to be sealed. */
export function Vote() {
  const { room, scenario } = useRoom();
  const { youVotedFor: cast, runoff } = room;
  const people = useCast();
  const candidates = runoff ? people.filter(({ id }) => runoff.includes(id)) : people;
  const [before] = useState(cast);
  /** On this page, and not voted for yet. The same seat may have voted on another one. */
  const [pointedAt, pointAt] = useState<string>();
  const chosen = pointedAt ?? cast;
  const accused = people.find(({ id }) => id === chosen);
  const you = people.find(({ isYou }) => isYou);
  const isCast = cast !== undefined && cast === chosen;
  const seal = async (id: string) => {
    if (await vote(id)) pointAt(undefined);
  };

  return (
    <>
      <Picture>
        <Cast key={runoff?.join()} label="指认谁" people={candidates} lit={chosen ? [chosen] : []} action={() => '指认'} onPick={pointAt} />
      </Picture>
      <Sheet column label="指认书" stock="form" className="classic-vote" struck={isCast && cast !== before} footer={<Seal accused={accused} isCast={isCast} onSeal={id => void seal(id)} />}>
        <header className="classic-vote-head">
          <p className="printed">{runoff ? '平票，重新投' : `第 ${room.code} 号`}</p>
          <h1><span className="woodtype">指认书</span></h1>
          <Rule />
        </header>
        <p className="classic-vote-case">
          {runoff
            ? <Phrases text={`${candidates.map(({ name }) => name).join('、')}票数一样多，这一轮只在这 ${candidates.length} 个人里选。再平，凶手就脱身了。`} />
            : <><b><Words text={scenario.title} /></b>一案，凶手是：</>}
        </p>
        <div className="classic-vote-accused" data-empty={!accused || undefined}>
          {accused ? (
            <Fragment key={accused.id}>
              <span className="classic-vote-photo">
                <Face person={accused} />
                {isCast && <Stamp chit kind="recorded" animate={cast !== before} className="classic-vote-stamp" />}
              </span>
              <p><b className={cn('woodtype', isLong(accused.name) ? 'text-sub' : 'text-hero')}>{accused.name}</b><small>{accused.isYou ? '你自己' : <Words text={accused.title} />}</small></p>
            </Fragment>
          ) : (
            <>
              <span className="classic-vote-photo dashed">贴照片</span>
              <p><Phrases text="点画上的人，写下名字。" /></p>
            </>
          )}
        </div>
        <div className="classic-vote-end">
          <p className="woodtype"><Phrases text="以上所述，句句属实。" /></p>
          <p><span className="printed">具呈人</span><b>{you?.name ?? room.players.find(({ isSelf }) => isSelf)?.name}</b></p>
        </div>
      </Sheet>
    </>
  );
}

interface SealProps {
  accused?: Person;
  isCast: boolean;
  onSeal: (id: string) => void;
}

/** What seals the paper, and once that is done, what everybody is waiting for. */
function Seal({ accused, isCast, onSeal }: SealProps) {
  const { room } = useRoom();
  const busy = useBusy('vote');
  const isHost = useNextPhase() !== undefined;
  const wait = useWait('揭晓');
  const tally = useTally();
  const news = [...tally, isCast && (isHost ? '揭晓之前都能改' : `${wait}，之前都能改`)].filter(Boolean).join('，');
  return (
    <div className="classic-vote-seal">
      {isCast && isHost ? <NextPhaseButton /> : !isCast && (
        <InkButton
          hold
          label={busy ? '正在落印' : room.youVotedFor ? '改投' : '按住，投出'}
          note={accused ? `${room.youVotedFor ? '改成' : '指认'}${accused.name}` : undefined}
          disabledReason={accused ? undefined : '先点一个人'}
          onPress={() => accused && onSeal(accused.id)}
        />
      )}
      <p className="classic-vote-news" role="status">{news && <Phrases text={`${news}。`} />}</p>
    </div>
  );
}

/** How many of those at the table have voted. The stand-ins count as one, and for whom they did comes out at the end. */
function useTally(): (string | false)[] {
  const { standInsVoted, humansVotedCount: voted, connectedHumanCount: all } = useRoom().room;
  const hasStandIns = useCast().some(({ isStandIn }) => isStandIn);
  if (voted >= all && standInsVoted) return ['大家都投了'];
  return [
    all > 1 && (voted ? `在座 ${all} 人投了 ${voted} 人` : '在座的还没有人投'),
    hasStandIns && standInsVoted && '补位的人都投了',
  ];
}
