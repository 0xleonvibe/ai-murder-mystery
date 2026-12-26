import { withTails } from './tailOf';

/**
 * Text of which no paragraph ends with one letter alone on its line. `text-wrap: pretty` would see to that as well, but in
 * Safari it leaves the whole paragraph narrower than its page.
 */
export function Tied({ text }: { text: string }) {
  return <span>{withTails(text).map((part, i) => (i % 2 ? <span key={i} className="whitespace-nowrap">{part}</span> : part))}</span>;
}
