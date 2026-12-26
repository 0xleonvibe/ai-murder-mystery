// Turns a case into the older structure of classic mode, where every player is one of the suspects. Pure. The result
// holds the solution just like the case: players only ever get what lib/scenarios/projection.ts picks from it.

import type { Act, CaseAssets, CaseCharacter, CaseFile, Evidence, Gains, Id, ImageAsset, Statement } from '@/types/case';
import type { Character, CharacterTestimony, Clue, InvestigationLocation, PreparedLine, Scenario } from '@/types/game';

import { gainIds, indexCase, isAvailable, sceneOpen } from './rules.ts';
import type { Has } from './rules.ts';

const DIFFICULTY = { 1: 'easy', 2: 'medium', 3: 'hard' } as const;

export function toScenario(file: CaseFile, assets: CaseAssets | null): Scenario {
  const { publicFacts, solution, victim } = file;
  const cast = new Set(file.characters.map(person => person.id));
  return {
    id: file.id,
    theme: file.theme,
    title: file.title,
    description: file.blurb,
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
  };
}

function toCharacter(file: CaseFile, person: CaseCharacter, portrait: ImageAsset | undefined): Character {
  return {
    id: person.id,
    name: person.name,
    age: person.age,
    occupation: person.title,
    personality: person.personality,
    speakingStyle: person.speakingStyle,
    portrait,
    publicInfo: person.intro,
    privateScript: person.privateScript,
    testimony: toTestimony(file, person),
    lines: toLines(file, person),
    isKiller: person.isCulprit,
    relationships: person.relationships,
    objectives: person.objectives,
    alibi: person.alibi,
    secrets: person.secrets,
  };
}

/** What authored answers bring out in detective mode. Here whoever plays the suspect, human or model, has to be told. */
function toTestimony(file: CaseFile, person: CaseCharacter): CharacterTestimony {
  const unforced = playThrough(file, { spared: person.id });
  const claims = (test: (claim: Statement) => boolean): string[] =>
    file.statements.filter(claim => claim.characterId === person.id && test(claim)).map(claim => claim.text);
  return {
    open: [...person.knowledge, ...claims(claim => unforced.has(claim.id) && claim.truth === 'true')],
    claimed: claims(claim => unforced.has(claim.id) && claim.truth !== 'true'),
    admitted: claims(claim => !unforced.has(claim.id)),
  };
}

/**
 * What anybody can hear from a suspect for the asking, whether it is true or not, in the order in which it comes up. Where
 * detective mode needs a card to get it out of them, it is about that card: before that is on the table, it would tell of
 * something that nobody has found.
 */
function toLines(file: CaseFile, { id }: CaseCharacter): PreparedLine[] {
  const unforced = playThrough(file, { spared: id });
  const without = file.evidence.map(item => ({ item, rest: playThrough(file, { spared: id, missing: item.id }) }));
  return [...unforced].flatMap(([statementId, { act }]) => {
    const claim = file.statements.find(statement => statement.id === statementId && statement.characterId === id);
    if (!claim) return [];
    const needs = without.filter(({ rest }) => !rest.has(statementId)).map(({ item }) => item.id);
    return [{ text: claim.text, availableInRound: act, needs, keywords: wordsAbout(file, statementId) }];
  });
}

/** The words of the questions that bring a statement out, and the names of the things that do. */
function wordsAbout(file: CaseFile, statementId: Id): string[] {
  const givesIt = ({ gives }: { gives?: Gains }): boolean => gives?.statements?.includes(statementId) ?? false;
  const nameOf = (cardId: Id): string[] => file.evidence.filter(({ id }) => id === cardId).map(({ name }) => name);
  return [...new Set([
    ...file.topics.filter(givesIt).flatMap(({ label, keywords }) => [label, ...keywords]),
    ...file.reactions.filter(givesIt).flatMap(({ cardId }) => nameOf(cardId)),
    ...file.evidence.flatMap(({ name, examine = [] }) => (examine.some(givesIt) ? [name] : [])),
  ])];
}

/** One for every scene with evidence: searching a place where nothing can be found would only waste a turn. */
function toLocations(file: CaseFile, assets: CaseAssets | null): InvestigationLocation[] {
  const finds = playThrough(file);
  return file.scenes.map(scene => ({
    id: scene.id,
    name: scene.name,
    description: scene.description,
    picture: assets?.scenes[scene.id],
    clues: file.evidence.flatMap(item => {
      const find = finds.get(item.id);
      return find?.sceneId === scene.id ? [toClue(file, item, find.act, assets?.evidence[item.id])] : [];
    }),
  })).filter(location => location.clues.length > 0);
}

function toClue(file: CaseFile, item: Evidence, act: Act, picture: ImageAsset | undefined): Clue {
  return {
    id: item.id,
    content: [
      `${item.name}：${item.text}`,
      ...(item.document ? [`内容：\n${item.document}`] : []),
      ...(item.examine ?? []).map(point => `${point.label}：${point.text}`),
    ].join('\n'),
    // Papers and photos can be read and pocketed unnoticed. Anything else is there for the whole table to see.
    type: item.kind === 'document' || item.kind === 'photo' ? 'private' : 'public',
    significance: speaksAgainst(file, item.id),
    availableInRound: act,
    picture,
  };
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
 * Classic mode knows neither conditions nor authored answers, so the case is played here by taking whatever is on
 * offer. The result tells for everything that can be had from which act on, and in which scene: what a person hands
 * over or says belongs to the room where they are usually met. Nobody ever exposes the lies of `spared`, and nobody ever
 * finds what is `missing`.
 */
function playThrough(file: CaseFile, { spared, missing }: { spared?: Id; missing?: Id } = {}): Map<Id, { act: Act; sceneId: Id }> {
  const index = indexCase(file);
  const held = new Map<Id, { act: Act; sceneId: Id }>(file.characters.map(person => [person.id, { act: 1, sceneId: person.homeSceneId }]));
  const has: Has = id => held.has(id);

  /** `at` = a scene, or something whose scene is known by the time the source opens. */
  let waiting: { open: (act: Act) => boolean; at: Id; gives: Id[] }[] = [];
  const add = (open: (act: Act) => boolean, at: Id, gains: Gains | undefined, ...own: Id[]): void => {
    waiting.push({ open, at, gives: [...own, ...gainIds(gains)] });
  };
  add(() => true, file.scenes[0].id, file.prologue.gives);
  add(act => act === 2, file.scenes[0].id, file.interlude?.gives);
  for (const scene of file.scenes) {
    add(act => sceneOpen(index, scene, has, act), scene.id, undefined, scene.id);
    for (const hotspot of scene.hotspots) add(act => has(scene.id) && isAvailable(hotspot, has, act), scene.id, hotspot.gives, hotspot.id);
  }
  for (const item of file.evidence) for (const point of item.examine ?? []) add(() => has(item.id), item.id, point.gives, point.id);
  for (const topic of file.topics) add(act => isAvailable(topic, has, act), topic.characterId, topic.gives, topic.id);
  for (const reaction of file.reactions) add(act => has(reaction.cardId) && isAvailable(reaction, has, act), reaction.characterId, reaction.gives);
  for (const item of file.contradictions) {
    if (item.characterId === spared) continue;
    add(act => has(item.statementId) && item.cardIds.some(has) && isAvailable(item, has, act), item.characterId, item.gives, item.id);
  }
  for (const item of file.deductions) {
    add(act => isAvailable(item, has, act) && item.proofs.some(proof => proof.every(has)), file.scenes[0].id, undefined, item.fact.id);
  }

  for (const act of [1, 2] as const) {
    for (;;) {
      const ready = waiting.filter(source => source.open(act));
      if (!ready.length) break;
      waiting = waiting.filter(source => !ready.includes(source));
      for (const source of ready) {
        const sceneId = held.get(source.at)?.sceneId ?? source.at;
        for (const id of source.gives) if (!has(id) && id !== missing) held.set(id, { act, sceneId });
      }
    }
  }
  return held;
}
