'use client';

import type { RefObject } from 'react';

import { useNav } from '@/lib/client/nav';
import type { Id, SceneView } from '@/types/case';

import { EvidenceCloseUp } from '../dossier';
import { useView } from '../useView';
import type { Point } from './box';
import { Discovery } from './Discovery';
import { Note } from './Note';
import type { Viewport } from './room';
import type { Finding } from './useFinding';

interface FoundProps {
  scene: SceneView;
  finding: Finding | null;
  /** The point in the picture that it comes from, in percent. */
  at?: Point;
  layer?: string;
  /** Sticks in that point while a tag hangs from it. */
  pin: RefObject<HTMLElement | null>;
  viewport: Viewport;
  onPutAway: () => void;
  /** Its layer has been closed, and it is gone. */
  onGone: () => void;
}

/** A piece of evidence in the hand is a layer on top of all this. */
const CARD = 'card:';

/** What has been found lies on the picture: a chit, or a tag with a piece of evidence. That can be taken into the hand. */
export function Found({ scene, finding, at, layer, pin, viewport, onPutAway, onGone }: FoundProps) {
  const { evidence, assets } = useView();
  const { layers, openLayer, closeLayer } = useNav();
  const inHand = layers.find(name => name.startsWith(CARD));
  const lookAt = (id: Id) => openLayer(CARD + id);
  const place = finding?.place, card = finding?.evidence[0];
  return (
    <>
      {finding && place && at && layer && (card && 'label' in place ? (
        <Discovery
          key={layer}
          card={card}
          asset={assets?.evidence[card.id]}
          text={finding.text}
          origin={`${scene.name}，${place.label}`}
          sight={{ rect: place.rect, at }}
          pin={pin}
          layer={layer}
          viewport={viewport}
          onLook={() => lookAt(card.id)}
          onPutAway={onPutAway}
          onFiled={onGone}
        />
      ) : (
        <Note
          key={layer}
          text={finding.text}
          label={'label' in place ? place.label : undefined}
          sight={{ rect: place.rect, at }}
          layer={layer}
          evidence={evidence.filter(({ id }) => 'gave' in place && place.gave?.includes(id))}
          viewport={viewport}
          onLook={lookAt}
          onPutAway={onPutAway}
          onGone={onGone}
        />
      ))}
      <EvidenceCloseUp
        evidenceId={inHand?.slice(CARD.length) ?? null}
        onClose={() => { if (inHand) closeLayer(inHand); }}
        onFile={card && inHand === CARD + card.id ? onPutAway : undefined}
      />
    </>
  );
}
