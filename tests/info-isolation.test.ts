// Regression tests for the multiplayer foundation:
//   - SQLite room store: persistence + atomic read-modify-write
//   - Per-player projection: information isolation (KI-001) — the game's #1 rule
// Run: npm test   (node --experimental-strip-types; no extra deps)

process.env.DATABASE_PATH = ':memory:';
process.env.ROOM_AUTH_SECRET ??= 'test-secret-for-seat-auth';
// Force the offline path everywhere in this file (no live LLM calls): the C10 compaction check below
// must take its no-LLM last-N join fallback.
delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
delete process.env.ANTHROPIC_API_KEY;

import type { RoomEvent } from '../lib/realtime/room-bus.ts';
import type { ChatMessage, Room } from '@/types/game';

const { check, finish } = await import('./support/check.ts');
const { createRoom, getRoom, getRoomByCode, updateRoom } = await import('../lib/store/rooms.ts');
const { projectRoomForPlayer, toInvitation, toScenarioPublic } = await import('../lib/scenarios/projection.ts');
const { takeOverSeatAsNpc } = await import('../lib/game-engine/room-engine.ts');
const { compactMemory } = await import('../lib/agents/npc-memory.ts');
const { publish, subscribe, markConnected, markDisconnected } = await import('../lib/realtime/room-bus.ts');
const { tellLines } = await import('../lib/room/news.ts');

console.log('SQLite room store:');
const room = createRoom({ scenarioId: 'x', hostName: 'Alice' });
check('createRoom returns id + 5-char code', Boolean(room.id) && /^[A-Z2-9]{5}$/.test(room.code));
check('getRoom round-trips', getRoom(room.id)?.id === room.id);
check('getRoomByCode is case-insensitive', getRoomByCode(room.code.toLowerCase())?.id === room.id);
check('host player present and isHost', room.players.length === 1 && room.players[0].isHost === true);
for (let i = 0; i < 50; i += 1) {
  updateRoom(room.id, current => ({ ...current, votes: { ...current.votes, [`p${i}`]: 'x' } }));
}
check('updateRoom persists all 50 mutations atomically', Object.keys(getRoom(room.id)!.votes).length === 50);
check('updateRoom on missing id returns undefined', updateRoom('nope', current => current) === undefined);

console.log('Projection information isolation:');
const scenario = {
  id: 'x', title: 'T', description: 'D', playerCount: { min: 1, max: 2 }, difficulty: 'medium',
  estimatedDuration: 60,
  setting: { era: 'e', location: 'l', atmosphere: 'a', backgroundStory: 'b' },
  case: {
    victim: 'V', causeOfDeath: 'C', timeOfDeath: '00:00', crimeScene: 'study',
    truth: 'SECRET-TRUTH', murderMethod: 'SECRET-METHOD', motive: 'SECRET-MOTIVE',
  },
  characters: [
    {
      id: 'killer', name: 'K', age: 40, occupation: 'o', personality: 'p', speakingStyle: 's',
      publicInfo: 'pub', privateScript: 'SECRET-SCRIPT-K', isKiller: true,
      relationships: [{ characterId: 'other', publicRelation: 'pubrel', privateRelation: 'SECRET-REL' }],
      objectives: [{ description: 'o', type: 'primary', isSecret: true }],
      alibi: { claimed: 'claimed', truth: 'SECRET-ALIBI' }, secrets: ['SECRET-1'],
    },
    {
      id: 'other', name: 'O', age: 30, occupation: 'o', personality: 'p', speakingStyle: 's',
      publicInfo: 'pub2', privateScript: 'SECRET-SCRIPT-O', isKiller: false,
      relationships: [], objectives: [{ description: 'o', type: 'primary', isSecret: false }],
      alibi: { claimed: 'c', truth: 'SECRET-ALIBI-O' }, secrets: ['SECRET-2'],
    },
  ],
  locations: [{
    id: 'study', name: '书房', description: 'd',
    clues: [{ id: 'c1', content: 'clue', type: 'public', significance: 'SECRET-SIGNIFICANCE', availableInRound: 1 }],
  }],
  timeline: [
    { time: '00:00', event: 'PUBLIC-EVENT', involvedCharacters: [], isPublicKnowledge: true },
    { time: '00:05', event: 'SECRET-EVENT', involvedCharacters: [], isPublicKnowledge: false },
  ],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;

const pub = JSON.stringify(toScenarioPublic(scenario));
check('hides case.truth/method/motive', !pub.includes('SECRET-TRUTH') && !pub.includes('SECRET-METHOD') && !pub.includes('SECRET-MOTIVE'));
check('hides privateScript', !pub.includes('SECRET-SCRIPT'));
check('hides isKiller flag', !JSON.stringify(toScenarioPublic(scenario).characters).includes('isKiller'));
check('hides alibi.truth + secrets', !pub.includes('SECRET-ALIBI') && !pub.includes('SECRET-1'));
check('hides privateRelation', !pub.includes('SECRET-REL'));
check('hides clue.significance', !pub.includes('SECRET-SIGNIFICANCE'));
check('drops non-public timeline events', pub.includes('PUBLIC-EVENT') && !pub.includes('SECRET-EVENT'));
check('public locations carry no clues', toScenarioPublic(scenario).locations.every(location => !('clues' in location)));
const linked = structuredClone(scenario);
linked.locations[0].clues.push({ id: 'c2', content: 'clue', type: 'private', significance: 's', availableInRound: 1, prerequisite: 'c1' });
check('it says that clues lead on, but not which', toScenarioPublic(linked).cluesLeadOn && !toScenarioPublic(scenario).cluesLeadOn && !/"(prerequisite|c1|c2)"/.test(JSON.stringify(toScenarioPublic(linked))));
const invitation = toInvitation(room, { ...scenario, theme: 'tang', setting: { ...scenario.setting, picture: { src: '/p.webp', w: 1, h: 1 } } });
check('whoever has the code learns what the case is about, and nothing else', JSON.stringify(invitation)
  === JSON.stringify({ playerCount: 1, seatCount: 2, scenarioTitle: 'T', description: 'D', theme: 'tang', picture: { src: '/p.webp', w: 1, h: 1 } }));

const playing = {
  ...getRoom(room.id)!,
  status: 'in_progress', currentPhase: 'DISCUSSION_1',
  players: [{ ...getRoom(room.id)!.players[0], assignedCharacterId: 'killer' }],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;
const playerId = playing.players[0].id;
const view = projectRoomForPlayer(playing, scenario, playerId)!;
const viewBlob = JSON.stringify(view);
check('own character private script is visible to its player', view.yourCharacter?.privateScript === 'SECRET-SCRIPT-K');
check('other character private script is NOT leaked', !viewBlob.includes('SECRET-SCRIPT-O'));
check('case.truth is NOT leaked pre-reveal', !viewBlob.includes('SECRET-TRUTH'));
check('no reveal payload pre-reveal', view.reveal === undefined);

const reveal = projectRoomForPlayer({ ...playing, currentPhase: 'REVEAL' }, scenario, playerId)!;
check('REVEAL exposes truth + killer id', reveal.reveal?.truth === 'SECRET-TRUTH' && reveal.reveal?.killerCharacterId === 'killer');

console.log('F2-tail UGC custom-scenario room projects with the SAME isolation (customScenario is server-only):');
// A room that imported a custom scenario stores the FULL object (incl. secrets) on room.customScenario.
// The projection resolves the scenario via getRoomScenario at the ROUTE (passed in as `scenario` here) and
// builds the view field-by-field — it NEVER spreads `room`, so customScenario must not appear in the view,
// and a custom-scenario room must leak no more than a built-in one. Requester plays 'killer', so their OWN
// SECRET-SCRIPT-K legitimately appears in yourCharacter — assert on the secrets that must NEVER leak.
const customRoom = {
  ...playing,
  customScenario: scenario, // server-only: the full imported scenario, carrying every secret
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;
const customView = projectRoomForPlayer(customRoom, scenario, playerId)!;
const customBlob = JSON.stringify(customView);
check('UGC: customScenario (the server-only imported object) never appears in the projection', !customBlob.includes('customScenario'));
check('UGC: another character private script never leaks from a custom-scenario room', !customBlob.includes('SECRET-SCRIPT-O'));
check('UGC: case.truth never leaks from a custom-scenario room pre-reveal', !customBlob.includes('SECRET-TRUTH'));
check('UGC: clue.significance never leaks from a custom-scenario room', !customBlob.includes('SECRET-SIGNIFICANCE'));
check('UGC: the requester still sees their OWN character private script (same as a built-in room)', customView.yourCharacter?.privateScript === 'SECRET-SCRIPT-K');

console.log('Projected roster hides real player ids (KI-034):');
// Two-member room: Alice (host) requests /state; Bob is the other player.
const twoPlayerRoom = {
  ...getRoom(room.id)!,
  status: 'in_progress',
  currentPhase: 'DISCUSSION_1',
  players: [
    { id: 'AUTH-ID-ALICE', publicId: 'pub-alice', name: 'Alice', isHost: true, connected: true, joinedAt: 1, assignedCharacterId: 'killer' },
    { id: 'AUTH-ID-BOB', publicId: 'pub-bob', name: 'Bob', isHost: false, connected: true, joinedAt: 2, assignedCharacterId: 'other' },
  ],
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;
const aliceRoster = projectRoomForPlayer(twoPlayerRoom, scenario, 'AUTH-ID-ALICE')!.room.players;
const rosterBlob = JSON.stringify(aliceRoster);
check("projected players[] never leak another player's real auth id", !rosterBlob.includes('AUTH-ID-BOB'));
check('projected players[] carry no real auth ids at all', !rosterBlob.includes('AUTH-ID-ALICE') && !rosterBlob.includes('AUTH-ID-BOB'));
check('projected players[] expose publicId as the render key', aliceRoster.every(p => Boolean(p.publicId)) && aliceRoster.some(p => p.publicId === 'pub-bob'));
check('isSelf marks the requester and only the requester', aliceRoster.filter(p => p.isSelf).length === 1 && aliceRoster.find(p => p.publicId === 'pub-alice')?.isSelf === true && aliceRoster.find(p => p.publicId === 'pub-bob')?.isSelf === false);

console.log('Chat messages never leak a real playerId (KI-066):');
// Alice requests /state on a room where both Alice and Bob have spoken in group chat, plus Alice has a
// private thread. The stored messages carry real (secret) playerIds; the projection must strip them and
// expose only the author's publicId.
const chatRoom = {
  ...twoPlayerRoom,
  groupChatHistory: [
    { id: 'gm1', role: 'player', characterId: 'other', playerId: 'AUTH-ID-BOB', content: 'bob line', timestamp: 1 },
    { id: 'gm2', role: 'player', characterId: 'killer', playerId: 'AUTH-ID-ALICE', content: 'alice line', timestamp: 2 },
    { id: 'gm3', role: 'gm', content: 'narration', timestamp: 3 },
  ],
  privateChats: {
    'AUTH-ID-ALICE:other': [
      { id: 'p1', role: 'player', characterId: 'other', playerId: 'AUTH-ID-ALICE', content: 'alice private', timestamp: 4 },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;
const aliceChatView = projectRoomForPlayer(chatRoom, scenario, 'AUTH-ID-ALICE')!;
check('KI-066: no real playerId anywhere in the view, not even the own one', !JSON.stringify(aliceChatView).includes('AUTH-ID-'));
check('of the viewer, it says who that is and nothing else', JSON.stringify(aliceChatView.you) === '{"publicId":"pub-alice","name":"Alice","assignedCharacterId":"killer"}', JSON.stringify(aliceChatView.you));
const bobMsg = aliceChatView.room.groupChatHistory.find(m => m.id === 'gm1')!;
const aliceMsg = aliceChatView.room.groupChatHistory.find(m => m.id === 'gm2')!;
check("KI-066: another member's group message resolves to their publicId", bobMsg.authorPublicId === 'pub-bob');
check('KI-066: own group message resolves to own publicId', aliceMsg.authorPublicId === 'pub-alice');
const gmMsg = aliceChatView.room.groupChatHistory.find(m => m.id === 'gm3')!;
check('KI-066: non-human (gm) message passes through untouched', gmMsg.authorPublicId === undefined && gmMsg.content === 'narration');
check('KI-066: private message resolves to the author publicId', aliceChatView.room.yourPrivateChats['other']?.[0]?.authorPublicId === 'pub-alice');
{
  // The same lines also reach everybody at once, through the event stream.
  const heard: RoomEvent[] = [];
  const hangUp = subscribe(chatRoom.id, event => heard.push(event));
  const note: ChatMessage = { id: 'gm4', role: 'system', kind: 'note', playerId: 'AUTH-ID-BOB', place: '书房', content: 'NOTE', timestamp: 4 };
  tellLines({ before: { ...chatRoom, groupChatHistory: [] }, room: { ...chatRoom, groupChatHistory: [...chatRoom.groupChatHistory, note] } });
  hangUp();
  const lines = heard.map(event => (event.type === 'group_message' ? event.message : null));
  check('the stream says who has spoken without their secret id', lines.map(line => line?.authorPublicId).join() === 'pub-bob,pub-alice,' && !JSON.stringify(heard).includes('AUTH-ID-'), JSON.stringify(heard));
  check('that somebody has found something is told with the view, as it reads differently to whom it was', lines.length === 3 && !JSON.stringify(heard).includes('NOTE'));
}

console.log('Human↔human private chat merge + isolation (F5):');
// Alice (char 'killer') and Bob (char 'other') privately message each other. Each direction is stored in
// the sender's own thread; the projection must merge both into one conversation keyed by the COUNTERPART
// character, sorted by time, with counterpart messages sanitized (no real playerId).
const f5Room = {
  ...twoPlayerRoom,
  privateChats: {
    'AUTH-ID-ALICE:other': [
      { id: 'a1', role: 'player', characterId: 'other', playerId: 'AUTH-ID-ALICE', content: 'ALICE-TO-BOB', timestamp: 2 },
    ],
    'AUTH-ID-BOB:killer': [
      { id: 'b1', role: 'player', characterId: 'killer', playerId: 'AUTH-ID-BOB', content: 'BOB-TO-ALICE', timestamp: 1 },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;
const aliceF5 = projectRoomForPlayer(f5Room, scenario, 'AUTH-ID-ALICE')!;
const aliceThread = aliceF5.room.yourPrivateChats['other'] ?? [];
check('F5: outgoing + incoming merge into one conversation, sorted by time',
  aliceThread.length === 2 && aliceThread[0].content === 'BOB-TO-ALICE' && aliceThread[1].content === 'ALICE-TO-BOB');
check('F5: incoming human message is sanitized (publicId author, no real playerId)',
  aliceThread.find(m => m.content === 'BOB-TO-ALICE')?.authorPublicId === 'pub-bob' && !JSON.stringify(aliceThread).includes('AUTH-ID-BOB'));
check('F5: own message in the merged thread carries own publicId',
  aliceThread.find(m => m.content === 'ALICE-TO-BOB')?.authorPublicId === 'pub-alice');
const bobThread = projectRoomForPlayer(f5Room, scenario, 'AUTH-ID-BOB')!.room.yourPrivateChats['killer'] ?? [];
check('F5: the counterpart sees the same conversation (no real playerId either)',
  bobThread.length === 2 && !JSON.stringify(bobThread).includes('AUTH-ID-ALICE'));
// A third party's private thread to Bob's character must never surface to the unrelated Alice.
const f5GhostRoom = {
  ...f5Room,
  privateChats: {
    ...f5Room.privateChats,
    'GHOST-PLAYER:other': [
      { id: 'g1', role: 'player', characterId: 'other', playerId: 'GHOST-PLAYER', content: 'THIRD-PARTY-SECRET', timestamp: 5 },
    ],
  },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;
const aliceGhost = projectRoomForPlayer(f5GhostRoom, scenario, 'AUTH-ID-ALICE')!;
check("F5: a third party's private thread never surfaces to an unrelated player",
  !JSON.stringify(aliceGhost.room.yourPrivateChats).includes('THIRD-PARTY-SECRET'));

console.log('Seat auth tokens (KI-034):');
const { signToken, verifyToken } = await import('../lib/room/auth.ts');
const validToken = signToken('room-1', 'player-A');
check('verifyToken returns the playerId for a valid token', verifyToken('room-1', validToken) === 'player-A');
check('verifyToken rejects a valid token replayed against a different room', verifyToken('room-2', validToken) === null);
const foreignToken = signToken('room-1', 'player-B');
const tamperedToken = `player-A.${foreignToken.slice(foreignToken.indexOf('.') + 1)}`;
check('verifyToken rejects a tampered/foreign token (claim player-A with player-B signature)', verifyToken('room-1', tamperedToken) === null);
check('verifyToken rejects empty and malformed tokens', verifyToken('room-1', '') === null && verifyToken('room-1', 'garbage') === null && verifyToken('room-1', undefined) === null);

console.log('NPC system prompt (KI-037 public facts / KI-040 injection guard):');
const { buildNPCSystemPrompt } = await import('../lib/agents/prompts/npc-base.ts');
const { initializeMemory, appendConversation } = await import('../lib/game-engine/memory-manager.ts');
/** The prompt of the culprit, at a table where something has happened. */
const promptOf = (change: Partial<Room> = {}): string =>
  buildNPCSystemPrompt({ ...playing, characterMemories: { killer: initializeMemory(scenario.characters[0]) }, ...change }, scenario, scenario.characters[0]);
const npcPrompt = promptOf();
// KI-037 — the public case facts every human already sees must be in the NPC prompt.
check('prompt has 案件公开事实 section', npcPrompt.includes('案件公开事实'));
check('prompt has public victim/scene/time', npcPrompt.includes('study') && npcPrompt.includes('00:00'));
check('prompt has public background story', npcPrompt.includes('背景故事'));
check('prompt has public timeline event', npcPrompt.includes('PUBLIC-EVENT'));
check('prompt has own claimed alibi', npcPrompt.includes('claimed') && npcPrompt.includes('不在场证明'));
// KI-040 — the injection guard + player-speech delimiter must be present.
check('prompt has injection guard section', npcPrompt.includes('安全与角色守则'));
check('guard references <玩家发言> delimiter', npcPrompt.includes('<玩家发言>'));
check('guard warns about fake 主持人 + REVEAL', npcPrompt.includes('主持人') && npcPrompt.includes('REVEAL'));
// Isolation — the built prompt must NEVER leak the solution or another character's secrets.
check('prompt hides case.truth/method/motive', !npcPrompt.includes('SECRET-TRUTH') && !npcPrompt.includes('SECRET-METHOD') && !npcPrompt.includes('SECRET-MOTIVE'));
check('prompt hides own alibi.truth', !npcPrompt.includes('SECRET-ALIBI'));
check('prompt hides other character private script', !npcPrompt.includes('SECRET-SCRIPT-O'));
check('prompt hides other character secrets', !npcPrompt.includes('SECRET-2'));
check('prompt hides clue.significance', !npcPrompt.includes('SECRET-SIGNIFICANCE'));
check('prompt hides non-public timeline event', !npcPrompt.includes('SECRET-EVENT'));
// The NPC's OWN private script is intentionally present (allowed — it drives its own role-play).
check('prompt includes own private script', npcPrompt.includes('SECRET-SCRIPT-K'));

console.log('A private word (KI-039):');
const { answerAloud, sayInPrivate } = await import('../lib/game-engine/table-talk.ts');
const npcX = scenario.characters[1];
const unheard = { characterMemories: { [npcX.id]: initializeMemory(npcX) }, groupChatHistory: [], privateChats: {} } as unknown as Room;
const whisper: ChatMessage = { id: 'm1', role: 'player', characterId: npcX.id, playerId: 'player-A', content: '只对你说。', timestamp: 1 };
const whispered = sayInPrivate(unheard, `player-A:${npcX.id}`, whisper);
check('a private word is kept in the thread of the two', whispered.privateChats[`player-A:${npcX.id}`][0] === whisper);
check('and nowhere else: neither the memory of the NPC nor the group chat knows of it', whispered.characterMemories === unheard.characterMemories && whispered.groupChatHistory === unheard.groupChatHistory);

console.log('What an NPC remembers of the group chat:');
const denial: ChatMessage = { id: 'm2', role: 'npc', characterId: npcX.id, content: '不是我。', timestamp: 2 };
const remembered = (words: string, characterId?: string) => answerAloud(unheard, scenario, npcX.id, denial, { phase: 'DISCUSSION_1', words, characterId }).characterMemories[npcX.id].conversations;
check('who has said what, and whether it was a player', JSON.stringify(remembered('你去哪了', 'killer')) === JSON.stringify([{ speaker: scenario.characters[0].name, byPlayer: true, summary: '你去哪了' }, { speaker: npcX.name, summary: '不是我。' }]));
check('without words, only its own', remembered('').length === 1);
check('somebody without a character has no name', remembered('你去哪了')[0].speaker === '有人');

// C10 (KI-021): shared memory growth is bounded via offline-safe compaction.
const compacted = async (lines: number) => {
  let memory = initializeMemory(npcX);
  for (let i = 0; i < lines; i += 1) {
    memory = appendConversation(memory, { speaker: npcX.name, byPlayer: i % 2 === 0, summary: `line-${i}` });
  }
  const { id } = createRoom({ scenarioId: 'x', hostName: 'Alice' });
  updateRoom(id, current => ({ ...current, characterMemories: { [npcX.id]: memory } }));
  await compactMemory(id, npcX.id);
  return getRoom(id)!.characterMemories[npcX.id].conversations;
};
const lastLines = await compacted(25);
check('C10: without a model, a long memory shrinks to its last lines, which stay as they were', lastLines.map(({ summary }) => summary).join() === 'line-19,line-20,line-21,line-22,line-23,line-24' && lastLines.filter(({ byPlayer }) => byPlayer).length === 3);
check('C10: a short one is left alone', (await compacted(20)).length === 20);

console.log('What an NPC suspects (KI-010):');
const { moodOf, suspicionsOf } = await import('../lib/game-engine/suspicion.ts');
const spoken = (characterId: string, content: string): ChatMessage => ({ id: content, role: 'player', characterId, playerId: 'x', content, timestamp: 1 });
const onTable = (id: string, content: string, significance = 's') => ({ id, content, type: 'public' as const, significance, availableInRound: 1 });
const suspicionPrompt = promptOf({ publicClues: [onTable('c1', '指印：O的指印'), onTable('c2', '手套：K的手套'), onTable('c3', '灯：没有油了', 'O')], groupChatHistory: [spoken('other', '凶手就是K！')] });
const suspicions = suspicionPrompt.split('## 你此刻的怀疑')[1].split('## ')[0];
check('whom a clue on the table names, and who points at it', suspicions.includes('- O：和「指印」有牵扯，把矛头指向了我'), suspicions);
check('never itself, nor whom only the author would suspect', !/「手套」|「灯」|- K：/.test(suspicions), suspicions);
check('D4 prompt renders the cornered-defense guidance', suspicions.includes('越被逼到墙角越要辩得凶') && suspicionPrompt.includes('你的情绪：慌乱'));
check('nothing to begin with', npcPrompt.includes('暂无明显怀疑') && npcPrompt.includes('你的情绪：警惕'));
check('D4 prompt still hides the solution + another character secrets', !suspicionPrompt.includes('SECRET-TRUTH') && !suspicionPrompt.includes('SECRET-SCRIPT-O') && !suspicionPrompt.includes('SECRET-2') && !suspicionPrompt.includes('SECRET-SIGNIFICANCE') && !suspicionPrompt.includes('SECRET-EVENT'));

// Isolation lock: what an NPC remembers and thinks of the others stays on the server.
const MEMORY_SENTINEL = 'MEMORY-SENTINEL-1a2b3';
const memRoom = {
  ...playing, publicClues: [onTable('c1', '指印：O的指印')],
  characterMemories: { killer: { characterId: 'killer', conversations: [{ speaker: 'O', summary: MEMORY_SENTINEL }] } },
};
const memBlob = JSON.stringify(projectRoomForPlayer(memRoom, scenario, playerId));
check('D4 isolation: nothing that an NPC remembers reaches a client', buildNPCSystemPrompt(memRoom, scenario, scenario.characters[0]).includes(MEMORY_SENTINEL) && !memBlob.includes(MEMORY_SENTINEL));
check('D4 isolation: nor does what it suspects or how it feels', suspicionsOf(memRoom, scenario, 'killer').length === 1 && !/有牵扯|警惕|"(suspicions|emotionalState|level|reasons)"/.test(memBlob));

console.log('Realtime bus:');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const received: any[] = [];
const unsub = subscribe('room-x', event => received.push(event));
publish('room-x', { type: 'phase_change', phase: 'VOTING', round: 3 });
publish('room-other', { type: 'reveal' });
check('subscriber receives events for its own room', received.length === 1 && received[0].type === 'phase_change');
check('subscriber is isolated from other rooms', !received.some(event => event.type === 'reveal'));
unsub();
publish('room-x', { type: 'reveal' });
check('unsubscribe stops delivery', received.length === 1);
check('rooms nobody listens to leave nothing behind', (globalThis as unknown as { __roomEmitters: Map<string, unknown> }).__roomEmitters.size === 0);

const NOW = 1_000_000;

console.log('D2 projection presence + controlledByNpc + hostPublicId (+ D1 drawer data contract):');
// Requester is a NON-host connected human seated on `other`. The host is disconnected and their `killer`
// seat has been taken over by an NPC (takenOverFromPlayerId = the host's real id).
const d2Room = {
  ...getRoom(room.id)!,
  status: 'in_progress',
  currentPhase: 'DISCUSSION_1',
  hostPlayerId: 'AUTH-HOST',
  players: [
    { id: 'AUTH-HOST', publicId: 'pub-host', name: 'HostP', isHost: true, connected: false, disconnectedAt: NOW - 5000, lastSeenAt: NOW, joinedAt: 1, assignedCharacterId: 'killer' },
    { id: 'AUTH-REQ', publicId: 'pub-req', name: 'ReqP', isHost: false, connected: true, lastSeenAt: NOW, joinedAt: 2, assignedCharacterId: 'other' },
  ],
  characterControl: {
    killer: { kind: 'npc', takenOverFromPlayerId: 'AUTH-HOST' },
    other: { kind: 'human', playerId: 'AUTH-REQ' },
  },
  publicClues: [{ id: 'pc1', content: 'PUBLIC-CLUE-CONTENT', type: 'public', significance: 'SECRET-SIGNIFICANCE-2', availableInRound: 1 }],
  discoveredClues: {},
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;
const d2View = projectRoomForPlayer(d2Room, scenario, 'AUTH-REQ')!;
const d2Roster = d2View.room.players;
const hostPub = d2Roster.find(p => p.publicId === 'pub-host')!;
const reqPub = d2Roster.find(p => p.publicId === 'pub-req')!;
check('projection: disconnected player shows connected=false', hostPub.connected === false);
check('projection: connected player shows connected=true', reqPub.connected === true);
check('projection: controlledByNpc is true for an NPC-taken-over seat', hostPub.controlledByNpc === true);
check('projection: controlledByNpc is false for a human seat', reqPub.controlledByNpc === false);
check("projection: room.hostPublicId is the host's publicId (not their real id)", d2View.room.hostPublicId === 'pub-host');
// Serialize-and-scan: NO real player id, neither the requester's own nor the host's, who is the taken-over player as well;
// and no server-only presence fields.
const d2Blob = JSON.stringify(d2View);
check('serialize-scan: no real id appears (hostPublicId + takenOverFromPlayerId both hidden)', !d2Blob.includes('AUTH-'));
check('serialize-scan: no disconnectedAt / lastSeenAt reach the client', !d2Blob.includes('disconnectedAt') && !d2Blob.includes('lastSeenAt'));
// D1 drawer data-contract locks (these fields must survive for a later FE drawer).
check('D1: scenario.setting exposes era/location/atmosphere/backgroundStory', d2View.scenario.setting.era === 'e' && d2View.scenario.setting.location === 'l' && d2View.scenario.setting.atmosphere === 'a' && d2View.scenario.setting.backgroundStory === 'b');
check('D1: scenario.case keeps public fields and drops truth/method/motive',
  d2View.scenario.case.victim === 'V' && d2View.scenario.case.causeOfDeath === 'C' && d2View.scenario.case.timeOfDeath === '00:00' && d2View.scenario.case.crimeScene === 'study' &&
  !('truth' in d2View.scenario.case) && !('murderMethod' in d2View.scenario.case) && !('motive' in d2View.scenario.case));
check('D1: scenario.timeline includes the public event and excludes the secret one', d2View.scenario.timeline.some(e => e.event === 'PUBLIC-EVENT') && !d2View.scenario.timeline.some(e => e.event === 'SECRET-EVENT'));
check('D1: yourCharacter.privateScript is the requester own script', d2View.yourCharacter?.privateScript === 'SECRET-SCRIPT-O');
check('D1: the OTHER character secret script/truth never appear in the view', !d2Blob.includes('SECRET-SCRIPT-K') && !d2Blob.includes('SECRET-TRUTH'));
check('D1: room.publicClues and room.yourClues are arrays', Array.isArray(d2View.room.publicClues) && Array.isArray(d2View.room.yourClues));

console.log('D2 takeover: the NPC knows what lies on the table, and nothing else:');
const takenOver = takeOverSeatAsNpc({
  ...room,
  characterControl: { killer: { kind: 'human', playerId: 'P_IDLE' } },
  publicClues: [
    { id: 'pcA', content: 'PUB-CLUE-A：O的指印', type: 'public', significance: 'SECRET-SIG-A', availableInRound: 1 },
    { id: 'pcB', content: 'PUB-CLUE-B', type: 'public', significance: 'SECRET-SIG-B: O', availableInRound: 1 },
  ],
  discoveredClues: { P_IDLE: [{ id: 'pcC', content: 'PRIVATE-CLUE-C：O的手套', type: 'private', significance: 'SECRET-SIG-C', availableInRound: 1 }] },
}, scenario, 'killer');
check('the seat remembers whom it belonged to', JSON.stringify(takenOver.characterControl.killer) === '{"kind":"npc","takenOverFromPlayerId":"P_IDLE"}');
check('it remembers nothing, neither from the player nor from the author', JSON.stringify(takenOver.characterMemories.killer) === '{"characterId":"killer","conversations":[]}', JSON.stringify(takenOver.characterMemories.killer));
const suspected = JSON.stringify(suspicionsOf(takenOver, scenario, 'killer'));
check('it suspects whom a clue on the table names, not what it means nor what the player had found alone', suspected === '[{"characterId":"other","level":1,"clueName":"PUB-CLUE-A","reasons":["和「PUB-CLUE-A」有牵扯"]}]', suspected);
check('and is calm', moodOf(takenOver, scenario, 'killer') === '警惕');

console.log('D2 room-bus connection refcount (markConnected / markDisconnected):');
const rc1 = markConnected('rc-room', 'rc-player');
check('refcount: first markConnected → firstConnection true (0→1)', rc1.firstConnection === true);
const rc2 = markConnected('rc-room', 'rc-player');
check('refcount: second markConnected → firstConnection false (1→2)', rc2.firstConnection === false);
const rd1 = markDisconnected('rc-room', 'rc-player');
check('refcount: markDisconnected once → lastConnection false (2→1)', rd1.lastConnection === false);
const rd2 = markDisconnected('rc-room', 'rc-player');
check('refcount: second markDisconnected → lastConnection true (1→0)', rd2.lastConnection === true);

finish();
