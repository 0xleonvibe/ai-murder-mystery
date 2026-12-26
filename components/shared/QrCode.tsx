import { encode } from 'uqr';

/** Printed in the ink of the page. The paper around it is part of the code: leave a margin. */
export function QrCode({ text, label, className }: { text: string; label: string; className?: string }) {
  const { size, data } = encode(text, { ecc: 'M', border: 0 });
  // One stroke for every run of dark cells in a row, so that no seams show between them.
  const runs = data.flatMap((row, y) => [...row.map(dark => (dark ? '1' : '0')).join('').matchAll(/1+/g)].map(run => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`));
  return <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className={className}><path d={runs.join('')} /></svg>;
}
