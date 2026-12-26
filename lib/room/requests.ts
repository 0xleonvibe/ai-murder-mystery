// What a client may send to a room. Anything else is refused before it reaches the game.

import { z } from 'zod';

import type { AskRequest, CaseAction, CaseRequest, CaseStage } from '@/types/case';

import { NAME_LENGTH, SPEECH_LENGTH } from '../limits.ts';
import { Refusal } from './errors.ts';

const BODY_LIMIT = 8 * 1024;

const id = z.string().min(1).max(64);
const requestId = z.string().min(16).max(40);
const characters = new Intl.Segmenter('zh', { granularity: 'grapheme' });
/** One line without anything invisible, cut between two characters: everybody in the room gets to see it. */
const name = z.string().transform(text => {
  const line = text.replace(/[\s\u2800]+/gu, ' ').replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{DI}]/gu, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').trim();
  return Array.from(characters.segment(line), part => part.segment).slice(0, NAME_LENGTH).join('').trim();
});
const stage: z.ZodType<CaseStage> = z.enum(['briefing', 'prologue', 'act1', 'interlude', 'act2', 'accusation', 'showdown', 'epilogue']);

const action: z.ZodType<CaseAction> = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('begin') }),
  z.strictObject({ type: z.literal('advance'), from: stage }),
  z.strictObject({ type: z.literal('visit'), sceneId: id }),
  z.strictObject({ type: z.literal('inspect'), hotspotId: id }),
  z.strictObject({ type: z.literal('examine'), pointId: id }),
  z.strictObject({ type: z.literal('meet'), characterId: id }),
  z.strictObject({ type: z.literal('ask'), topicId: id }),
  z.strictObject({ type: z.literal('show'), characterId: id, cardId: id }),
  z.strictObject({ type: z.literal('confront'), characterId: id, statementId: id, cardId: id }),
  z.strictObject({ type: z.literal('link'), deductionId: id, cardIds: z.array(id).max(10) }),
  z.strictObject({ type: z.literal('conclude'), deductionId: id, optionId: id }),
  z.strictObject({ type: z.literal('hint'), about: id.optional() }),
  z.strictObject({ type: z.literal('accuse'), culpritId: id, methodId: id, motiveId: id }),
  z.strictObject({ type: z.literal('withdraw') }),
  z.strictObject({ type: z.literal('refute'), roundId: id, cardId: id }),
  z.strictObject({ type: z.literal('retry') }),
  z.strictObject({ type: z.literal('reveal') }),
]);

export const caseRequest: z.ZodType<CaseRequest> = z.strictObject({ requestId, action });
/** Questions that are too long pass here: they are refused with a text of their own. */
export const askRequest: z.ZodType<AskRequest> = z.strictObject({ requestId, characterId: id, text: z.string(), cardId: id.optional() });
const newCaseRoom = z.strictObject({ mode: z.literal('detective'), caseId: id, hostName: name.default('') });
export const joinRequest = z.strictObject({ name: name.default('') });
export const kickRequest = z.strictObject({ publicId: id });
/** `follow`: the button named the player who has opened the next game. */
export const againRequest = z.strictObject({ follow: z.boolean() });
/** What a page says about the stream it calls by this name, see streams.ts. */
export const presenceRequest = z.strictObject({ stream: id, here: z.boolean() });

// Classic mode. Imported scenarios make up their own ids, so the game alone decides which of them exist.
const newClassicRoom = z.strictObject({
  mode: z.literal('classic'),
  caseId: id.default(''),
  hostName: name.default(''),
  flowId: z.enum(['standard', 'quick']).default('standard'),
  /** Phases end by themselves when their time is up. */
  autoAdvance: z.boolean().default(false),
  /** Played instead of the case. A scenario of the host's own, which lib/scenarios checks. */
  customScenario: z.unknown().optional(),
});
const words = z.string().transform(text => text.trim().slice(0, SPEECH_LENGTH));
export const newRoom = z.discriminatedUnion('mode', [newCaseRoom, newClassicRoom]);
export const advanceRequest = z.strictObject({ expectedPhase: z.string().optional(), force: z.boolean().default(false), auto: z.boolean().default(false) });
export const voteRequest = z.strictObject({ accusedCharacterId: z.string() });
export const searchRequest = z.strictObject({ locationId: z.string() });
export const presentRequest = z.strictObject({ clueId: z.string() });
// `id` is what the line is kept under: sent once more after a broken connection, it does not count again.
export const groupChatRequest = z.union([z.strictObject({ id: requestId, message: words }), z.strictObject({ nudge: z.literal(true) })]);
export const privateChatRequest = z.strictObject({ id: requestId, targetCharacterId: z.string(), message: words });

/** The validated JSON body. */
export async function readBody<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  return parseBody(await readText(req, BODY_LIMIT) ?? '', schema);
}

/** What the text says, provided that it is JSON and what was expected. */
export function parseBody<T>(text: string, schema: z.ZodType<T>): T {
  try {
    return schema.parse(JSON.parse(text));
  } catch {
    throw new Refusal('bad_request', '请求的格式不对。');
  }
}

/**
 * The body as text, or undefined when it has more than `limit` bytes. The excess is read all the same, but not kept: what
 * is left unread stays in the connection and blocks the next request that a browser or a proxy sends over it.
 */
export async function readText(req: Request, limit: number): Promise<string | undefined> {
  const reader = req.body?.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (let part = await reader?.read(); part?.value; part = await reader?.read()) {
    size += part.value.byteLength;
    if (size <= limit) {
      text += decoder.decode(part.value, { stream: true });
    }
  }
  return size > limit ? undefined : text + decoder.decode();
}
