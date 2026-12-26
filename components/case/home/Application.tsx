'use client';

import type { KeyboardEvent } from 'react';

import { Field, InkButton, ScrollFade, TextButton } from '@/components/kit';
import { Phrases } from '@/components/shared/Phrases';
import { ONE_TRUTH } from '@/components/shared/words';
import { FLOW_LABELS } from '@/lib/game-engine/flow';
import { MAX_DETECTIVES } from '@/lib/limits';
import { numeral } from '@/lib/numerals';
import type { CaseCard } from '@/types/case';

import { isSpoilt } from './played';
import { Ticket } from './Ticket';
import type { useApplication } from './useApplication';
import { Waiting } from './Waiting';
import { TICKETS } from './words';

interface ApplicationProps {
  card: CaseCard;
  filledIn: ReturnType<typeof useApplication>;
  /** Shows the rules of the classic mode. */
  onRules: () => void;
}

/** The form at the foot of the page: how to play, who is asking, and the start. Alone it takes a single tap. */
export function Application({ card, filledIn, onRules }: ApplicationProps) {
  const { mode, choose, rules, script, field, busy, problem, doubt, start, invite } = filledIn;
  const classic = mode === 'classic';

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!event.key.startsWith('Arrow') || card.isTutorial) return;
    event.preventDefault();
    const next = classic ? 0 : 1;
    choose(next ? 'classic' : 'detective');
    (event.currentTarget.children[next] as HTMLElement).focus();
  };

  return (
    <>
      <ScrollFade className="application">
        <div className="application-form">
          <div role="radiogroup" aria-label="怎么玩" className="tickets" onKeyDown={onKeyDown}>
            <Ticket
              {...TICKETS.detective}
              who={`一至${numeral(MAX_DETECTIVES)}人`}
              chosen={!classic}
              spoilt={isSpoilt(card, 'detective')}
              onChoose={() => choose('detective')}
            />
            <Ticket
              {...TICKETS.classic}
              who={`一至${numeral((script ?? card).suspects.length)}人`}
              chosen={classic}
              spoilt={isSpoilt(card, 'classic')}
              onChoose={() => choose('classic')}
              disabledReason={card.isTutorial ? '教学案只能以侦探的身份查。' : undefined}
            />
          </div>
          {!card.isTutorial && !script && !doubt && <p className="one-truth"><Phrases text={ONE_TRUTH} /></p>}
          <Field label="落款" {...field} />
        </div>
      </ScrollFade>
      <div className="application-actions">
        {(doubt || problem) && <p role="alert" className="application-problem"><Phrases text={doubt?.text ?? problem!} /></p>}
        <InkButton label={doubt?.yes ?? '开始'} note={classic ? (script?.title ?? FLOW_LABELS[rules.flowId].title) : undefined} onPress={start} />
        {classic ? <TextButton label="改规矩" onPress={onRules} /> : <TextButton label="约人同查" onPress={invite} />}
        {busy && <Waiting className="absolute bottom-full left-0 mb-2">正在翻开卷宗</Waiting>}
      </div>
    </>
  );
}
