'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

import { PlateKey } from '@/components/kit';
import { usePlaying } from '@/lib/client/moments';
import { useNav } from '@/lib/client/nav';
import { isSolved } from '@/lib/client/view';

import '../finale/arriving.css';
import { HeadPlate } from '../finale/HeadPlate';
import { useScore } from '../shell/useScore';
import { hasHeardConfession } from '../showdown/useDuel';
import { useView } from '../useView';
import { Chapters } from './Chapters';
import { Closing } from './Closing';
import './Epilogue.css';
import { Keepsake } from './keepsake';
import { keepPart, keptPart, type Part } from './progress';
import { Testimony } from './Testimony';

/** On top of the pages of the file, see `usePages`. */
const KEEPSAKE = 'keepsake';

/**
 * 真相: the file is closed with 结案 and a rank, or it goes cold, or somebody innocent has to answer first. Then it is
 * opened at its last pages, and in the end there is a picture of it to take home. Only once: whoever has seen the file
 * closed finds it open from then on, and whoever has not sees that from its beginning when the page is loaded again.
 */
export function Epilogue() {
  const { roomId, epilogue } = useView();
  const playing = usePlaying();
  const { layers, openLayer, closeLayer } = useNav();
  const solved = isSolved(epilogue);
  const hasTruth = epilogue?.truth !== undefined;
  // Nothing starts behind the curtain, and nothing stops when another one falls.
  const [running, setRunning] = useState(!playing);
  if (!playing && !running) setRunning(true);
  // The confession belongs to the duel. Whoever has not torn the last excuse hears it now.
  const [isUnheard] = useState(() => !hasHeardConfession(roomId));
  const testimony = solved ? (isUnheard && epilogue?.said) || [] : (epilogue?.wrongLines ?? []);
  // What has only just begun, behind the curtain, is another ending.
  const [first] = useState<Part>(() => (!playing && epilogue && keptPart(roomId, epilogue)) || (testimony.length ? 'testimony' : 'closing'));
  const [scene, setScene] = useState(first);
  const part = layers.includes(KEEPSAKE) ? KEEPSAKE : scene;
  useScore(hasTruth && part !== 'testimony' ? 'truth' : null);
  if (!epilogue) return null;

  const onHeard = () => {
    if (!solved) keepPart(roomId, epilogue, 'file');
    setScene(solved ? 'closing' : 'file');
  };

  return (
    <div className="epilogue">
      <AnimatePresence initial={false}>
        <motion.div key={part} className="epilogue-part arriving" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.22 } }} transition={{ duration: 0.3, ease: 'linear' }}>
          {part === 'testimony' && <Testimony accusedId={epilogue.accusedId ?? ''} lines={testimony} confession={solved} running={running} onHeard={onHeard} />}
          {part === 'closing' && <Closing running={running} onOpen={() => setScene('file')} />}
          {part === 'file' && <Chapters isNew={first !== 'file'} onClose={() => openLayer(KEEPSAKE)} />}
          {part === 'keepsake' && <Keepsake />}
        </motion.div>
      </AnimatePresence>
      <HeadPlate>
        {part === 'file' && hasTruth && <PlateKey className="arriving" label="合上案卷" onPress={() => openLayer(KEEPSAKE)} />}
        {part === 'keepsake' && <PlateKey className="arriving" label="翻回案卷" onPress={() => closeLayer(KEEPSAKE)} />}
      </HeadPlate>
    </div>
  );
}
