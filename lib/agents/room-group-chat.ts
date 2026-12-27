// The NPCs at the table of a classic room. They answer what the players say, and they do not wait to be asked: when a phase
// of talking begins, they speak first. Everything here goes on while the players do something else, so nothing is taken for
// granted that was true a moment ago.

import { randomUUID } from 'node:crypto';

import type { Character, GamePhase, PublicMessage, Room, Scenario } from '@/types/game';

import { isCalledIn, isForAll, isNamedIn, isQuestion } from '../game-engine/accusation.ts';
import { getPhaseConfig } from '../game-engine/phase-manager.ts';
import { contribute } from '../game-engine/prepared-lines.ts';
import { answerAloud } from '../game-engine/table-talk.ts';
import type { Remark } from '../game-engine/table-talk.ts';
import { isOnline, publish, subscribe } from '../realtime/room-bus.ts';
import type { RoomEvent } from '../realtime/room-bus.ts';
import { runExclusive } from '../realtime/room-lock.ts';
import { inBackground } from '../room/errors.ts';
import { reviewAbsent } from '../room/presence.ts';
import { RateLimit } from '../room/rate-limit.ts';
import { headcount } from '../room/seats.ts';
import { getRoomScenario } from '../scenarios/registry.ts';
import { changeRoom, getRoom } from '../store/rooms.ts';
import { PACE, pause, readingTime, speakAloud } from './npc-agent.ts';
import { compactMemory } from './npc-memory.ts';
import { standInsOf } from './stand-ins.ts';

const newTables = () => ({
  /** So many turns a minute, each of a few calls to the model: this is also what a room can cost. */
  turns: new RateLimit(10, 60_000),
  /** Players also talk to each other. The NPCs only join in now and then, unless one of them is named. */
  lull: new RateLimit(1, 8_000 * PACE),
  /** The last remark in every room that has come too early for an answer. */
  heldBack: new Map<string, Remark>(),
  /** Rooms in which the NPCs are speaking first at the moment. */
  opening: new Set<string>(),
});
// Not every route shares its modules with the others, hence the global.
const { turns, lull, heldBack, opening } = ((globalThis as { __tables?: ReturnType<typeof newTables> }).__tables ??= newTables());

// ───────────────────────── answers ─────────────────────────

/** Lets the NPCs react to a remark, now or as soon as it is their turn. */
export async function answerRemark(roomId: string, said: Remark): Promise<void> {
  // Whoever has been away for too long is replaced first, so that every character answers.
  const room = reviewAbsent(roomId);
  const scenario = room && getRoomScenario(room);
  const remark = room ? { ...said, to: spokenBefore(room, said) } : said;
  if (!room || !scenario || room.currentPhase !== remark.phase || !speakersFor(room, scenario, remark).length) return;

  const isAsked = npcsOf(room, scenario).some(person => isNamedIn(remark.words, person));
  const wait = isAsked || headcount(room) < 2 ? 0 : lull.wait(roomId);
  if (wait) return holdBack(roomId, remark, wait);
  if (!turns.allow(roomId)) return publish(roomId, { type: 'npc_busy' });
  const isCounted = lull.allow(roomId);
  if (await runExclusive(roomId, () => takeTurns(roomId, scenario, remark, now => speakersFor(now, scenario, remark)))) return;
  // The model has failed. Whoever asks again must not have to wait for it.
  turns.giveBack(roomId);
  if (isCounted) lull.giveBack(roomId);
}

function holdBack(roomId: string, remark: Remark, ms: number): void {
  const isWaiting = heldBack.has(roomId);
  // Whoever only gives them the floor takes no answer away from somebody who has asked.
  if (!isWaiting || remark.words || remark.clueId) heldBack.set(roomId, remark);
  if (isWaiting) return;
  setTimeout(() => {
    const latest = heldBack.get(roomId)!;
    heldBack.delete(roomId);
    inBackground('An answer at the table', answerRemark(roomId, latest));
  }, ms).unref();
}

// ───────────────────────── who speaks ─────────────────────────

/** In one turn: how many of those who are named, how many otherwise, and how many with those who are drawn into it. */
const NAMED = 3;
const UNNAMED = 2;
const ALTOGETHER = 4;

function npcsOf({ characterControl }: Room, { characters }: Scenario): Character[] {
  return characters.filter(({ id }) => characterControl[id]?.kind === 'npc');
}

/** Whoever has said least of late comes first. */
function quietestFirst({ groupChatHistory }: Room, npcs: Character[]): Character[] {
  const recent = groupChatHistory.filter(({ role }) => role === 'npc').slice(-12);
  const linesOf = ({ id }: Character): number => recent.filter(({ characterId }) => characterId === id).length;
  return [...npcs].sort((a, b) => linesOf(a) - linesOf(b));
}

/** The NPC whose words a player has come back to at once. */
function spokenBefore({ groupChatHistory }: Room, { words, characterId }: Remark): string | undefined {
  const at = groupChatHistory.findLastIndex(line => line.role === 'player' && line.characterId === characterId && line.content === words);
  const before = groupChatHistory[at - 1];
  return before?.role === 'npc' ? before.characterId : undefined;
}

const idsOf = (people: Character[]): string[] => people.map(({ id }) => id);

function speakersFor(room: Room, scenario: Scenario, remark: Remark): string[] {
  const standIns = standInsOf(scenario);
  // 为什么？ is for whoever has just spoken, 大家说说看 is not.
  const isMeant = ({ id }: Character): boolean => id === remark.to && !isForAll(remark.words);
  const npcs = quietestFirst(room, npcsOf(room, scenario)).sort((a, b) => Number(isMeant(b)) - Number(isMeant(a)));
  if (standIns === 'vote' || !npcs.length) return [];
  const others = scenario.characters.filter(({ id }) => id !== remark.characterId);
  const called = others.filter(person => isCalledIn(remark.words, person));
  const named = called.length ? called : others.filter(person => isNamedIn(remark.words, person));
  // A player who has been asked can answer without them.
  if (named.length) return idsOf(npcs.filter(person => named.includes(person)).slice(0, NAMED));

  const clue = room.publicClues.find(({ id }) => id === remark.clueId);
  if (standIns === 'talk') {
    const concerned = npcs.filter(({ name }) => clue?.content.includes(name));
    return idsOf(clue ? [...concerned, ...npcs].slice(0, 1) : npcs.slice(0, UNNAMED));
  }
  const ready = npcs.map(({ id }) => ({ id, ...contribute(room, scenario, id, remark) }));
  const fitting = ready.filter(({ fit }) => fit > 0).sort((a, b) => b.fit - a.fit);
  if (clue) return fitting.slice(0, 1).map(({ id }) => id);
  if (fitting.length) return fitting.slice(0, UNNAMED).map(({ id }) => id);
  // Lines are few, so without anything that fits a single one has to do. In the end, somebody says that this was all.
  const isAsked = isMeant(npcs[0]) && isQuestion(remark.words);
  return [(isAsked ? ready[0] : ready.find(({ isNew }) => isNew) ?? ready[0]).id];
}

/** Those who are spoken of by an NPC, and have something new to say to it, or to defend. While everybody introduces themselves, they wait. */
function drawnIn(room: Room, scenario: Scenario, remark: Remark): string[] {
  if (remark.phase === 'INTRO') return [];
  const named = npcsOf(room, scenario).filter(person => person.id !== remark.characterId && isNamedIn(remark.words, person));
  if (standInsOf(scenario) === 'talk') return idsOf(named);
  return idsOf(named).filter(id => {
    const { fit, isNew, isDefence } = contribute(room, scenario, id, remark);
    return (isNew && fit > 0) || isDefence;
  });
}

// ───────────────────────── speaking ─────────────────────────

/** One after another, each hearing the ones before. false: not even the first of them has got a word out. */
async function takeTurns(roomId: string, scenario: Scenario, remark: Remark, speakers: (room: Room) => string[]): Promise<boolean> {
  const queue: { characterId: string; remark: Remark }[] = [];
  const add = (ids: string[], to: Remark): void => {
    const others = ids.filter(id => !queue.some(({ characterId }) => characterId === id));
    queue.push(...others.slice(0, ALTOGETHER - queue.length).map(characterId => ({ characterId, remark: to })));
  };
  const first = getRoom(roomId);
  if (first?.currentPhase === remark.phase) add(speakers(first), remark);

  let spoken = 0;
  for (const { characterId, remark: heard } of queue) {
    if (spoken) await pause(readingTime(heard.words));
    const room = await speak(roomId, scenario, characterId, heard);
    if (!room) break;
    spoken += 1;
    const said = { phase: remark.phase, words: room.groupChatHistory.at(-1)!.content, characterId };
    add(drawnIn(room, scenario, said), said);
  }
  for (const { characterId } of queue.slice(0, spoken)) await compactMemory(roomId, characterId);
  return spoken > 0 || !queue.length;
}

/** Returns the room with the line in it, or nothing when nobody has heard it. */
async function speak(roomId: string, scenario: Scenario, characterId: string, remark: Remark): Promise<Room | undefined> {
  const room = getRoom(roomId);
  if (!room || room.currentPhase !== remark.phase) return undefined;
  const line = { messageId: randomUUID(), characterId };
  // With the phase, the line is over: the players must not hear the rest of it in the next one.
  let isOver = false;
  const hangUp = subscribe(roomId, event => { isOver ||= event.type === 'phase_change'; });
  const tell = (event: RoomEvent): void => { if (!isOver) publish(roomId, event); };
  try {
    tell({ type: 'npc_start', ...line });
    const words = await speakAloud(room, scenario, characterId, remark, text => tell({ type: 'npc_chunk', ...line, text }));
    const message: PublicMessage = { id: line.messageId, role: 'npc', characterId, content: words ?? '', timestamp: Date.now() };
    const change = changeRoom<true>(roomId, current => {
      const isHeard = words && current.currentPhase === remark.phase && current.characterControl[characterId].kind === 'npc';
      return isHeard ? { next: answerAloud(current, scenario, characterId, message, remark), result: true } : { next: null };
    });
    tell(change?.result ? { type: 'npc_done', ...line, message } : { type: 'npc_error', ...line });
    return change?.result && change.room;
  } finally {
    hangUp();
  }
}

// ───────────────────────── speaking first ─────────────────────────

/** Until the card with the name of the new phase has gone. */
const PHASE_CARD_MS = 3_500;
/** With so many lines a discussion has begun, and it is up to the players. */
const OPENING_LINES = 3;

/** Whom the others wait for. In the introductions that is every NPC in turn, whatever the players say in between. */
function openersOf(room: Room, scenario: Scenario): string[] {
  const { currentPhase: phase, groupChatHistory } = room;
  const { allowsChat, allowsVoting } = getPhaseConfig(phase);
  if (!allowsChat || allowsVoting || !room.players.some(({ id }) => isOnline(room.id, id))) return [];
  if (phase === 'INTRO') {
    return idsOf(npcsOf(room, scenario).filter(({ id }) => !groupChatHistory.some(({ characterId }) => characterId === id))).slice(0, 1);
  }
  const standIns = standInsOf(scenario);
  const spoken = groupChatHistory.slice(groupChatHistory.findLastIndex(({ role, kind }) => role === 'system' && !kind) + 1);
  if (standIns === 'vote' || spoken.some(({ role }) => role === 'player') || spoken.filter(({ role }) => role === 'npc').length >= OPENING_LINES) return [];
  const silent = quietestFirst(room, npcsOf(room, scenario)).filter(({ id }) => !spoken.some(({ characterId }) => characterId === id));
  return idsOf(silent.filter(({ id }) => standIns === 'talk' || contribute(room, scenario, id, { phase, words: '' }).isNew)).slice(0, 1);
}

/**
 * Lets the NPCs begin a phase of talking. It can be called at any time: it goes on where it was left, after a restart or
 * when somebody comes back to an empty room. Every one of them takes a turn of its own, so that a player who asks something
 * is answered in between.
 */
export async function openPhase(roomId: string): Promise<void> {
  if (opening.has(roomId)) return;
  opening.add(roomId);
  try {
    let last: { phase?: GamePhase; opener?: string } = {};
    for (;;) {
      const room = getRoom(roomId);
      const scenario = room && getRoomScenario(room);
      if (!room || !scenario) return;
      const { currentPhase: phase, groupChatHistory } = room;
      const [opener] = openersOf(room, scenario);
      const isNewPhase = phase !== last.phase;
      // Should it be the turn of the same one again, the model has failed.
      if (!opener || (!isNewPhase && opener === last.opener)) return;
      await pause(isNewPhase ? PHASE_CARD_MS : readingTime(groupChatHistory.at(-1)?.content ?? ''));
      last = { phase, opener };
      await runExclusive(roomId, () => takeTurns(roomId, scenario, { phase, words: '' }, now => openersOf(now, scenario)));
    }
  } finally {
    opening.delete(roomId);
  }
}
