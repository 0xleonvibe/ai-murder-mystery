import { useState } from 'react';

import { Dab, InkButton, Paper, Photo, Pin, Portrait, ScrollFade, Slip, Spot, Stamp, Stitches, type StampKind } from '@/components/kit';

import type { ViewProps } from './parts';

const KINDS: StampKind[] = ['recorded', 'untrue', 'concluded', 'closed', 'cold', 'seen', 'sealed', 'rank-S', 'rank-A', 'rank-B', 'rank-C'];
const NAMES = ['沈某', '书房', '占位案', '占位地名', '占位案名一共写满十二字', '占位名字故意写到二十个字看看题签放不放得下'];

/** Stamps, stitches, title slips, and what marks a place on the map or in a scene. */
export function Marks({ art, sample }: ViewProps) {
  const [round, setRound] = useState(0);
  return (
    <ScrollFade className="absolute inset-0 bg-[#2a241f] p-5">
      <Paper stock="form" className="mx-auto grid max-w-[1000px] gap-6 p-6">
        <div key={round} className="flex flex-wrap items-center gap-6">{KINDS.map(kind => <Stamp key={kind} kind={kind} animate={round > 0} />)}</div>
        <div className="flex h-56 gap-6">{[0, 1, 2, 3, 4].map(broken => <Stitches key={broken} broken={(broken + round) % 5} />)}</div>
        <InkButton label="再盖一次" onPress={() => setRound(now => now + 1)} />
      </Paper>
      <Paper stock="form" className="mx-auto mt-6 grid max-w-[1000px] grid-cols-2 gap-x-7 gap-y-9 px-6 pt-8 pb-10 wide:grid-cols-4">
        {[art.scenes?.sc_1, art.scenes?.sc_2, art.scenes?.sc_3, undefined].map((scene, i) => (
          <div key={i} className="relative">
            <Photo asset={scene} small tilt={[-2, 1.4, -1, 2][i]} dim={i === 0} sealed={i === 2} className="aspect-[4/3]">{i === 1 && <Stamp kind="seen" chit className="top-3 right-2" />}</Photo>
            <Pin className="top-1 left-1/2" />
            <Slip size="caption" title={NAMES[i]} className="absolute -bottom-5 left-1/2 z-2 w-max -translate-x-1/2" />
            {i === 0 && <Dab />}
          </div>
        ))}
      </Paper>
      <Paper className="mx-auto mt-6 flex max-w-[1000px] flex-wrap items-start gap-5 p-6">
        {Object.values(art.sprites ?? {}).slice(0, 3).map((sprites, i) => <Portrait key={i} sprites={sprites} name={i ? NAMES[i * 2 - 1] : undefined} dim={i === 2} tilt={i - 1} className="w-24" />)}
        <Portrait painting={art.keyart} tilt={1.5} className="w-24 [--border:6px]" />
        <Portrait className="w-9 [--border:3px]" /><Portrait initial={sample.person[0]} className="w-11 [--border:3px]" />
        <Paper cut="strip" className="relative min-w-60 flex-1 py-4 pr-20 pl-6 text-body font-semibold">{sample.kept}<Stamp kind="untrue" corner /></Paper>
      </Paper>
      <div className="mt-6 grid grid-cols-3 justify-items-center gap-y-6 bg-linear-to-r from-[#4b3626] to-[#1f1712] py-8 wide:grid-cols-6">
        {([['hidden', true], ['hidden', false], ['seen', false], ['seen', true], ['taken', false], ['taken', true]] as const).map(([state, lit], i) => <span key={i} className="relative size-14"><Spot state={state} number={i + 1} lit={lit} glint={round + 1} /></span>)}
      </div>
      <div className="flex flex-wrap items-start gap-4 pt-6">
        {NAMES.map(name => <Slip key={name} title={name} vertical sub={sample.found} />)}
        {NAMES.map(name => <Slip key={name} title={name} vertical size="large" sub={sample.caseSub} />)}
        {NAMES.map(name => <Slip key={name} title={name} />)}
      </div>
    </ScrollFade>
  );
}
