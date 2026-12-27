// How a table of classic mode votes without a language model. Plays whole games with a single player, who searches every
// place and then says nothing, or shows what speaks against the culprit and accuses them, or accuses somebody innocent.
// Prints ids and numbers, no story text.
//
//   node scripts/case/table.ts [caseId] [games]

import type { Character, Room, Scenario } from '@/types/game';

Object.assign(process.env, { DATABASE_PATH: ':memory:', ROOM_AUTH_SECRET: 'nobody else is here', MM_TABLE_PACE: '0' });
for (const name of ['GOOGLE_GENERATIVE_AI_API_KEY', 'ANTHROPIC_API_KEY', 'MM_FAKE_LLM']) delete process.env[name];

const { castMissingVotes } = await import('../../lib/agents/npc-voter.ts');
const { answerRemark, openPhase } = await import('../../lib/agents/room-group-chat.ts');
const { readClueText } = await import('../../lib/clues.ts');
const { getPhaseConfig } = await import('../../lib/game-engine/phase-manager.ts');
const { moveOn, startGame } = await import('../../lib/game-engine/room-engine.ts');
const { investigateRoom, openLocations, presentClue } = await import('../../lib/game-engine/room-investigation.ts');
const { speakUp } = await import('../../lib/game-engine/table-talk.ts');
const { candidatesFor, castVote, tallyVotes } = await import('../../lib/game-engine/votes.ts');
const { markConnected } = await import('../../lib/realtime/room-bus.ts');
const { listCases } = await import('../../lib/cases/registry.ts');
const { getScenarioById } = await import('../../lib/scenarios/registry.ts');
const { createRoom, getRoom, updateRoom } = await import('../../lib/store/rooms.ts');
const { scenario: miniScenario } = await import('../../tests/support/classic.ts');

const WAYS = { silent: 'says nothing', right: 'proves it', wrong: 'is mistaken' } as const;
type Way = keyof typeof WAYS;

const [only, games = '200'] = process.argv.slice(2);
const AT_ONCE = 20;

/** The table only hears so much in a minute, and here a game is over in no time. */
const now = Date.now;
let later = 0;
Date.now = () => now() + later;

const any = <T>(things: T[]): T => things[Math.floor(Math.random() * things.length)];
const shuffled = <T>(things: T[]): T[] => things.map(thing => ({ thing, at: Math.random() })).sort((a, b) => a.at - b.at).map(({ thing }) => thing);

interface Ending {
  accused: string | null;
  isSecondVote: boolean;
  lines: string[];
}

async function play(scenario: Scenario, way: Way): Promise<Ending> {
  const { id } = createRoom({ scenarioId: scenario.id, hostName: 'player', customScenario: scenario === miniScenario ? scenario : undefined });
  const change = (step: (room: Room) => Room): Room => updateRoom(id, step)!;
  const { id: player } = getRoom(id)!.players[0];
  markConnected(id, player);
  const culprit = scenario.characters.find(({ isKiller }) => isKiller)!;
  const started = (room: Room): Room => {
    const next = startGame(room, scenario, Date.now());
    return way === 'right' && next.players[0].assignedCharacterId === culprit.id ? started(room) : next;
  };
  let room = change(started);
  const { assignedCharacterId: own } = room.players[0];
  const suspect = way === 'right' ? culprit : any(scenario.characters.filter(person => person !== culprit && person.id !== own));
  const breaks = new Set(culprit.lines?.flatMap(({ brokenBy = [] }) => brokenBy.flat()));

  const showProof = async (): Promise<void> => {
    const onTable = (clueId: string): boolean => getRoom(id)!.publicClues.some(clue => clue.id === clueId);
    for (const clue of (room.discoveredClues[player] ?? []).filter(found => breaks.has(found.id) && !onTable(found.id))) {
      room = change(before => presentClue(before, player, clue.id));
      await answerRemark(id, { phase: room.currentPhase, words: '', characterId: own, clueId: clue.id });
    }
  };
  const accuse = async ({ name }: Character): Promise<void> => {
    const proof = way === 'right' ? room.publicClues.find(clue => breaks.has(clue.id)) : undefined;
    const words = `${name}就是凶手。${proof ? `「${readClueText(proof.content).name}」和说过的话对不上。` : ''}`;
    room = change(before => speakUp(before, { id: `${id}-${later}`, role: 'player', characterId: own, playerId: player, content: words, timestamp: Date.now() }));
    await answerRemark(id, { phase: room.currentPhase, words, characterId: own });
  };

  while (room.currentPhase !== 'REVEAL') {
    later += 20_000;
    const { allowsChat, allowsInvestigation, allowsVoting } = getPhaseConfig(room.currentPhase);
    await openPhase(id);
    room = getRoom(id)!;
    if (allowsInvestigation) for (const place of shuffled(openLocations(room, scenario))) room = change(before => investigateRoom(before, scenario, player, place.id).room);
    if (allowsChat && way === 'right') await showProof();
    if (room.currentPhase === 'FINAL_DISCUSSION' && way !== 'silent') await accuse(suspect);
    if (allowsVoting) {
      const candidates = candidatesFor(room, scenario, own);
      const choice = way !== 'silent' && candidates.includes(suspect) ? suspect : any(candidates);
      room = change(before => castMissingVotes(castVote(before, scenario, before.players[0], choice.id), scenario));
    }
    room = change(before => moveOn(before, scenario, player, {}, Date.now()));
  }
  const lines = room.groupChatHistory.filter(({ role }) => role === 'npc').map(({ content }) => content);
  return { accused: tallyVotes(room, scenario).accusedCharacterId, isSecondVote: Boolean(room.voteRevoteCount), lines };
}

const percent = (part: number, all: number): string => `${Math.round(100 * part / all)}`.padStart(3);

const scenarios = [...listCases().flatMap(({ file }) => getScenarioById(file.id) ?? []), miniScenario].filter(({ id }) => !only || id === only);
for (const scenario of scenarios) {
  console.log(`${scenario.id}, ${games} games each, in %`);
  for (const way of Object.keys(WAYS) as Way[]) {
    const endings: Ending[] = [];
    while (endings.length < Number(games)) {
      const count = Math.min(AT_ONCE, Number(games) - endings.length);
      endings.push(...await Promise.all(Array.from({ length: count }, () => play(scenario, way))));
    }
    const share = (isSo: (ending: Ending) => boolean): string => percent(endings.filter(isSo).length, endings.length);
    const accused = scenario.characters.map(({ id, isKiller }) => `${id}${isKiller ? '*' : ' '}${share(ending => ending.accused === id)}`).join('  ');
    const lines = endings.reduce((sum, ending) => sum + ending.lines.length, 0) / endings.length;
    const repeated = endings.reduce((sum, ending) => sum + ending.lines.length - new Set(ending.lines).size, 0) / endings.length;
    console.log(`  ${WAYS[way].padEnd(13)}${accused}  nobody${share(ending => !ending.accused)}  second vote${share(ending => ending.isSecondVote)}  lines ${lines.toFixed(1)}, ${repeated.toFixed(1)} of them twice`);
  }
}
