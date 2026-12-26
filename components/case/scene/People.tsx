'use client';

import { Dab, feedback, Paper, Portrait } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import { useUnseen } from '@/lib/client/unseen';
import type { Id } from '@/types/case';

import { useView } from '../useView';
import './People.css';

/** 此处有人: the faces of those who can be met here. A tap goes and asks them. */
export function People({ sceneId }: { sceneId: Id }) {
  const { suspects, assets } = useView();
  const { go } = useNav();
  const unseen = useUnseen();
  const here = suspects.filter(({ homeSceneId }) => homeSceneId === sceneId);
  if (!here.length) return null;
  const visit = (id: Id) => () => {
    feedback('page');
    go('person', { id });
  };
  return (
    <ul aria-label="此处有人" className="search-people">
      {here.map(({ id, name }, i) => (
        <li key={id}>
          <button type="button" aria-label={`去问${name}`} onClick={visit(id)}>
            <Portrait sprites={assets?.sprites[id]} tilt={i % 2 ? 2 : -2.4} className="w-[58px] [--border:3px] short:w-[50px] regular:w-[74px]" />
            <Paper cut="chit" className="search-people-name">{name}</Paper>
            {unseen.talk.includes(id) && <Dab className="-top-1 -right-0.5" />}
          </button>
        </li>
      ))}
    </ul>
  );
}
