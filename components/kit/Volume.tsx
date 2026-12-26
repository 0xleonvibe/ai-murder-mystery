'use client';

import type { ImageAsset, ScoreView, ThemeKey } from '@/types/case';

import { Paper } from './Paper';
import { Slip } from './Slip';
import { Spine } from './Spine';
import { Art } from './stage/Art';
import { Stamp } from './Stamp';
import { ThemeContext } from './theme';

interface VolumeProps {
  theme: ThemeKey;
  title: string;
  art?: ImageAsset;
  /** Best result so far: the volume is stamped 结案. */
  rank?: ScoreView['rank'];
  /** The volume in hand shows its painting only. On either side of it, title slip and seals lie on the cover. */
  turn: 'left' | 'facing' | 'right';
  /** Comes to lie on another one with the same painting: until its own can be shown, that one is still to be seen. */
  standIn?: boolean;
  onPress?: () => void;
}

/** A case as a thread-bound volume: fore-edge on the left, stitched spine on the right, painting on the cover. */
export function Volume({ theme, title, art, rank, turn, standIn, onPress }: VolumeProps) {
  const name = rank ? `${title}，已结案` : title;
  return (
    <div role="group" aria-label={onPress ? undefined : name} data-theme={theme} data-turn={turn} data-stand-in={standIn || undefined} className="volume">
      <ThemeContext value={theme}>
        <div className="volume-art">
          {/* From the side the small picture will do. The large one fades in over it, and is let go of afterwards. */}
          {art && <Art asset={turn === 'facing' ? art : { ...art, src: art.sm ?? art.src }} />}
        </div>
        <i className="volume-pages" />
        <Spine />
        <div className="volume-cover" aria-hidden>
          <Slip title={title} vertical />
          {rank && <Paper cut="chit" className="volume-verdict"><Stamp kind="closed" /><Stamp kind={`rank-${rank}`} /></Paper>}
        </div>
        {/* Laid over it, so that being turned does not make it another element and everything on it start afresh. */}
        {onPress && <button type="button" aria-label={name} className="volume-press" onClick={onPress} />}
      </ThemeContext>
    </div>
  );
}
