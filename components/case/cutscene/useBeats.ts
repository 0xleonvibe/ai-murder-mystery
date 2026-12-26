import type { CinemaBeat } from '@/components/kit';
import { usePreload } from '@/lib/client/preload';
import type { CaseView, CutsceneBeat, CutsceneView } from '@/types/case';

import { backdropOf } from '../shell/firstPictures';
import { personOf } from '../shell/personOf';
import { useView } from '../useView';

/** A cutscene the way <CinemaFrame> plays it. Its pictures are fetched before their turn. */
export function useBeats(scene: CutsceneView | undefined): CinemaBeat[] {
  const view = useView();
  const beats = (scene?.beats ?? []).map(beat => toCinema(view, beat));
  usePreload([...new Set(beats.flatMap(picturesOf))]);
  return beats;
}

function toCinema(view: CaseView, { text, speaker = 'narrator', emotion, backdrop, voice }: CutsceneBeat): CinemaBeat {
  const person = personOf(view, speaker);
  return { text, speaker: person?.name, picture: backdropOf(view, backdrop), figure: person?.figure && { ...person.figure, emotion }, voice };
}

function picturesOf({ picture, figure }: CinemaBeat): string[] {
  const sprite = figure?.sprites?.[figure.emotion ?? 'neutral'];
  return [picture?.src, sprite?.src].filter(src => src !== undefined);
}
