// Detective rooms: everything the routes can do with one. The room stores the progress, the case comes from the
// registry, and the two leave this file only as a projection for one player.

import { randomUUID } from 'node:crypto';

import type {
  ActionOutcome, ActionResponse, AskEvent, AskRequest, CaseAction, CaseCard, CaseChangedEvent, CaseFile, CaseRequest, CaseStage, CaseState,
  CaseView, Id, ScoreView, SeatedGame, ThreadEntry,
} from '@/types/case';
import type { CaseReply, Room, RoomStatus, Scenario } from '@/types/game';

import { improvise, llmMode } from '../agents/case-npc.ts';
import {
  REMARKS, applyAction, cardTitle, createCaseState, hasIn, indexCase, isCard, isInvestigating, matchTopic, projectCase, recordFreeTalk, scoreCase,
  toCaseCard,
} from '../case-engine/index.ts';
import { FLOWS } from '../game-engine/flow.ts';
import { QUESTION_LENGTH } from '../limits.ts';
import { isOnline } from '../realtime/room-bus.ts';
import { nextGameBy } from '../room/again.ts';
import { Refusal, problemFor, seatLost } from '../room/errors.ts';
import { announce, publicIdOf } from '../room/host.ts';
import { reviewAbsent } from '../room/presence.ts';
import { refuseQuestion, whileAsking } from '../room/questions.ts';
import { RateLimit } from '../room/rate-limit.ts';
import { headcount, isLed, rosterOf, wasRemoved } from '../room/seats.ts';
import { getRoomScenario } from '../scenarios/registry.ts';
import { changeRoom, createRoom, getRoom } from '../store/rooms.ts';
import { maskOptions, unmaskOptions } from './option-ids.ts';
import { getCase, listCases } from './registry.ts';
import { voiced } from './voices.ts';

// ───────────────────────── rooms ─────────────────────────

export function openCaseRoom(caseId: Id, hostName: string): Room {
  if (!getCase(caseId)) throw new Refusal('not_available', '没有这个案件。');
  return createRoom({ scenarioId: caseId, hostName: hostName || '侦探1', caseState: createCaseState() });
}

/** What somebody holding the room code may know before joining. */
export function caseRoomInfo(room: Room): { playerCount: number; led: boolean; scenarioTitle: string; stage?: CaseStage } {
  return { playerCount: headcount(room), led: isLed(room), scenarioTitle: getCase(room.scenarioId)?.file.title ?? '', stage: room.caseState?.stage };
}

// ───────────────────────── views ─────────────────────────

/** The last thing done to an answer before it is sent: the lines in it get their recordings. */
const withVoices = <T>(room: Room, answer: T): T => voiced(answer, getCase(room.scenarioId)?.voices ?? null);

/** What this player may see, or null for somebody without a seat. */
export function projectRoomCase(room: Room, playerId: string): CaseView | null {
  const bundle = getCase(room.scenarioId);
  if (!bundle || !room.caseState || !room.players.some(player => player.id === playerId)) return null;
  const view = projectCase(bundle.file, room.caseState, {
    roomId: room.id, code: room.code, rev: room.rev ?? 0, llm: llmMode(), assets: bundle.assets, rects: bundle.rects,
    nextGameBy: nextGameBy(room, playerId),
    detectives: rosterOf(room, playerId).map(player => ({
      publicId: player.publicId, name: player.name, isHost: player.id === room.hostPlayerId, isSelf: player.id === playerId,
      connected: player.id === playerId || isOnline(room.id, player.id),
    })),
  });
  return withVoices(room, maskOptions(view));
}

export function viewCaseRoom(roomId: string, playerId: string): CaseView | null {
  const room = reviewAbsent(roomId);
  return room ? projectRoomCase(room, playerId) : null;
}

const RANKS: ScoreView['rank'][] = ['S', 'A', 'B', 'C'];
const DIFFICULTY = { easy: 1, medium: 2, hard: 3 } as const;

/** Enough to recognise a game by, and the way back into it. */
function seatedGame({ id, code, updatedAt, status, caseState, currentPhase, phaseSequence = FLOWS.standard }: Room, file?: CaseFile): SeatedGame {
  const finished = status === 'finished';
  const room = { roomId: id, code, updatedAt, finished };
  if (!caseState) return { ...room, mode: 'classic', phase: currentPhase, phaseSequence };
  return { ...room, mode: 'detective', stage: caseState.stage, ...(finished && file ? { rank: scoreCase(file, caseState).rank } : {}) };
}

/** 散页: what everybody at the table may know of the script, and the way back to it. */
function looseSheet(room: Room, { theme = 'tutorial', title, description, setting, difficulty, estimatedDuration, characters }: Scenario): CaseCard {
  return {
    id: room.id, loose: true, theme, title, subtitle: '', era: setting.era, place: setting.location, blurb: description, teaser: description,
    difficulty: DIFFICULTY[difficulty], estimatedMinutes: estimatedDuration, isTutorial: false,
    suspects: characters.map(({ id, name, occupation }) => ({ id, name, title: occupation })),
    games: [seatedGame(room)],
  };
}

/**
 * The cards of the home screen, with what one browser has done so far. At the end come its games with scripts that have
 * no case here. `seats` are the seats it claims to have; those with nothing behind them any more are returned as `gone`.
 * Not the ones that a host has taken away: without its cookie, a browser would pass for a new one.
 */
export function listCaseCards(seats: { roomId: string; playerId: string | null }[]): { cards: CaseCard[]; gone: string[] } {
  const rooms: Room[] = [];
  const gone: string[] = [];
  for (const { roomId, playerId } of seats) {
    const room = playerId ? getRoom(roomId) : undefined;
    if (playerId && room && wasRemoved(room, playerId)) continue;
    if (!room?.players.some(player => player.id === playerId)) gone.push(roomId);
    // A classic room can outlive its case.
    else if (room.caseState || getRoomScenario(room)) rooms.push(room);
  }
  rooms.sort((a, b) => b.updatedAt - a.updatedAt);
  const volumes = listCases().map(({ file, assets }): CaseCard => {
    const games = rooms.filter(room => room.scenarioId === file.id && !room.customScenario).map(room => seatedGame(room, file));
    const bestRank = RANKS.find(rank => games.some(game => game.mode === 'detective' && game.rank === rank));
    return { ...toCaseCard(file, assets), ...(games.length ? { games } : {}), ...(bestRank ? { bestRank } : {}) };
  });
  const sheets = rooms.flatMap(room => (room.customScenario ? [looseSheet(room, room.customScenario)] : []));
  return { cards: [...volumes, ...sheets], gone };
}

// ───────────────────────── actions ─────────────────────────

const REPLIES_KEPT = 50;
const actionLimit = new RateLimit(120, 60_000);

const statusOf = ({ stage, truthRevealed }: CaseState): RoomStatus =>
  stage === 'briefing' ? 'lobby' : stage === 'epilogue' && truthRevealed ? 'finished' : 'in_progress';

const storedReply = (room: Room, playerId: string, requestId: string): CaseReply | undefined =>
  room.caseReplies?.find(reply => reply.requestId === requestId && reply.playerId === playerId);

/** A free question gets its second part, the topic the model recognised, under the same request. */
function remember(room: Room, reply: CaseReply): Room {
  const earlier = storedReply(room, reply.playerId, reply.requestId);
  const others = (room.caseReplies ?? []).filter(other => other !== earlier);
  const players = room.players.map(player => (player.id === reply.playerId ? { ...player, hasActed: true } : player));
  return { ...room, players, caseReplies: [...others, { ...earlier, ...reply }].slice(-REPLIES_KEPT) };
}

/** What the other players are told: a new stage above all, otherwise the first new entry of the log. */
function newsKind(before: CaseState | undefined, after: CaseState | undefined): CaseChangedEvent['kind'] {
  const known = new Set(before?.log.map(entry => entry.id));
  const kinds = (after?.log ?? []).filter(entry => !known.has(entry.id)).map(entry => entry.kind);
  return kinds.includes('stage') ? 'stage' : kinds[0] ?? 'talk';
}

export function playAction(roomId: string, playerId: string, { requestId, action }: CaseRequest): ActionResponse {
  if (!actionLimit.allow(playerId)) throw new Refusal('rate_limited', '点得太快了，等几秒再试。');
  reviewAbsent(roomId);
  return perform(roomId, playerId, requestId, action);
}

/** Looks up a resend, applies the action and stores its outcome in one step, so that nothing can be applied twice. */
function perform(roomId: string, playerId: string, requestId: string, action: CaseAction): ActionResponse {
  const change = changeRoom<ActionOutcome>(roomId, room => {
    const file = getCase(room.scenarioId)?.file;
    const player = room.players.find(member => member.id === playerId);
    if (!file || !room.caseState || !player) throw seatLost();
    const first = storedReply(room, playerId, requestId)?.outcome;
    if (first) return { next: null, result: first };
    const result = applyAction(file, room.caseState, unmaskOptions(file, roomId, action), {
      now: Date.now(), byPublicId: player.publicId, isHost: player.id === room.hostPlayerId, random: Math.random, newId: randomUUID,
    });
    if (!result.ok) throw new Refusal(result.error.code, result.error.error);
    const reply: CaseReply = { requestId, playerId, outcome: result.outcome, ...(action.type === 'ask' ? { topicId: action.topicId } : {}) };
    return { next: remember({ ...room, caseState: result.state, status: statusOf(result.state) }, reply), result: result.outcome };
  });
  const view = change && projectRoomCase(change.room, playerId);
  if (!change?.result || !view) throw seatLost();
  const { before, room, result: outcome } = change;
  if (room !== before && outcome.result !== 'noop') announce(change, playerId, newsKind(before.caseState, room.caseState));
  return { outcome: withVoices(room, outcome), view };
}

// ───────────────────────── free questions ─────────────────────────

type Send = (event: AskEvent) => void;

/**
 * Checks a free question. The function it returns does the work: it runs to its end whoever is still listening, and never
 * rejects.
 */
export function askCase(roomId: string, playerId: string, request: AskRequest): (send: Send) => Promise<void> {
  const wait = refuseQuestion(playerId);
  if (wait) throw new Refusal('rate_limited', wait);
  const room = getRoom(roomId);
  const file = room && getCase(room.scenarioId)?.file;
  if (!room?.caseState || !file || !publicIdOf(room, playerId)) throw seatLost();
  const { caseState } = room;
  const first = storedReply(room, playerId, request.requestId);
  if (!first) checkQuestion(file, caseState, request);
  return send => whileAsking(playerId, request.characterId, async () => {
    try {
      if (first) repeatAnswer(room, playerId, first, send);
      else await answerQuestion(file, caseState, roomId, playerId, request, send);
    } catch (cause) {
      send({ type: 'error', message: problemFor('Free question', cause).error });
    }
  });
}

function checkQuestion(file: CaseFile, state: CaseState, { characterId, cardId, text }: AskRequest): void {
  const index = indexCase(file);
  const has = hasIn(state);
  if (!isInvestigating(state.stage)) throw new Refusal('wrong_stage', '现在不是问话的时候。');
  if (!index.characters.has(characterId) || !has(characterId)) throw new Refusal('not_available', '你们还没打过照面。');
  if (cardId !== undefined && (!isCard(index, cardId) || !has(cardId))) throw new Refusal('not_available', '你手里没有这张卡。');
  if (text.length > QUESTION_LENGTH) throw new Refusal('bad_request', `太长了，一次最多问${QUESTION_LENGTH}个字。`);
  if (!text.trim() && cardId === undefined) throw new Refusal('bad_request', '还没写要问什么。');
}

async function answerQuestion(file: CaseFile, state: CaseState, roomId: string, playerId: string, request: AskRequest, send: Send): Promise<void> {
  const { requestId, characterId, cardId } = request;
  const question = request.text.trim();
  const playTopic = (topicId: Id): void => send({ type: 'authored', topicId, response: perform(roomId, playerId, requestId, { type: 'ask', topicId }) });

  const topic = matchTopic(file, state, characterId, question);
  if (topic && (!topic.asked || llmMode() === 'offline')) return playTopic(topic.topicId);

  const reply = await improvise({ file, state, characterId, question, cardId }, send);
  const change = changeRoom<ThreadEntry>(roomId, room => {
    const byPublicId = publicIdOf(room, playerId);
    if (!room.caseState || !byPublicId) return { next: null };
    const now = Date.now();
    const index = indexCase(file);
    const deflections = index.characters.get(characterId)?.deflections ?? [];
    const talk = recordFreeTalk(room.caseState, {
      characterId, cardId,
      question: question || `（出示「${cardTitle(index, cardId ?? '')}」）`,
      answer: reply.ok
        ? { speaker: characterId, text: reply.text, emotion: reply.emotion }
        : deflections[room.caseState.counters.freeQuestions % deflections.length],
    }, { now, byPublicId, newId: randomUUID });
    // Somebody who has only shown a card has not asked anything yet.
    if (!reply.ok && question) talk.state.threads[characterId].push({ id: randomUUID(), speaker: file.assistant.id, text: REMARKS.askAgain, at: now });
    return { next: remember({ ...room, caseState: talk.state }, { requestId, playerId, entry: talk.entry }), result: talk.entry };
  });
  const view = change && projectRoomCase(change.room, playerId);
  if (!change?.result || !view) throw seatLost();
  announce(change, playerId);
  send({ type: 'done', entry: withVoices(change.room, change.result), view });
  if (!reply.ok || !reply.topicId) return;
  try {
    playTopic(reply.topicId);
  } catch (cause) {
    // The answer stands without it, should the host have moved on to a stage where nobody can be questioned.
    if (!(cause instanceof Refusal)) throw cause;
  }
}

function repeatAnswer(room: Room, playerId: string, { entry, outcome, topicId }: CaseReply, send: Send): void {
  const view = projectRoomCase(room, playerId);
  if (!view) throw seatLost();
  if (entry) send({ type: 'done', entry: withVoices(room, entry), view });
  if (outcome && topicId) send({ type: 'authored', topicId, response: { outcome: withVoices(room, outcome), view } });
}
