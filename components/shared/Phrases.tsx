import { Tied } from '@/components/kit';

/** Text that breaks after its commas and full stops, and inside of a phrase only when the line is too short for it. */
export function Phrases({ text }: { text: string }) {
  return text.match(/[^，。]+[，。]*/g)?.map((phrase, i) => <span key={i} className="inline-block"><Tied text={phrase} /></span>);
}
