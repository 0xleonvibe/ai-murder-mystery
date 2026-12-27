// For the tests that look for leaks: a copy of a case in which every authored text and picture is a marker that names its
// place, so that a marker in the wrong view tells where it came from.

const ID = /^(ch|sc|hs|ev|ex|st|tp|ct|dd|fa|sd)_\w+$/;
/** What the rules compare with has to stay as it is. */
const RULES = /(^|\.)(id|theme|kind|gender|ambience|type|emotion|speaker|backdrop|about)$|^statements\.\w+\.truth$/;

/** What a phrase leaves open is filled in later. */
const slotsOf = (text: string): string => (text.match(/\{(name|clue)\}/g) ?? []).join('');

export function mark<T>(value: T, at = ''): T {
  const below = (key: string | number): string => (at ? `${at}.${key}` : String(key));
  if (Array.isArray(value)) return value.map((entry, i) => mark(entry, below((entry as { id?: string } | null)?.id ?? i))) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, mark(entry, below(key))])) as T;
  return (typeof value !== 'string' || ID.test(value) || RULES.test(at) ? value : `⟦${at}⟧${slotsOf(value)}`) as T;
}

/** The places that the markers in a text come from. */
export const marksIn = (text: string): string[] => [...text.matchAll(/⟦(.+?)⟧/g)].map(([, at]) => at);
