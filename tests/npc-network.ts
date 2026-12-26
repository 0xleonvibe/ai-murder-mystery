// Stands in for the model providers in the npc-*.test.ts files: no request leaves the machine, every request is kept,
// and each test decides what comes back. Import it before anything that calls a model.

type Answer = (init: RequestInit) => Response | Promise<Response>;

export const network = {
  requests: [] as { url: string; body: string }[],
  answer: (() => gemini(['好。'])) as Answer,
};

globalThis.fetch = async (url, init = {}) => {
  network.requests.push({ url: String(url), body: String(init.body) });
  return network.answer(init);
};

for (const name of ['LLM_PROVIDER', 'GOOGLE_MODEL', 'ANTHROPIC_MODEL', 'ANTHROPIC_API_KEY', 'MM_FAKE_LLM']) delete process.env[name];
process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'test-key';

/** Claude's API names every event after its type, Google's has no names. */
export const eventStream = (...events: object[]): Response => new Response(
  events.map(event => `${'type' in event ? `event: ${event.type}\n` : ''}data: ${JSON.stringify(event)}\n\n`).join(''),
  { headers: { 'content-type': 'text/event-stream' } },
);

/** A reply of Google's API, one event per piece of text. Without a finish reason it breaks off. */
export const gemini = (pieces: string[], finishReason: string | null = 'STOP'): Response => eventStream(
  ...pieces.map(text => ({ candidates: [{ index: 0, content: { role: 'model', parts: [{ text }] } }] })),
  ...(finishReason ? [{ candidates: [{ index: 0, content: { role: 'model', parts: [] }, finishReason }] }] : []),
);

/** What reached Google in the latest request. */
export function lastPrompt(): { system: string; lines: string[] } {
  const body = JSON.parse(network.requests.at(-1)!.body) as { systemInstruction: { parts: { text: string }[] }; contents: { role: string; parts: { text: string }[] }[] };
  return { system: body.systemInstruction.parts[0].text, lines: body.contents.map(({ role, parts }) => `${role}: ${parts[0].text}`) };
}

/** Runs something and returns what it printed as warnings and errors. */
export async function printed(run: () => Promise<unknown>): Promise<string> {
  const lines: string[] = [];
  const { warn, error } = console;
  console.warn = console.error = (...args: unknown[]) => {
    lines.push(args.map(arg => (arg instanceof Error ? `${arg.stack} ${JSON.stringify(arg)}` : typeof arg === 'string' ? arg : JSON.stringify(arg))).join(' '));
  };
  try {
    await run();
  } finally {
    Object.assign(console, { warn, error });
  }
  return lines.join('\n');
}
