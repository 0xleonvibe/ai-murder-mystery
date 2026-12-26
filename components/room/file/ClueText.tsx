import type { CSSProperties } from 'react';

import { Photo } from '@/components/kit';
import type { ImageAsset } from '@/types/case';

import { Prose } from '../shell/Prose';
import './file.css';

interface ClueTextProps {
  text: string;
  /** Who knows about it, or where it comes from. */
  note: string;
  picture?: ImageAsset;
}

/** What is written on an evidence tag, below its name. */
export function ClueText({ text, note, picture }: ClueTextProps) {
  return (
    <>
      {picture && <div className="classic-clue-photo" style={{ '--ratio': picture.w / picture.h } as CSSProperties}><Photo asset={picture} tilt={-0.8} /></div>}
      <Prose text={text} />
      <p className="printed mt-3">{note}</p>
    </>
  );
}
