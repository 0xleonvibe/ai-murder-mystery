// Turns a case into the older structure of classic mode, where every player is one of the suspects. Pure. The result
// holds the solution just like the case: players only ever get what lib/scenarios/projection.ts picks from it.
// `file.classic` has what this mode needs on top. Without it, a case gets by with what was written for detectives.

import type { Act, CaseAssets, CaseCharacter, CaseFile, ClassicRole, Condition, Contradiction, Evidence, Id, ImageAsset, Statement } from '@/types/case';
import type { Character, Clue, InvestigationLocation, PreparedLine, Scenario } from '@/types/game';

import { gainIds, holds, indexCase } from './rules.ts';
import { stepsOf } from './solver.ts';

const DIFFICULTY = { 1: 'easy', 2: 'medium', 3: 'hard' } as const;

export function toScenario(file: CaseFile, assets: CaseAssets | null): Scenario {
  const { publicFacts, solution, victim } = file;
  const cast = new Set(file.characters.map(person => person.id));
  return {
    id: file.id,
    theme: file.theme,
    title: file.title,
    description: file.classic?.blurb ?? file.blurb,
    playerCount: { min: 1, max: file.characters.length },
    difficulty: DIFFICULTY[file.difficulty],
    estimatedDuration: file.estimatedMinutes,
    setting: {
      era: file.era,
      location: file.place,
      atmosphere: file.subtitle,
      backgroundStory: `${publicFacts.background}\n\n${victim.name}：${victim.intro}`,
      picture: assets?.keyart,
    },
    case: {
      victim: `${victim.name}（${victim.age}岁，${victim.title}）`,
      causeOfDeath: publicFacts.what,
      timeOfDeath: publicFacts.when,
      crimeScene: publicFacts.where,
      truth: file.truthReplay.map(moment => `${moment.time}　${moment.text}`).join('\n'),
      murderMethod: solution.methodExplained,
      motive: solution.motiveExplained,
    },
    characters: file.characters.map(person => toCharacter(file, person, assets?.sprites[person.id]?.neutral)),
    locations: toLocations(file, assets),
    timeline: [
      ...file.publicTimeline.map(({ time, text }) => ({ time, event: text, involvedCharacters: [], isPublicKnowledge: true })),
      ...file.truthReplay.map(({ time, text, characterIds = [] }) => ({
        time, event: text, involvedCharacters: characterIds.filter(id => cast.has(id)), isPublicKnowledge: false,
      })),
    ],
    narrations: file.classic?.narrations,
  };
}

function toCharacter(file: CaseFile, person: CaseCharacter, portrait: ImageAsset | undefined): Character {
  const role = file.classic?.roles.find(({ characterId }) => characterId === person.id);
  return {
    id: person.id,
    name: person.name,
    age: person.age,
    occupation: person.title,
    personality: person.personality,
    speakingStyle: person.speakingStyle,
    portrait,
    // The title stands next to the name already.
    publicInfo: person.intro.startsWith(`${person.title}，`) ? person.intro.slice(person.title.length + 1) : person.intro,
    privateScript: person.privateScript,
    isKiller: person.isCulprit,
    relationships: person.relationships,
    objectives: person.objectives,
    alibi: person.alibi,
    secrets: person.secrets,
    introduction: role?.introduction,
    knowledge: person.knowledge,
    lines: [...answersOf(file, role), ...statementsOf(file, person, role)],
    phrases: role?.phrases,
    spares: role?.spares,
    goals: role?.goals,
  };
}

// ───────────────────────── what somebody has to say ─────────────────────────

/** What was written for this mode. Nothing in it has to be found first. */
function answersOf(file: CaseFile, role: ClassicRole | undefined): PreparedLine[] {
  const { victim, contradictions } = file;
  return (role?.answers ?? []).map(({ about, text, keywords, lie: lieId }) => {
    const lie = contradictions.find(({ id }) => id === lieId);
    const line = { text, availableInRound: 1, needs: [], ...(lie && { isClaim: true, ...fallOf(file, lie, role) }) };
    return about === victim.id ? { ...line, about: 'victim', keywords: [victim.name, '死者', ...keywords] } : { ...line, about, keywords };
  });
}

/**
 * What detectives take down. Where they need a card for it, the statement is about that card: before somebody has found it,
 * it would tell of something that nobody knows. What they have to force out of somebody stays unsaid until the claim before
 * it is broken. What they get for the asking is left out if there are answers for this mode, which say as much as is wanted.
 */
function statementsOf(file: CaseFile, { id }: CaseCharacter, role: ClassicRole | undefined): PreparedLine[] {
  const lies = file.contradictions.filter(({ characterId }) => characterId === id);
  const forced = playThrough(file);
  const unforced = playThrough(file, lies.map(lie => lie.id));
  const without = file.evidence.map(item => ({ item, rest: playThrough(file, [...lies.map(lie => lie.id), item.id]) }));
  const order = [...forced.keys()];
  /** The last lie that has to be exposed before a statement comes out. */
  const lieBefore = (claim: Statement): Contradiction | undefined => {
    const before = lies.filter(lie => order.indexOf(lie.id) < order.indexOf(claim.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    return before.findLast(lie => !playThrough(file, [lie.id]).has(claim.id)) ?? before.at(-1);
  };

  return file.statements.filter(({ characterId }) => characterId === id).flatMap((claim): PreparedLine[] => {
    const lie = lies.find(({ statementId }) => statementId === claim.id);
    const isTrue = claim.truth === 'true';
    const isFree = unforced.has(claim.id);
    const needs = isFree ? without.filter(({ rest }) => !rest.has(claim.id)).map(({ item }) => item.id) : [];
    if (role && isTrue && isFree && !needs.length) return [];
    return [{
      id: claim.id,
      text: claim.text,
      availableInRound: (isFree ? unforced : forced).get(claim.id)?.act ?? 1,
      needs,
      keywords: wordsAbout(file, claim.id),
      ...(isTrue ? {} : { isClaim: true }),
      ...(lie && fallOf(file, lie, role)),
      ...(isFree ? {} : { after: lieBefore(claim)?.statementId }),
    }];
  });
}

/** What ends a lie, and what is said from then on. */
const fallOf = (file: CaseFile, lie: Contradiction, role: ClassicRole | undefined): Pick<PreparedLine, 'brokenBy' | 'retreat'> =>
  ({ brokenBy: breaksOf(file, lie), retreat: role?.retreats.find(({ contradictionId }) => contradictionId === lie.id)?.text });

/**
 * What makes a claim fall at the table: any piece of evidence against it, whatever a detective has to know before. Nobody
 * draws conclusions there, so a conclusion stands for the evidence that it takes.
 */
const breaksOf = (file: CaseFile, { cardIds }: Contradiction): string[][] => cardIds.map(id => evidenceFor(file, id)).filter(({ length }) => length > 0);

function evidenceFor(file: CaseFile, cardId: Id): Id[] {
  if (cardId.startsWith('ev_')) return [cardId];
  const [proof = []] = file.deductions.find(({ fact }) => fact.id === cardId)?.proofs ?? [];
  return [...new Set(proof.flatMap(id => evidenceFor(file, id)))];
}

/** The words of the questions that bring a statement out, and the names of the things that do. */
function wordsAbout(file: CaseFile, statementId: Id): string[] {
  const givesIt = ({ gives }: { gives?: { statements?: Id[] } }): boolean => gives?.statements?.includes(statementId) ?? false;
  const nameOf = (cardId: Id): string[] => file.evidence.filter(({ id }) => id === cardId).map(({ name }) => name);
  return [...new Set([
    ...file.topics.filter(givesIt).flatMap(({ label, keywords }) => [label, ...keywords]),
    ...file.reactions.filter(givesIt).flatMap(({ cardId }) => nameOf(cardId)),
    ...file.evidence.flatMap(({ name, examine = [] }) => examine.filter(givesIt).flatMap(({ label }) => [name, label])),
  ])];
}

// ───────────────────────── what there is to find ─────────────────────────

/** One for every scene with something in it: searching a place where nothing can be found would only waste a turn. */
function toLocations(file: CaseFile, assets: CaseAssets | null): InvestigationLocation[] {
  const { finds = [], sights = [] } = file.classic ?? {};
  const met = playThrough(file);
  const places = new Map(file.evidence.flatMap(({ id }) => {
    const find = finds.find(({ cardId }) => cardId === id) ?? met.get(id);
    return find ? [[id, find] as const] : [];
  }));
  return file.scenes.map(({ id, name, description }) => ({
    id,
    name,
    description,
    picture: assets?.scenes[id],
    clues: [
      ...sights.filter(({ sceneId }) => sceneId === id).map(({ act, text }): Clue => ({
        id: sightId(id, act), content: `${name}所见：${text}`, type: 'public', significance: '', availableInRound: act, picture: assets?.scenes[id],
      })),
      ...file.evidence.filter(item => places.get(item.id)?.sceneId === id).map(item => {
        const needs = finds.some(({ cardId }) => cardId === item.id) ? [] : leadsTo(file, item.id);
        // Whatever leads to it may lie somewhere else than in detective mode, and come later.
        const act = Math.max(...[item.id, ...needs].map(other => places.get(other)?.act ?? 1));
        return toClue(file, item, act, needs, assets?.evidence[item.id]);
      }),
    ],
  })).filter(({ clues }) => clues.length > 0);
}

const sightId = (sceneId: Id, act: Act): string => `sight_${sceneId}_${act}`;

function toClue(file: CaseFile, item: Evidence, availableInRound: number, prerequisite: Id[], picture: ImageAsset | undefined): Clue {
  const { pocketable = file.evidence.filter(({ kind }) => kind === 'document' || kind === 'photo').map(({ id }) => id), finds = [] } = file.classic ?? {};
  return {
    id: item.id,
    content: [
      `${item.name}：${finds.find(({ cardId }) => cardId === item.id)?.text ?? item.text}`,
      ...(item.document ? [`内容：\n${item.document}`] : []),
      ...(item.examine ?? []).map(point => `${point.label}：${point.text}`),
    ].join('\n'),
    // Whoever finds it may keep quiet about it. Anything else is there for the whole table to see.
    type: pocketable.includes(item.id) ? 'private' : 'public',
    significance: speaksAgainst(file, item.id),
    availableInRound,
    ...(prerequisite.length ? { prerequisite } : {}),
    picture,
  };
}

/** The clues without which nobody finds a piece of evidence. None, if there is a way to it that needs nothing. */
function leadsTo(file: CaseFile, cardId: Id): Id[] {
  const ways = [
    ...file.scenes.flatMap(({ hotspots }) => hotspots).filter(({ gives }) => gives?.evidence?.includes(cardId)).map(({ requires }) => cluesFor(file, requires)),
    ...file.evidence.filter(({ examine = [] }) => examine.some(({ gives }) => gives?.evidence?.includes(cardId))).map(({ id }) => [id]),
  ];
  return ways.sort((a, b) => a.length - b.length)[0] ?? [];
}

/** The clues that stand for a condition: a card, the one that something was found on, or what a place has to show. */
function cluesFor(file: CaseFile, condition: Condition | undefined): Id[] {
  return [...new Set((condition?.all ?? []).flatMap(id => {
    if (id.startsWith('ev_')) return [id];
    if (id.startsWith('ex_')) return file.evidence.filter(({ examine = [] }) => examine.some(point => point.id === id)).map(item => item.id);
    const scene = file.scenes.find(({ hotspots }) => hotspots.some(hotspot => hotspot.id === id));
    const found = scene?.hotspots.find(hotspot => hotspot.id === id)?.gives?.evidence ?? [];
    return found.length ? found : (file.classic?.sights ?? []).filter(({ sceneId }) => sceneId === scene?.id).map(({ sceneId, act }) => sightId(sceneId, act)).slice(-1);
  }))];
}

/** Names of the people a card incriminates. Only the solvability check reads this, players never get it. */
function speaksAgainst(file: CaseFile, cardId: Id): string {
  const ids = [
    ...file.contradictions.filter(item => item.cardIds.includes(cardId)).map(item => item.characterId),
    ...(file.showdown.rounds.some(round => round.cardIds.includes(cardId)) ? [file.solution.culpritId] : []),
  ];
  return file.characters.filter(person => ids.includes(person.id)).map(person => person.name).join('、');
}

/**
 * Classic mode knows neither conditions nor authored answers, so the case is played here by taking whatever is on offer.
 * The result tells for everything that can be had from which act on, and in which scene, in the order in which it comes up:
 * what a person hands over or says belongs to the room where they are usually met. What is in `without` never happens, or
 * is never found.
 */
function playThrough(file: CaseFile, without: Id[] = []): Map<Id, { act: Act; sceneId: Id }> {
  const held = new Map<Id, { act: Act; sceneId: Id }>();
  const has = (id: Id): boolean => held.has(id);
  const take = (ids: Id[], act: Act, sceneId: Id): void => { for (const id of ids) if (!has(id) && !without.includes(id)) held.set(id, { act, sceneId }); };
  let waiting = stepsOf(indexCase(file)).filter(({ id }) => !without.includes(id));
  for (const act of [1, 2] as const) {
    take(gainIds((act === 1 ? file.prologue : file.interlude)?.gives), act, file.scenes[0].id);
    for (;;) {
      const ready = waiting.filter(step => act >= step.act && holds(step.requires, has, act) && step.ready(has, act));
      if (!ready.length) break;
      waiting = waiting.filter(step => !ready.includes(step));
      for (const { at, gives } of ready) take(gives, act, held.get(at)?.sceneId ?? at);
    }
  }
  return held;
}
