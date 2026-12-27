// What leaves the server of a classic room. Everything is put together field by field: whoever adds something to a room or
// a scenario has to decide here whether the players may see it. The solution is only attached once the votes are counted.

import { standInsOf } from '../agents/stand-ins.ts';
import { prerequisitesOf } from '../clues.ts';
import { FLOWS, minutesOf } from '../game-engine/flow.ts';
import { openLocations, searchesEach, searchesOf, unfinishedPlaces } from '../game-engine/room-investigation.ts';
import { knownTo } from '../game-engine/suspicion.ts';
import { connectedHumanVoteState, owesVote } from '../game-engine/votes.ts';
import { nextGameBy } from '../room/again.ts';
import { awaitedBy } from '../room/questions.ts';
import { buildReveal, toScript } from './reveal.ts';
import { testimonyOf } from './testimony.ts';
import type {
  Character,
  CharacterPublic,
  ChatMessage,
  ClassicInvitation,
  Clue,
  ClueView,
  GamePhase,
  Player,
  PlayerRoomView,
  PublicMessage,
  PublicPlayer,
  Room,
  Scenario,
  ScenarioPublic,
} from '@/types/game';

/**
 * A message as `viewerId` reads it, or as everybody does. The others get to know who has written it by the public id: the
 * real one opens the seat and stays here. A note is for those who have not found the thing, and does not say who has.
 */
export function toPublicMessage({ id, role, characterId, playerId, content, kind, clueId, place, by, timestamp }: ChatMessage, { players }: Room, viewerId?: string): PublicMessage {
  if (kind === 'note') {
    const isYours = playerId !== undefined && playerId === viewerId;
    return { id, role, content: isYours ? `你在${place}收起了一样东西，别人只知道有人找到了什么。` : content, kind, place, timestamp };
  }
  const authorPublicId = playerId && players.find(player => player.id === playerId)?.publicId;
  return { id, role, characterId, authorPublicId, content, kind, clueId, place, by, timestamp };
}

/** Without `significance` and the round, which are for whoever wrote the scenario. */
export function toClueView({ id, content, type, picture, foundAt }: Clue): ClueView {
  return { id, content, type, picture, foundAt };
}

function toCharacterPublic({ id, name, age, occupation, portrait, publicInfo, relationships }: Character): CharacterPublic {
  const publicRelations = relationships.map(({ characterId, publicRelation }) => ({ characterId, publicRelation }));
  return { id, name, age, occupation, portrait, publicInfo, publicRelations };
}

/** `sequence`: the phases that are played, which share the time. */
export function toScenarioPublic(scenario: Scenario, sequence: readonly GamePhase[] = FLOWS.standard): ScenarioPublic {
  const { id, theme, title, description, playerCount, difficulty, estimatedDuration, setting, characters, locations, timeline } = scenario;
  const { victim, causeOfDeath, timeOfDeath, crimeScene } = scenario.case;
  return {
    id, theme, title, description, playerCount, difficulty, estimatedDuration, setting,
    case: { victim, causeOfDeath, timeOfDeath, crimeScene },
    characters: characters.map(toCharacterPublic),
    locations: locations.map(({ id, name, description, picture }) => ({ id, name, description, picture })),
    cluesLeadOn: locations.some(({ clues }) => clues.some(clue => prerequisitesOf(clue).length > 0)),
    timeline: timeline.filter(event => event.isPublicKnowledge),
    phaseDurations: minutesOf(scenario, sequence),
  };
}

/** For somebody who has the code of a room and no seat in it. */
export function toInvitation({ players }: Room, { title, description, theme, setting, characters }: Scenario): ClassicInvitation {
  return { playerCount: players.length, seatCount: characters.length, scenarioTitle: title, description, theme, picture: setting.picture };
}

function toPublicPlayer({ id, publicId, name, isHost, connected, assignedCharacterId }: Player, viewerId: string, { characterControl }: Room): PublicPlayer {
  const controlledByNpc = Boolean(assignedCharacterId) && characterControl[assignedCharacterId!]?.kind === 'npc';
  return { publicId, name, isHost, connected, assignedCharacterId, controlledByNpc, isSelf: id === viewerId };
}

/**
 * The private talk of a player, by the character at the other end. Two players write to each other in a thread of their own
 * each, which are read as one. Nobody gets to see a thread between two others.
 */
function privateChatsOf(room: Room, { id: viewerId, assignedCharacterId }: Player): Record<string, PublicMessage[]> {
  const chats: Record<string, PublicMessage[]> = {};
  for (const [key, messages] of Object.entries(room.privateChats)) {
    // The first colon divides them: the ids of an imported scenario may contain more.
    const cut = key.indexOf(':');
    const [from, to] = [key.slice(0, cut), key.slice(cut + 1)];
    const other = from === viewerId ? to : to === assignedCharacterId ? room.players.find(({ id }) => id === from)?.assignedCharacterId : undefined;
    if (other) chats[other] = [...(chats[other] ?? []), ...messages.map(message => toPublicMessage(message, room, viewerId))];
  }
  for (const chat of Object.values(chats)) chat.sort((a, b) => a.timestamp - b.timestamp);
  return chats;
}

/** Everything that one player may see of a room. */
export function projectRoomForPlayer(room: Room, scenario: Scenario, playerId: string): PlayerRoomView | null {
  const you = room.players.find(({ id }) => id === playerId);
  if (!you) return null;
  const { publicId, name, assignedCharacterId } = you;
  const yourCharacter = scenario.characters.find(({ id }) => id === assignedCharacterId);
  const phaseSequence = room.phaseSequence ?? FLOWS.standard;
  return {
    room: {
      id: room.id,
      code: room.code,
      rev: room.rev ?? 0,
      status: room.status,
      currentPhase: room.currentPhase,
      round: room.round,
      phaseSequence,
      autoAdvance: room.autoAdvance,
      phaseDeadline: room.phaseDeadline,
      nextGameBy: nextGameBy(room, playerId),
      hostPublicId: room.players.find(({ id }) => id === room.hostPlayerId)?.publicId ?? '',
      players: room.players.map(player => toPublicPlayer(player, playerId, room)),
      publicClues: room.publicClues.map(toClueView),
      yourClues: (room.discoveredClues[playerId] ?? []).map(toClueView),
      groupChatHistory: room.groupChatHistory.map(message => toPublicMessage(message, room, playerId)),
      yourPrivateChats: privateChatsOf(room, you),
      awaiting: awaitedBy(playerId),
      standIns: standInsOf(scenario),
      investigationBudget: searchesEach(room, scenario),
      yourSearches: searchesOf(room, playerId),
      unfinishedPlaces: unfinishedPlaces(room, scenario, playerId),
      voteCount: Object.keys(room.votes).length,
      youVotedFor: room.votes[playerId],
      ...connectedHumanVoteState(room),
      standInsVoted: !scenario.characters.some(({ id }) => owesVote(room, id)),
      voteRevoteCount: room.voteRevoteCount ?? 0,
      runoff: room.runoff,
    },
    you: { publicId, name, assignedCharacterId },
    scenario: toScenarioPublic({ ...scenario, locations: openLocations(room, scenario) }, phaseSequence),
    yourCharacter: yourCharacter ? toScript(yourCharacter, testimonyOf(yourCharacter, scenario, knownTo(room, scenario, playerId))) : null,
    reveal: room.currentPhase === 'REVEAL' ? buildReveal(room, scenario, playerId) : undefined,
  };
}
