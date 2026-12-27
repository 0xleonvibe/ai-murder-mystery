'use client';

import { AnimatePresence } from 'motion/react';
import { useEffect, useEffectEvent, useMemo, useRef, type CSSProperties, type MouseEvent } from 'react';

import { BrassButton, Pin, ScenePan, useStage, type SpeechHandle } from '@/components/kit';
import { usePlaying } from '@/lib/client/moments';
import { useNav } from '@/lib/client/nav';
import type { HotspotView, Id, ImageAsset } from '@/types/case';

import { useView } from '../useView';
import { Beyond } from './Beyond';
import type { Point, Size } from './box';
import { Found } from './Found';
import { Hotspots } from './Hotspots';
import { Introduction } from './Introduction';
import { Lamplight } from './Lamplight';
import { People } from './People';
import { bringToMiddle, inView, positionIn, scrollerIn } from './room';
import './scene.css';
import { spanOf, targetOf } from './spots';
import { Title } from './Title';
import { useArrival } from './useArrival';
import { lightUnder } from './useBeyond';
import { useFinding } from './useFinding';
import { useLights } from './useLights';
import { useMarks } from './useMarks';
import { useTouchLight } from './useTouchLight';

/** A case without art still has rooms to search. */
const BLANK: ImageAsset = { src: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="3" height="2"/%3E', w: 2560, h: 1707 };

/** 勘查: one place fills the screen, to be searched with a finger. */
export function Scene({ sceneId }: { sceneId: Id }) {
  const { scenes, assets } = useView();
  const { layers } = useNav();
  const { reducedMotion } = useStage();
  const playing = usePlaying();
  const scene = scenes.find(({ id }) => id === sceneId)!;
  const { name, hotspots, notYet, visited } = scene;
  const asset = assets?.scenes[sceneId];

  const camera = useRef<HTMLDivElement>(null), room = useRef<HTMLDivElement>(null), viewport = { camera, room };
  const pin = useRef<HTMLElement>(null);
  const speech = useRef<SpeechHandle>(null);
  const [touchLight, lightUp] = useTouchLight();

  const { telling, isFirst, comeIn, tellAgain, endTelling } = useArrival(scene);
  const { finding, layer, target, isNew, examine, putAway, goOn } = useFinding();
  const busy = Boolean(telling || finding || target || playing || layers.length);
  const places = useMemo(() => [...hotspots, ...notYet], [hotspots, notYet]);
  const { marks, sides } = useMarks(places, hotspots, camera);
  const { lens, setLens, held, setHeld, dark, lit, glints, beyond, hint } = useLights(hotspots, marks, viewport, { busy, reading: finding !== null });
  /** What lies open comes from here, and if a tag hangs there, the lamp is on it. */
  const at = finding ? finding.touched ?? marks.get(finding.place.id)! : undefined, tied = finding?.evidence.length ? at : undefined;

  const lookOver = (mark: Point) => bringToMiddle(mark, viewport, reducedMotion ? 'instant' : 'smooth');

  function onTouch(touched: Point, picture: Size) {
    if (telling) return speech.current?.next();
    if (!visited) return comeIn();
    if (target) return;
    const next = targetOf(places, marks, touched, picture, finding?.place.id);
    // The lights at the edges lie on the things, but not on their marks.
    const light = next && !next.touched ? undefined : lightUnder(inView(touched, scrollerIn(camera.current!)), beyond);
    if (light) lookOver(light.mark);
    else if (next) examine(next);
    else if (finding) putAway();
    else hint(touched, picture);
  }

  function onSpot(event: MouseEvent<HTMLElement>, place: HotspotView) {
    if (event.detail > 0) {
      const { at: touched, picture } = positionIn(event);
      return onTouch(touched, picture);
    }
    // Without a finger, on the keyboard or with a screen reader, it is the button itself that is meant.
    endTelling();
    if (finding?.place.id === place.id) putAway();
    else if (!target) examine({ place });
  }

  const onKeyDown = useEffectEvent(({ key }: KeyboardEvent) => {
    // What lies on top listens for itself.
    if (key !== 'Escape' || layers.some(other => other !== layer)) return;
    if (telling) endTelling();
    else if (finding) putAway();
    else setLens(false);
  });
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <section
      aria-label={name}
      className="search"
      data-telling={telling ? true : undefined}
      data-dark={dark || undefined}
      data-blank={!asset || undefined}
      style={asset && { '--art': `url("${asset.src}")` } as CSSProperties}
      // The second half of a double tap does nothing on what the first has brought up.
      onClickCapture={event => { if (isNew()) event.stopPropagation(); }}
      // Where the picture has made way for a tag, nothing else is hit.
      onClick={({ target: hit, currentTarget }) => { if (hit === currentTarget) putAway(); }}
    >
      <Title
        scene={scene}
        busy={busy}
        onPress={() => {
          if (!visited) return comeIn();
          if (telling) return speech.current?.next();
          putAway();
          tellAgain();
        }}
      />
      <div ref={camera} className="search-camera" onPointerDown={lightUp}>
        <ScenePan asset={asset ?? BLANK} sight={spanOf(hotspots)} autoPan onMiss={onTouch} onLight={setHeld}>
          <Lamplight active={(lens && !held && !finding) || tied !== undefined} on={tied} />
          <i ref={touchLight} aria-hidden className="search-touch" />
          <Hotspots
            spots={hotspots}
            marks={marks}
            sides={sides}
            glints={glints}
            lit={lit}
            dark={dark}
            blank={!asset}
            searching={target?.place.id}
            open={finding?.place.id}
            onTap={onSpot}
          />
          {tied && <span className="search-tie" data-aside={finding?.touched && true} style={{ left: `${tied.x}%`, top: `${tied.y}%` }}><Pin ref={pin} /></span>}
        </ScenePan>
      </div>
      <div ref={room} aria-hidden className="search-room" />
      {beyond.map(light => <Beyond key={light.id} light={light} glint={glints[light.id]} lit={lit} onPress={() => lookOver(light.mark)} />)}
      <People sceneId={sceneId} />
      <BrassButton
        icon="lens"
        aria-label="放大镜，照出可疑的地方"
        active={lens}
        className="search-lens"
        onPress={() => {
          putAway();
          setLens(!lens);
        }}
      />

      <AnimatePresence>
        {telling && <Introduction key={isFirst ? 'first' : 'again'} speech={speech} lines={telling} onDone={endTelling} />}
      </AnimatePresence>
      <Found scene={scene} finding={finding} at={at} layer={layer} pin={pin} viewport={viewport} onPutAway={putAway} onGone={goOn} />
    </section>
  );
}
