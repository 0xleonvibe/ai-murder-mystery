// The only door between the solution and the client. Every field is picked by hand: nothing is spread from the case
// file, so a field added there later stays on the server until somebody decides otherwise here.

import type {
  CaseAssets, CaseCard, CaseFile, CaseState, CaseView, Cutscene, CutsceneView, DeductionView, DetectiveView, EpilogueView, EvidenceView, HotspotRect,
  HotspotView, Id, SceneView, SuspectView,
} from '@/types/case';

import { projectAssets } from './assets.ts';
import { cardView } from './cards.ts';
import { hintSoFar } from './hints.ts';
import { accusationKey, indexCase, isAvailable, isYetToCome, optionKey, sceneListed, sceneOpen, triedPairs } from './rules.ts';
import { scoreCase } from './scoring.ts';
import { SHOWDOWN_LIVES, actOf, cutscenesSoFar, gateProgress, hasIn, stageAfter } from './state.ts';

export interface ProjectionContext {
  roomId: string;
  code: string;
  rev: number;
  /** The full manifest, or null while the case has no pictures yet. Filtered here. */
  assets: CaseAssets | null;
  detectives: DetectiveView[];
  nextGameBy?: string;
  llm: 'live' | 'offline';
  rects: Record<Id, HotspotRect>;
}

/** The log is for what is new. Whatever a screen has to know for good is in the view itself. */
const LOG_SHOWN = 50;

/**
 * Same order for everybody in a room and across reloads, but unrelated to the order in the script, where the right
 * answer tends to have a favourite place.
 */
function shuffled<T extends { id: string }>(items: T[], salt: string): T[] {
  const rank = (id: string): number => {
    let hash = 2166136261;
    for (const char of `${salt}/${id}`) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
    return (hash ^ (hash >>> 13)) >>> 0;
  };
  return [...items].sort((a, b) => rank(a.id) - rank(b.id));
}

export function toCaseCard(file: CaseFile, assets?: CaseAssets | null): CaseCard {
  return {
    id: file.id, theme: file.theme, title: file.title, subtitle: file.subtitle, era: file.era, place: file.place,
    blurb: file.blurb, teaser: file.teaser ?? file.blurb.split(/(?<=[。！？])/)[0],
    difficulty: file.difficulty, estimatedMinutes: file.estimatedMinutes, isTutorial: file.theme === 'tutorial',
    ...(assets ? { keyart: assets.keyart } : {}),
    suspects: file.characters.map(person => {
      const portrait = assets?.sprites[person.id]?.neutral;
      return { id: person.id, name: person.name, title: person.title, ...(portrait ? { portrait } : {}) };
    }),
  };
}

export function projectCase(file: CaseFile, state: CaseState, ctx: ProjectionContext): CaseView {
  const index = indexCase(file);
  const has = hasIn(state);
  const act = actOf(state, file);
  const gate = gateProgress(file, state);
  const briefing = state.stage === 'briefing' || state.stage === 'prologue';
  const nextStage = stageAfter(state.stage, file);
  const played = cutscenesSoFar(file, state);
  const hint = hintSoFar(file, state);
  const pairs = triedPairs(state.tried);
  const cards = (ids: Iterable<Id>) => [...ids].filter(has).map(id => cardView(index, state, id)).filter(card => card !== undefined);
  const questions = briefing ? [] : file.deductions.filter(item => has(item.fact.id) || isAvailable(item, has, act));
  const rectOf = (hotspotId: Id): HotspotRect => ctx.rects[hotspotId] ?? { x: 45, y: 45, w: 10, h: 10 };
  // Cards are listed in the order they were found; the case file's own order would hint at what is still missing.
  const found = (known: Map<Id, unknown>): Id[] => state.unlocked.filter(id => known.has(id));

  const view: CaseView = {
    roomId: ctx.roomId, code: ctx.code, mode: 'detective', rev: ctx.rev, stage: state.stage, act,
    case: {
      id: file.id, theme: file.theme, title: file.title, subtitle: file.subtitle, era: file.era, place: file.place,
      victim: { id: file.victim.id, name: file.victim.name, age: file.victim.age, title: file.victim.title, intro: file.victim.intro },
      publicFacts: { what: file.publicFacts.what, when: file.publicFacts.when, where: file.publicFacts.where, background: file.publicFacts.background },
      publicTimeline: file.publicTimeline.map(({ time, text, at }) => ({ time, text, ...(at !== undefined ? { at } : {}) })),
      assistant: { id: file.assistant.id, name: file.assistant.name, intro: file.assistant.intro, banter: file.assistant.banter },
    },
    assets: ctx.assets && projectAssets(ctx.assets, file, state),
    detectives: ctx.detectives,
    ...(ctx.nextGameBy ? { nextGameBy: ctx.nextGameBy } : {}),
    scenes: briefing ? [] : file.scenes.filter(scene => sceneListed(scene, act)).map((scene): SceneView => {
      const open = sceneOpen(index, scene, has, act);
      const visited = has(scene.id);
      const hotspots = visited ? scene.hotspots.filter(hotspot => isAvailable(hotspot, has, act)) : [];
      return {
        id: scene.id, name: scene.name, ...(visited ? { description: scene.description } : {}), locked: !open,
        ...(!open && scene.lockedHint ? { lockedHint: scene.lockedHint } : {}),
        visited, ambience: scene.ambience,
        hotspots: hotspots.map(({ id, label, gives }): HotspotView => {
          const done = has(id), gave = done && gives?.evidence?.filter(has);
          return { id, label, rect: rectOf(id), done, ...(gave && gave.length ? { gave } : {}) };
        }),
        notYet: !visited ? [] : scene.hotspots.flatMap(hotspot => (
          hotspot.notYet && isYetToCome(hotspot, has, act) ? [{ id: hotspot.id, rect: rectOf(hotspot.id), text: hotspot.notYet }] : []
        )),
        exhausted: visited && hotspots.every(hotspot => has(hotspot.id)),
      };
    }),
    suspects: file.characters.map((person): SuspectView => {
      const broken = file.contradictions.filter(item => item.characterId === person.id && has(item.id)).length;
      // Nobody but the culprit has more than two lies, so a face for the third one would name them (R8).
      const mood = broken >= 2 ? 'sorrow' : broken ? 'guarded' : 'neutral';
      const met = has(person.id), thread = state.threads[person.id] ?? [];
      return {
        id: person.id, name: person.name, age: person.age, gender: person.gender, title: person.title, intro: person.intro, homeSceneId: person.homeSceneId,
        met, cracks: broken, mood,
        topics: !met ? [] : file.topics.filter(topic => topic.characterId === person.id && isAvailable(topic, has, act)).map(topic => ({
          id: topic.id, label: topic.label, question: topic.question, done: has(topic.id), isNew: !has(topic.id) && Boolean(topic.requires || topic.act === 2),
        })),
        thread,
        shown: [...new Set(thread.flatMap(({ speaker, cardIds }) => (speaker === 'detective' && cardIds) || []))],
        tried: pairs.filter(({ statementId }) => index.statements.get(statementId)?.characterId === person.id),
      };
    }),
    evidence: found(index.evidence).map((id): EvidenceView => {
      const item = index.evidence.get(id)!;
      return {
        id, kind: 'evidence', title: item.name, brief: item.brief, category: item.kind, text: item.text, ...(item.document ? { document: item.document } : {}),
        points: (item.examine ?? []).map(point => {
          const rect = ctx.rects[point.id];
          return {
            id: point.id, label: point.label, ...(rect ? { at: { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, w: rect.w, h: rect.h } } : {}),
            ...(has(point.id) ? { text: point.text } : {}),
          };
        }),
      };
    }),
    statements: cards(found(index.statements)),
    facts: cards(found(index.facts)),
    deductions: questions.map((item): DeductionView => {
      const proof = state.proofs[item.id];
      const status = has(item.fact.id) ? 'solved' : proof ? 'linked' : 'open';
      const said = hintSoFar(file, state, item.id);
      return {
        id: item.id, question: item.question, slots: item.proofs[0].length, status, core: item.core, ...(proof ? { proof } : {}),
        ...(status === 'linked' ? {
          options: shuffled(item.options, `${ctx.roomId}/${item.id}`).map(({ id, text, feedback }) => ({
            id, text, ...(state.tried.includes(optionKey(item.id, id)) ? { wrong: feedback } : {}),
          })),
        } : {}),
        ...(status === 'solved' ? { fact: { id: item.fact.id, title: item.fact.title, text: item.fact.text } } : {}),
        ...(said ? { hint: said } : {}),
      };
    }),
    credibility: state.credibility,
    progress: {
      contradictions: file.contradictions.filter(({ id }) => has(id)).length,
      gate: gate.open ? 1 : (Math.min(3, Math.floor(gate.ratio * 4)) / 4) as 0 | 0.25 | 0.5 | 0.75,
    },
    canAdvance: gate.open,
    ...(nextStage ? { nextStage } : {}),
    ...(hint ? { hint } : {}),
    hintsUsed: state.counters.hints,
    tips: state.tipsShown.flatMap(key => file.assistant.tips[key] ?? []),
    pastCutscenes: played.filter(({ stage }) => stage !== state.stage).map(({ stage, scene }) => ({ stage, ...cutsceneView(scene) })),
    log: state.log.slice(-LOG_SHOWN),
    llm: ctx.llm,
  };

  const playing = played.find(({ stage }) => stage === state.stage);
  if (playing) view.cutscene = cutsceneView(playing.scene);
  if (state.stage === 'accusation') {
    view.accusationForm = {
      suspects: file.characters.map(({ id, name }) => ({ id, name, ...(state.tried.includes(accusationKey(id)) ? { rejected: true } : {}) })),
      methods: shuffled(file.solution.methods, `${ctx.roomId}/methods`).map(({ id, text }) => ({ id, text })),
      motives: shuffled(file.solution.motives, `${ctx.roomId}/motives`).map(({ id, text }) => ({ id, text })),
    };
  }
  if (state.stage === 'showdown') {
    const round = file.showdown.rounds[state.showdownRound];
    view.showdown = {
      // The showdown only starts against the person who was rightly accused, so this tells the players nothing new.
      opponentId: file.solution.culpritId, roundId: round.id, round: state.showdownRound + 1, totalRounds: file.showdown.rounds.length,
      rebuttal: round.rebuttal, prompt: round.prompt, misses: state.counters.showdownMisses, lives: SHOWDOWN_LIVES,
      said: [...file.showdown.intro, ...file.showdown.rounds.slice(0, state.showdownRound).flatMap(torn => torn.success)],
    };
  }
  if (state.stage === 'epilogue' && state.ending) view.epilogue = epilogueView(file, state);
  return view;
}

function cutsceneView({ title, beats }: Cutscene): CutsceneView {
  return { ...(title ? { title } : {}), beats: beats.map(({ text, speaker, emotion, backdrop }) => ({ text, speaker, emotion, backdrop })) };
}

function epilogueView(file: CaseFile, state: CaseState): EpilogueView {
  const ending = state.ending!;
  const accusedId = state.accusation?.culpritId ?? null;
  const has = hasIn(state);
  const view: EpilogueView = {
    ending, title: file.endings[ending].title, paragraphs: file.endings[ending].paragraphs, accusedId,
    ...(state.clock ? { worked: state.clock.worked } : {}),
    ...(ending === 'wrong' && accusedId ? { wrongLines: file.wrongAccusation[accusedId] ?? [] } : {}),
    ...(ending === 'solved' || ending === 'perfect' ? { said: [...file.showdown.rounds.at(-1)!.success, ...file.showdown.confession] } : {}),
  };
  if (!state.truthRevealed) return view;
  const placeOf = (evidenceId: Id): string => file.scenes.find(scene => scene.hotspots.some(hotspot => hotspot.gives?.evidence?.includes(evidenceId)))?.name ?? '问话中';
  view.truth = {
    culpritId: file.solution.culpritId, method: file.solution.methodExplained, motive: file.solution.motiveExplained,
    replay: file.truthReplay, epilogues: file.epilogues,
    missed: file.evidence.filter(item => !has(item.id)).map(item => ({ id: item.id, title: item.name, where: placeOf(item.id) })),
    score: scoreCase(file, state),
  };
  return view;
}
