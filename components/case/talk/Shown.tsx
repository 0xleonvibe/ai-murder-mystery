'use client';

import type { CSSProperties } from 'react';

import { Photo, ScrollFade, Tied, Words } from '@/components/kit';
import type { CardView } from '@/types/case';

import { useView } from '../useView';
import './Shown.css';

interface ShownProps {
  /** The card in the player's hand. */
  card?: CardView;
  /** 他 or 她. */
  them: string;
}

/** 出示: what is about to be put in front of somebody, to be read once more. The tray only has its picture and its name. */
export function Shown({ card, them }: ShownProps) {
  const { assets } = useView();
  if (!card) return <div className="talk-list"><p className="talk-place">抽一张给{them}看</p></div>;
  const { id, kind, title, brief } = card, picture = assets?.evidence[id];
  return (
    <ScrollFade key={id} className="talk-list talk-shown" style={picture && { '--ratio': picture.w / picture.h } as CSSProperties}>
      {kind === 'evidence' && <Photo asset={picture} small tone="print" tilt={-1.4} className="talk-shown-photo" />}
      {kind === 'statement'
        ? <div><p className="printed">{brief}说过</p><p className="talk-shown-words"><Tied text={title} /></p></div>
        : <div><h2 className="text-sub"><Words text={title} /></h2><p className="talk-shown-words"><Tied text={brief} /></p></div>}
    </ScrollFade>
  );
}
