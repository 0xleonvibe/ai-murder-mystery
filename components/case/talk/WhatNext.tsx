'use client';

import { Lamp, Paper, TextButton, Tied } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import { useUnseen } from '@/lib/client/unseen';
import type { SuspectView } from '@/types/case';

import { useView } from '../useView';
import { adviceOn, waysOn } from './ways';
import './WhatNext.css';

/** All questions have been asked: a note on where to go from here. */
export function WhatNext({ person }: { person: SuspectView }) {
  const view = useView();
  const { go } = useNav();
  const unseen = useUnseen().talk;
  return (
    <Paper cut="chit" lift="low" className="talk-next">
      <Lamp size={66} className="talk-next-lamp" />
      <div>
        <p>
          能问的都问过了。<br />
          <Tied text={adviceOn(view, person)} />
        </p>
        <div className="talk-next-ways">
          {waysOn(view, person, unseen).map(way => (
            <TextButton key={way.to} label={way.label} onPress={() => ('id' in way ? go(way.to, { id: way.id }) : go(way.to))} />
          ))}
        </div>
      </div>
    </Paper>
  );
}
