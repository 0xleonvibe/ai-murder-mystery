'use client';

import { useId, useRef, useState, type ChangeEvent } from 'react';

import { bringIntoView, Icon, Rule, TextButton, useControl } from '@/components/kit';
import { Phrases } from '@/components/shared/Phrases';
import { FLOW_LABELS, lengthsOf, type FlowId } from '@/lib/game-engine/flow';
import { numeral } from '@/lib/numerals';
import type { CaseCard } from '@/types/case';

import { readScript, type OwnScript } from './ownScript';

export interface Rules {
  flowId: FlowId;
  autoAdvance: boolean;
  script?: OwnScript;
}

export const USUAL_RULES: Rules = { flowId: 'standard', autoAdvance: false };

const ROUNDS: Record<FlowId, string> = { standard: '讨论两轮，搜证两轮', quick: '讨论一轮，搜证一轮' };
/** 「，大约四十分钟」. Nobody plays by the minute. */
const about = (minutes: number): string => `，大约${numeral(Math.round(minutes / 5) * 5)}分钟`;

interface ClassicRulesProps {
  card: CaseCard;
  rules: Rules;
  onChange: (rules: Rules) => void;
}

/** 入局的规矩: what can be agreed on before a round of the classic mode. */
export function ClassicRules({ card, rules, onChange }: ClassicRulesProps) {
  const lengths = rules.script ? rules.script.lengths : lengthsOf({ estimatedDuration: card.estimatedMinutes });
  return (
    <div className="flex flex-col gap-5">
      <div role="radiogroup" aria-label="长短">
        {(Object.keys(ROUNDS) as FlowId[]).map(flowId => (
          <Tick
            key={flowId}
            role="radio"
            on={rules.flowId === flowId}
            label={FLOW_LABELS[flowId].title}
            note={`${ROUNDS[flowId]}${lengths ? about(lengths[flowId]) : ''}。`}
            onPress={() => onChange({ ...rules, flowId })}
          />
        ))}
      </div>
      <Rule />
      <Tick
        role="checkbox"
        on={rules.autoAdvance}
        label="到点自动往下走"
        note="各人抽空玩时用，不必有人盯着推进。"
        onPress={() => onChange({ ...rules, autoAdvance: !rules.autoAdvance })}
      />
      <Rule />
      <BringScript script={rules.script} onChange={script => onChange({ ...rules, script })} />
    </div>
  );
}

/** A printed box and what it stands for. Ticked in red pencil. */
function Tick({ role, on, label, note, onPress }: { role: 'radio' | 'checkbox'; on: boolean; label: string; note: string; onPress: () => void }) {
  const control = useControl(onPress, undefined);
  return (
    <button type="button" role={role} aria-checked={on} className="tick" {...control}>
      <span className="tick-box">{on && <Icon name="check" className="tick-mark" />}</span>
      <span><b className="text-label">{label}</b><span className="block text-ink-soft"><Phrases text={note} /></span></span>
    </button>
  );
}

/** On a low screen it comes up below the edge of the sheet. */
const showProblem = (line: HTMLElement | null) => bringIntoView(line, 'smooth');

/** From a file, or pasted. */
function BringScript({ script, onChange }: { script?: OwnScript; onChange: (script?: OwnScript) => void }) {
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');

  const read = (written: string) => {
    setText(written);
    const found = written.trim() ? readScript(written) : undefined;
    setProblem(typeof found === 'string' ? found : '');
    onChange(typeof found === 'string' ? undefined : found);
  };
  const open = async ({ currentTarget: input }: ChangeEvent<HTMLInputElement>) => {
    const written = await input.files?.[0]?.text().catch(() => null);
    input.value = ''; // the same file can be chosen again once it has been put right
    if (typeof written === 'string') read(written);
    else if (written === null) setProblem('文件读不出来，换一个试试。');
  };

  return (
    <section>
      <h3 className="text-label font-black">用自己的剧本</h3>
      <p className="text-ink-soft"><Phrases text="不玩这一案，换成你手上的剧本文件（.json）。开局时会先查一遍能不能破。" /></p>
      {script ? (
        <p className="mt-1 flex flex-wrap items-center gap-x-3 font-bold">已换成「{script.title}」<TextButton label="换回本案" onPress={() => read('')} /></p>
      ) : (
        <>
          <div className="mt-1 flex flex-wrap gap-x-6">
            <TextButton label="从文件里选" onPress={() => file.current?.click()} />
            <a href="/scenario-template.json" download="剧本模板.json" className="grid min-h-11 place-content-center font-bold underline decoration-print underline-offset-4">拿一份空白模板</a>
          </div>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={event => void open(event)} />
          <label htmlFor={id} className="printed mt-2 block">或者贴在这里</label>
          <textarea id={id} rows={4} value={text} onChange={event => read(event.target.value)} spellCheck={false} className="own-scenario" />
          {problem && <p role="alert" ref={showProblem} className="font-bold text-print-type">{problem}</p>}
        </>
      )}
    </section>
  );
}
