'use client';

import { useEffect } from 'react';

import { feedback, Photo, Rule, Sheet, Stamp, Stub, Stubs, useStage, Words } from '@/components/kit';
import { useNav } from '@/lib/client/nav';
import { cn } from '@/lib/utils';
import type { Id } from '@/types/case';

import { useView } from '../../useView';
import { Cover } from './Cover';
import './NewPlaces.css';

interface NewPlacesProps {
  scenes: { id: Id; name: string }[];
  onDone: () => void;
}

/** When the cords come off. The same time is in NewPlaces.css. */
const OPENS_MS = 700;

/** Places that can be entered from now on: the cords round their photographs snap and the seal comes off. */
export function NewPlaces({ scenes, onDone }: NewPlacesProps) {
  const { assets } = useView();
  const { go } = useNav();
  const { reducedMotion } = useStage();
  const [first] = scenes;
  const long = scenes.reduce((sum, { name }) => sum + name.length, 0) > 14;

  useEffect(() => {
    const timer = setTimeout(() => feedback('unlock', 'success'), reducedMotion ? 0 : OPENS_MS);
    return () => clearTimeout(timer);
  }, [reducedMotion]);

  const enter = (id: Id) => () => {
    onDone();
    go('scene', { id });
  };
  return (
    <Cover label="接着查" onNext={onDone} arrivesMs={OPENS_MS}>
      <div className="places">
        <Sheet
          label="新的去处"
          leaves={1}
          className={cn('places-page', long && 'places-long')}
          footer={<Stubs><Stub label="接着查" onPress={onDone} />{scenes.length === 1 && <Stub label="现在就去" onPress={enter(first.id)} />}</Stubs>}
        >
          <div className="places-body">
            <header className="places-head">
              <p className="printed">新的去处</p>
              <h2 className={cn('mt-1', long ? 'text-head' : 'text-title')}>
                {scenes.map(({ id, name }, i) => <span key={id} className="inline-block"><Words text={name} />{i < scenes.length - 1 && '、'}</span>)}
              </h2>
              <Rule className="places-rule mt-2 mb-4" />
            </header>
            <div className="places-row">
              {scenes.map(({ id, name }, i) => (
                <button key={id} type="button" aria-label={`去${name}`} className="places-one" onClick={enter(id)}>
                  <Photo asset={assets?.scenes[id]} small={scenes.length > 1} tilt={i % 2 ? 1.1 : -1.2} className="places-photo" />
                  <span aria-hidden className="places-bond"><b /><i /><i /><Stamp kind="sealed" className="places-seal" /></span>
                </button>
              ))}
            </div>
          </div>
        </Sheet>
      </div>
    </Cover>
  );
}
