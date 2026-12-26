'use client';

import { Sheet } from '@/components/kit';
import { useCast } from '@/lib/client/classic/cast';
import { useSections } from '@/lib/client/classic/nav';
import { useRoom } from '@/lib/client/classic/store';

import { Cast } from '../cast/Cast';
import { Picture } from '../shell/Picture';
import { WholeScript } from './chapters';

/** 剧本, once the game is over: there is nothing left to hide, so everybody's may be read. */
export function Scripts() {
  const { reveal } = useRoom();
  const { scriptId, openScript } = useSections();
  const people = useCast();
  const id = scriptId ?? people.find(({ isYou }) => isYou)?.id;
  const character = reveal?.characters.find(other => other.id === id);
  if (!character) return null;
  return (
    <>
      <Picture><Cast label="这一局的角色" people={people} lit={[character.id]} action={() => '看剧本：'} onPick={openScript} /></Picture>
      <Sheet label={`${character.name}的剧本`} stock="form">
        <p className="classic-scripts-hint">点画上的人，换一本看。</p>
        <WholeScript key={character.id} character={character} />
      </Sheet>
    </>
  );
}
