interface StitchesProps {
  /** Lies already broken: that many stitches have snapped, from the top. */
  broken: number;
}

/** Fixed on purpose, so that nobody can read off how many lies are left. */
const COUNT = 5;

/** 装订线: the page is sewn into the file. Fills the height it is given. */
export function Stitches({ broken }: StitchesProps) {
  const snapped = Math.min(broken, COUNT - 1);
  return (
    <div className="stitches" role="img" aria-label={broken > 0 ? `装订线，已崩断 ${broken} 针` : '装订线，完好'}>
      {Array.from({ length: COUNT }, (_, i) => <i key={i} className="stitch" data-snapped={i < snapped || undefined}><b /></i>)}
    </div>
  );
}
