// The only way to a language model. Whatever goes wrong comes back as a reason, never as an exception.

import { anthropic } from '@ai-sdk/anthropic';
import type { AnthropicLanguageModelOptions } from '@ai-sdk/anthropic';
import { google } from '@ai-sdk/google';
import type { GoogleLanguageModelOptions } from '@ai-sdk/google';
import { streamText } from 'ai';
import type { FinishReason, LanguageModel, ModelMessage, ProviderMetadata } from 'ai';

import { RateLimit } from '../room/rate-limit.ts';
import { fakeModel } from './fake-model.ts';

interface LLMRequest {
  system: string;
  /** The last one must come from the user. */
  messages: ModelMessage[];
}

/**
 * offline: no API key. busy: all players together have asked too much. timeout: the provider went silent. refused: its
 * safety rules stopped the reply. empty: it ended without a word. failed: everything else, including a reply that broke
 * off halfway.
 */
export type LLMFailure = 'offline' | 'busy' | 'timeout' | 'failed' | 'empty' | 'refused';

type LLMReply = { ok: true; text: string } | { ok: false; reason: LLMFailure };

const API_KEYS = { google: 'GOOGLE_GENERATIVE_AI_API_KEY', anthropic: 'ANTHROPIC_API_KEY' } as const;
type Provider = keyof typeof API_KEYS;
/** In order of preference. */
const PROVIDERS: Provider[] = ['google', 'anthropic'];

interface ModelSettings {
  /** Hidden thinking counts as well, hence far more than a few sentences need. */
  maxOutputTokens: number;
  providerOptions?: ProviderMetadata;
}

// Never add temperature, topP or topK: the current models answer them with an error.
const GEMINI: ModelSettings = {
  maxOutputTokens: 800,
  providerOptions: { google: { thinkingConfig: { thinkingLevel: 'minimal' } } satisfies GoogleLanguageModelOptions },
};
const SETTINGS: Record<string, ModelSettings> = {
  'gemini-3.5-flash-lite': GEMINI,
  'gemini-helium': GEMINI,
  'claude-haiku-5-5': {
    maxOutputTokens: 800,
    providerOptions: { anthropic: { thinking: { type: 'disabled' }, effort: 'low' } satisfies AnthropicLanguageModelOptions },
  },
  // Its thinking cannot be turned off, so it needs the room.
  'claude-sonnet-5-6': { maxOutputTokens: 2048, providerOptions: { anthropic: { effort: 'low' } satisfies AnthropicLanguageModelOptions } },
};
/** For any other id from the environment: options differ between models, and an unknown one is an error. */
const OTHER_MODEL: ModelSettings = { maxOutputTokens: 2048 };

const hasKey = (provider: Provider): boolean => Boolean(process.env[API_KEYS[provider]]);

/** LLM_PROVIDER decides, even if its key is missing. Without it, the provider that has a key. */
function chosenProvider(): Provider {
  const wanted = process.env.LLM_PROVIDER?.toLowerCase();
  return PROVIDERS.find(name => name === wanted) ?? PROVIDERS.find(hasKey) ?? PROVIDERS[0];
}

function currentModel(): { id: string; model: LanguageModel; settings?: ModelSettings } | undefined {
  const fake = fakeModel();
  if (fake) return { id: fake.modelId, model: fake };
  const provider = chosenProvider();
  if (!hasKey(provider)) return undefined;
  const id = provider === 'google' ? process.env.GOOGLE_MODEL || 'gemini-3.5-flash-lite' : process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5';
  return { id, model: provider === 'google' ? google(id) : anthropic(id), settings: SETTINGS[id] ?? OTHER_MODEL };
}

export const isLLMConfigured = (): boolean => Boolean(currentModel());

export const currentModelId = (): string | undefined => currentModel()?.id;

const CALLS_PER_MINUTE = 60;
/** Every player has a limit as well, but anybody can open more rooms and sit down in them. This one bounds the bill. */
const calls = new RateLimit(CALLS_PER_MINUTE, 60_000);

let missingKeyReported = false;
function reportMissingKey(): void {
  if (missingKeyReported) return;
  missingKeyReported = true;
  const other = PROVIDERS.find(hasKey);
  console.warn(other
    ? `[llm] LLM_PROVIDER=${chosenProvider()} has no API key, but ${other} has one. Characters only have their prepared lines.`
    : '[llm] No API key is set. Characters only have their prepared lines.');
}

/**
 * Asks the model and never throws. `onText` gets the words as they arrive; they stand only if the result is `ok`, so a
 * caller that shows them has to replace them otherwise.
 */
export async function generateReply(request: LLMRequest, onText?: (text: string) => void): Promise<LLMReply> {
  const current = currentModel();
  if (!current) {
    reportMissingKey();
    return { ok: false, reason: 'offline' };
  }
  if (!calls.allow('all')) {
    console.warn(`[llm] ${current.id}: busy (${CALLS_PER_MINUTE} calls in the last minute)`);
    return { ok: false, reason: 'busy' };
  }
  let text = '';
  let finish: FinishReason | undefined;
  let failure: LLMFailure | undefined;
  let cause: unknown;
  try {
    const { fullStream } = streamText({
      ...request, model: current.model, ...current.settings,
      maxRetries: 0, timeout: { totalMs: 15_000, chunkMs: 8_000 },
      // By default the SDK prints the error object, which contains the whole prompt.
      onError: () => {},
    });
    // `textStream` would hide every one of these endings behind an empty reply.
    for await (const part of fullStream) {
      if (part.type === 'text-delta') {
        text += part.text;
        onText?.(part.text);
      } else if (part.type === 'finish') {
        finish = part.finishReason;
      } else if (part.type === 'abort') {
        failure = 'timeout';
      } else if (part.type === 'error') {
        failure = 'failed';
        cause = part.error;
      }
    }
  } catch (error) {
    failure = 'failed';
    cause = error;
  }
  if (!failure) {
    if (finish === 'stop' && text.trim()) return { ok: true, text: text.trim() };
    failure = finish === 'content-filter' ? 'refused' : finish === 'stop' ? 'empty' : 'failed';
  }
  console.warn(`[llm] ${current.id}: ${failure} (${describe(cause) || finish || 'no answer'})`);
  return { ok: false, reason: failure };
}

/** Name and status only. The rest of an error object repeats the prompt. */
function describe(error: unknown): string {
  const { name, type, statusCode } = (error ?? {}) as { name?: string; type?: string; statusCode?: number };
  return [name ?? type, statusCode].filter(Boolean).join(' ');
}
