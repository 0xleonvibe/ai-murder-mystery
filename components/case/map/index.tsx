'use client';

import { useLayoutEffect, useRef } from 'react';

import { Art, Sheet, SheetHead } from '@/components/kit';
import { useUnseen } from '@/lib/client/unseen';

import { useView } from '../useView';
import './map.css';
import { Onward } from './Onward';
import { arrange } from './pinboard';
import { Place } from './Place';

/** 地图: photographs of all the places, pinned to one large sheet. */
export function CaseMap() {
  const { assets, canAdvance, case: { place }, scenes, suspects } = useView();
  const unseen = useUnseen();
  const board = usePinboard();
  return (
    <>
      {assets && <Art asset={assets.keyart} dim={0.5} />}
      <Sheet spread column stock="form" label="现场图" footer={canAdvance && <Onward />}>
        <SheetHead title="现场图" note={place} className="map-head m-0"><Compass /></SheetHead>
        <ul ref={board} className="case-map">
          {scenes.map((scene, i) => (
            <Place
              key={scene.id}
              order={i}
              scene={scene}
              asset={assets?.scenes[scene.id]}
              people={suspects.filter(({ homeSceneId }) => homeSceneId === scene.id)}
              sprites={assets?.sprites}
              fresh={unseen.map.includes(scene.id)}
            />
          ))}
        </ul>
      </Sheet>
    </>
  );
}

function usePinboard() {
  const board = useRef<HTMLUListElement>(null);
  // Names and hints change, and with them the room for the photographs.
  useLayoutEffect(() => arrange(board.current!));
  useLayoutEffect(() => {
    const element = board.current!, sizes = new ResizeObserver(() => arrange(element));
    sizes.observe(element.parentElement!);
    return () => sizes.disconnect();
  }, []);
  return board;
}

function Compass() {
  return (
    <svg aria-hidden viewBox="-50 -50 100 100" className="map-compass">
      <circle r="34" />
      <circle r="30" />
      {[45, 135, 225, 315].map(angle => <path key={angle} d="M0-29 5-5 0 0ZM0-29-5-5 0 0Z" transform={`rotate(${angle})`} />)}
      {[0, 90, 180, 270].map(angle => <path key={angle} d="M0-48 7-7 0 0ZM0-48-7-7 0 0Z" transform={`rotate(${angle})`} />)}
    </svg>
  );
}
