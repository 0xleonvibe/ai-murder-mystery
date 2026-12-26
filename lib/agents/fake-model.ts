// A stand-in for the language model, so that everything above it can be tried without a key, a network or a bill.
// MM_FAKE_LLM picks its behaviour:
//   reply   a short answer                       topic   the same, pointing at the first topic the prompt offers
//   slow    the same after three seconds         error   the call fails at once
//   empty   ends without a word                  refuse  stopped by the safety rules
//   cut     breaks off halfway

import { simulateReadableStream } from 'ai';
import type { LanguageModel } from 'ai';

type Model = Extract<LanguageModel, { specificationVersion: 'v3' }>;
type Part = Awaited<ReturnType<Model['doStream']>>['stream'] extends ReadableStream<infer T> ? T : never;

const BEHAVIOURS = ['reply', 'topic', 'slow', 'error', 'empty', 'refuse', 'cut'] as const;
type Behaviour = (typeof BEHAVIOURS)[number];

/** Players of a real server must never meet it: production needs the switch that also adds the fixture case. */
export function fakeModel(): Model | undefined {
  if (process.env.NODE_ENV === 'production' && !process.env.MM_FIXTURE_CASE) return undefined;
  const behaviour = BEHAVIOURS.find(name => name === process.env.MM_FAKE_LLM);
  return behaviour && {
    specificationVersion: 'v3', provider: 'fake', modelId: `fake-${behaviour}`, supportedUrls: {},
    doGenerate: () => Promise.reject(new Error('The game only streams.')),
    doStream: async ({ prompt }) => {
      if (behaviour === 'error') throw new Error('MM_FAKE_LLM=error');
      const slow = behaviour === 'slow';
      return { stream: simulateReadableStream({ chunks: answer(behaviour, JSON.stringify(prompt)), initialDelayInMs: slow ? 3000 : 100, chunkDelayInMs: slow ? 200 : 20 }) };
    },
  };
}

function answer(behaviour: Behaviour, prompt: string): Part[] {
  if (behaviour === 'empty') return [finish('stop')];
  if (behaviour === 'refuse') return [finish('content-filter')];
  // Markers only where the prompt explains them, so that the classic mode gets plain text.
  const offered = (marker: RegExp): string => prompt.match(marker)?.[0] ?? '';
  const text = `${offered(/\[guarded\]/)}这是假模型的回答。你问的这件事，我一时说不清楚。${behaviour === 'topic' ? offered(/\[tp_\w+\]/) : ''}`;
  // Three characters at a time: markers arrive in pieces, as they do from a real model.
  const pieces = (text.match(/.{1,3}/g) ?? []).map((delta): Part => ({ type: 'text-delta', id: '1', delta }));
  const start: Part = { type: 'text-start', id: '1' };
  if (behaviour === 'cut') return [start, ...pieces.slice(0, pieces.length / 2)];
  return [start, ...pieces, { type: 'text-end', id: '1' }, finish('stop')];
}

function finish(unified: 'stop' | 'content-filter'): Part {
  return {
    type: 'finish', finishReason: { unified, raw: undefined },
    usage: { inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 0, text: 0, reasoning: 0 } },
  };
}
