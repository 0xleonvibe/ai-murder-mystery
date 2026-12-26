'use client';

import { AnimatePresence } from 'motion/react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';

import { Cord, feedback, Paper, Photo, rowOf, Sheet, Stub, Stubs, Tied, useStage, Words } from '@/components/kit';
import { usePreload } from '@/lib/client/preload';
import { clamp } from '@/lib/math';
import type { CardView, ImageAsset } from '@/types/case';

import { useFiling } from '../shell/moments/useFiling';
import { wayInto } from './box';
import './Discovery.css';
import { rise } from './rise';
import { boxOf, type Sight, type Viewport } from './room';
import { useBeside, type Surroundings } from './useBeside';
import { useBorrowedFocus } from './useBorrowedFocus';
import { useOwnLayer } from './useOwnLayer';

interface DiscoveryProps {
  card: CardView;
  asset?: ImageAsset;
  /** What was noticed there. */
  text: string;
  /** Where that was, in words. */
  origin: string;
  sight: Sight;
  /** In the picture, where the cord of the tag is tied. */
  pin: RefObject<HTMLElement | null>;
  layer: string;
  viewport: Viewport;
  onLook: () => void;
  /** Closes its layer. */
  onPutAway: () => void;
  /** After that it has gone into the file. */
  onFiled: () => void;
}

/** A slow picture arrives on the tag while it is being read. */
const PATIENCE_MS = 500;

/** Something was found: a tag comes out of the picture, turns over, and stays on its cord until it goes into the file. */
export function Discovery(props: DiscoveryProps) {
  const [waited, setWaited] = useState(false);
  const ready = usePreload(props.asset ? [props.asset.src] : []);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, []);
  return (ready || waited) && <Tag {...props} />;
}

function Tag({ card, asset, text, origin, sight, pin, layer, viewport, onLook, onPutAway, onFiled }: DiscoveryProps) {
  const { layout, reducedMotion } = useStage();
  const { putAway, filing } = useFiling(onFiled);
  useOwnLayer(layer, putAway);
  const back = useRef<HTMLDivElement>(null);
  const eyelet = useRef<HTMLElement>(null);
  useBorrowedFocus(filing.ref);

  useBeside(sight, viewport, surroundings => makeWay(filing.ref.current!, surroundings));
  const arrive = useEffectEvent(() => {
    if (!reducedMotion) return rise({ tag: tagIn(filing.ref.current!), back: back.current!, from: pin.current! });
    feedback('evidence', 'success');
  });
  // Seen through before the first paint, or the tag would flash up where it is going to land.
  useLayoutEffect(() => arrive(), []);

  const rows = [...card.title].length > (layout === 'wide' ? 8 : 5) ? 2 : 1;
  return (
    <>
      <div {...filing} role="dialog" aria-label={`发现证物：${card.title}`} tabIndex={-1} className="discovery">
        {/* It has its own way of arriving. */}
        <AnimatePresence initial={false}>
          <Sheet
            label={card.title}
            stock="kraft"
            eyeletRef={eyelet}
            className="discovery-tag"
            footer={(
              <>
                <Stubs>
                  <Stub label="细看" onPress={onLook} />
                  <Stub label="收进卷宗" tone="zhu" onPress={onPutAway} />
                </Stubs>
                <Paper ref={back} aria-hidden stock="kraft" cut="tag" lift="flat" className="discovery-back"><i className="eyelet" /></Paper>
              </>
            )}
          >
            <div className="discovery-face">
              <Photo asset={asset} tone="print" tilt={-1.2} className="discovery-photo" />
              <h2 className="discovery-title woodtype" style={{ '--letters': rowOf(card.title, rows) } as CSSProperties}><Words text={card.title} /></h2>
              <p className="text-body font-semibold"><Tied text={text} /></p>
              <p className="discovery-origin"><b>取自</b><Tied text={origin} /></p>
            </div>
          </Sheet>
        </AnimatePresence>
      </div>
      {!filing['data-filed'] && <Cord from={pin} to={eyelet} />}
    </>
  );
}

const tagIn = (page: HTMLElement): HTMLElement => page.querySelector<HTMLElement>('.discovery-tag')!;

/** Between the tag and the thing it comes from. */
const GAP_PX = 14;

/**
 * The tag must not cover the thing it comes from. It hangs on the side where that is possible, and on a phone the
 * picture makes way as well; the tag covers the part of the screen that this leaves empty.
 */
function makeWay(page: HTMLElement, { thing, free, layout, camera }: Surroundings): void {
  const tag = tagIn(page);
  page.dataset.side = 'right';
  const { left, top } = boxOf(tag);
  if (layout === 'tall') {
    const up = clamp(wayInto(thing.top, thing.bottom, thing.y, free.top, top - GAP_PX), top + GAP_PX - page.offsetHeight, 0);
    camera.style.translate = `0 ${up}px`;
    return;
  }
  const leftwards = wayInto(thing.left, thing.right, thing.x, free.left, left - GAP_PX);
  page.dataset.side = 'left';
  const rightwards = wayInto(thing.left, thing.right, thing.x, boxOf(tag).right + GAP_PX, free.right);
  const stays = Math.abs(leftwards) <= Math.abs(rightwards);
  if (stays) page.dataset.side = 'right';
  camera.style.translate = layout === 'short' ? `${stays ? leftwards : rightwards}px 0` : '';
}
