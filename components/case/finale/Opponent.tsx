'use client';

import type { CSSProperties } from 'react';

import { Art, Sprite } from '@/components/kit';
import type { Emotion, Id } from '@/types/case';

import { useView } from '../useView';
import './Opponent.css';

interface OpponentProps {
  id: Id;
  emotion: Emotion;
  speaking: boolean;
  /** 0–1: how close this person has been driven to us. */
  near: number;
  /** Chances left: that much light. */
  left: number;
  /** All paper is off the table: the whole face, in the middle. */
  bare: boolean;
}

/** How much of the night lies over the room and over the figure, by chances left. */
const ROOM_DIM = [0.97, 0.72, 0.46, 0.26];
const FIGURE_DIM = [0.94, 0.24, 0.08, 0];

/** The culprit fills the picture, closer from round to round, and darker with every mistake. */
export function Opponent({ id, emotion, speaking, near, left, bare }: OpponentProps) {
  const { assets, suspects } = useView();
  const home = suspects.find(person => person.id === id)?.homeSceneId ?? '';
  const backdrop = assets?.scenes[home] ?? assets?.keyart;
  return (
    <div aria-hidden className="opponent" data-left={left} data-bare={bare || undefined} style={{ '--near': near } as CSSProperties}>
      <div className="opponent-room">{backdrop && <Art asset={backdrop} blur={Boolean(backdrop.blur)} dim={ROOM_DIM[left]} />}</div>
      <div className="opponent-figure">
        <Sprite sprites={assets?.sprites[id]} emotion={emotion} speaking={speaking} align="aside" dim={FIGURE_DIM[left]} />
      </div>
      <i className="opponent-dust" />
      <i className="opponent-shade" />
      {left === 1 && !bare && <><i className="opponent-dread" /><i className="opponent-failing" /></>}
    </div>
  );
}
