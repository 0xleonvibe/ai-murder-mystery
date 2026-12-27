// Shape validation for authored cases. Error text names paths and types only, never authored content.

import { z } from 'zod';

import { EMOTIONS } from '../../types/case.ts';
import type { CaseFile } from '@/types/case';

const id = (prefix: string, body: string) => z.string().regex(new RegExp(`^${prefix}_${body}$`), `must look like ${prefix}_…`);
const suspectId = id('ch', '[a-e]');
const sceneId = id('sc', '[1-9]');
const evidenceId = id('ev', '\\d{2}');
const statementId = id('st', '\\d{2}');
const factId = id('fa', '\\d{2}');
const cardId = z.union([evidenceId, statementId, factId]);
const anyId = z.string().regex(/^(ch_[a-e]|sc_[1-9]|hs_\d{3}|(ev|ex|st|tp|ct|fa)_\d{2})$/, 'must be a known kind of id');
const text = z.string().trim().min(1);
const act = z.union([z.literal(1), z.literal(2)]);

const condition = z.strictObject({
  all: z.array(anyId).optional(), any: z.array(anyId).optional(), none: z.array(anyId).optional(), act: act.optional(),
});
const speaker = z.union([suspectId, z.literal('ch_z'), z.literal('narrator'), z.literal('detective')]);
const line = z.strictObject({ speaker, text, emotion: z.enum(EMOTIONS).optional(), records: statementId.optional() });
const minutes = z.number().int().min(-10080).max(20160);
const lines = z.array(line).min(1);
const gains = z.strictObject({
  evidence: z.array(evidenceId).optional(), statements: z.array(statementId).optional(), scenes: z.array(sceneId).optional(),
});
const gate = z.strictObject({ of: z.array(anyId).min(1), need: z.number().int().min(1) });
const cutscene = z.strictObject({
  title: text.optional(),
  beats: z.array(z.strictObject({
    text, speaker: speaker.optional(), emotion: z.enum(EMOTIONS).optional(),
    backdrop: z.union([sceneId, z.enum(['keyart', 'interlude', 'black'])]).optional(),
  })).min(3),
  gives: gains.optional(),
});
const choice = z.strictObject({ id: z.string().regex(/^[a-d]$/), text, correct: z.boolean() });
const ending = z.strictObject({ title: text, paragraphs: z.array(text).min(1) });
const ambience = z.enum([
  'blizzard', 'fireplace', 'wind_attic', 'machine_room', 'rain_street', 'city_night', 'dance_hall', 'quiet_room',
  'night_insects', 'temple', 'market', 'river', 'train', 'garden_day',
]);
const tip = z.enum([
  'first_scene', 'first_evidence', 'first_interview', 'first_statement', 'first_confront', 'first_deduction', 'can_advance',
  'can_accuse', 'showdown',
]);

const goal = { text, points: z.number().int().min(1).max(3) };
const phrases = z.array(text).min(1);
const classic = z.strictObject({
  blurb: text,
  narrations: z.strictObject({
    READING: text, INTRO: text, DISCUSSION_1: text, INVESTIGATION_1: text, DISCUSSION_2: text, INVESTIGATION_2: text,
    FINAL_DISCUSSION: text, VOTING: text, REVEAL: text,
  }),
  pocketable: z.array(evidenceId),
  finds: z.array(z.strictObject({ cardId: evidenceId, sceneId, act, text })),
  sights: z.array(z.strictObject({ sceneId, act, text })),
  roles: z.array(z.strictObject({
    characterId: suspectId, introduction: text,
    answers: z.array(z.strictObject({
      about: z.union([suspectId, z.enum(['ch_v', 'event', 'self'])]), text, keywords: z.array(z.string().trim().min(2)).min(3),
      lie: id('ct', '\\d{2}').optional(),
    })),
    phrases: z.strictObject({
      deny: phrases, shrug: phrases, dodge: phrases, again: phrases, done: phrases, ask: phrases, suspect: phrases, vote: phrases,
    }),
    retreats: z.array(z.strictObject({ contradictionId: id('ct', '\\d{2}'), text })),
    spares: z.array(suspectId),
    goals: z.array(z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('vote_right'), ...goal }),
      z.strictObject({ kind: z.literal('not_accused'), ...goal }),
      z.strictObject({ kind: z.literal('votes_at_most'), votes: z.number().int().min(0).max(2), ...goal }),
      z.strictObject({ kind: z.literal('other_not_accused'), characterId: suspectId, ...goal }),
      z.strictObject({ kind: z.enum(['card_shown', 'card_hidden']), cardId: evidenceId, ...goal }),
    ])),
  })),
});

const caseSchema = z.strictObject({
  schemaVersion: z.literal(2),
  id: z.string().regex(/^[a-z][a-z0-9-]+$/),
  theme: z.enum(['tutorial', 'storm', 'tang', 'shanghai']),
  title: text, subtitle: text, era: text, place: text, blurb: text, teaser: text.optional(),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  estimatedMinutes: z.number().int().positive(),
  victim: z.strictObject({ id: z.literal('ch_v'), name: text, age: z.number().int().min(18), title: text, intro: text }),
  publicFacts: z.strictObject({ what: text, when: text, where: text, background: text }),
  publicTimeline: z.array(z.strictObject({ time: text, text, at: minutes.optional() })),
  assistant: z.strictObject({
    id: z.literal('ch_z'), name: text, intro: text, tips: z.partialRecord(tip, text), banter: z.array(text).min(4),
  }),
  characters: z.array(z.strictObject({
    id: suspectId, name: text, age: z.number().int().min(18), gender: z.enum(['female', 'male']), title: text, intro: text,
    personality: text, speakingStyle: text, homeSceneId: sceneId,
    greeting: lines, deflections: z.array(line).min(8), rebuffs: z.array(line).min(3), knowledge: z.array(text).min(3),
    hides: z.array(z.strictObject({ behaviour: text, secret: text, revealedWhen: condition })).min(1),
    isCulprit: z.boolean(), privateScript: text, secrets: z.array(text).min(1),
    objectives: z.array(z.strictObject({ description: text, type: z.enum(['primary', 'secondary']), isSecret: z.boolean() })).min(1),
    alibi: z.strictObject({ claimed: text, truth: text }),
    relationships: z.array(z.strictObject({ characterId: suspectId, publicRelation: text, privateRelation: text })),
  })).min(2),
  scenes: z.array(z.strictObject({
    id: sceneId, name: text, act, description: text, unlock: condition.optional(), lockedHint: text.optional(), ambience,
    hotspots: z.array(z.strictObject({
      id: id('hs', '\\d{3}'), label: text, text, act: act.optional(), requires: condition.optional(), notYet: text.optional(), gives: gains.optional(),
    })).min(3),
  })).min(1),
  evidence: z.array(z.strictObject({
    id: evidenceId, name: text, kind: z.enum(['object', 'document', 'trace', 'photo']), brief: text, text, document: text.optional(),
    examine: z.array(z.strictObject({ id: id('ex', '\\d{2}'), label: text, text, gives: gains.optional() })).optional(),
  })),
  statements: z.array(z.strictObject({
    id: statementId, characterId: suspectId, text, time: text.optional(), at: minutes.optional(), truth: z.enum(['true', 'false', 'partial']),
    brokenBy: id('ct', '\\d{2}').optional(),
  })),
  topics: z.array(z.strictObject({
    id: id('tp', '\\d{2}'), characterId: suspectId, label: text, question: text, keywords: z.array(z.string().trim().min(2)).min(4),
    act: act.optional(), requires: condition.optional(), lines, gives: gains.optional(),
  })),
  reactions: z.array(z.strictObject({
    characterId: suspectId, cardId, requires: condition.optional(), lines, gives: gains.optional(),
  })),
  contradictions: z.array(z.strictObject({
    id: id('ct', '\\d{2}'), characterId: suspectId, statementId, cardIds: z.array(cardId).min(1), requires: condition.optional(),
    lines, gives: gains.optional(),
  })),
  deductions: z.array(z.strictObject({
    id: id('dd', '\\d{2}'), question: text, act: act.optional(), requires: condition.optional(),
    proofs: z.array(z.array(cardId).min(2).max(3)).min(1),
    options: z.array(z.strictObject({ id: z.string().regex(/^[a-c]$/), text, correct: z.boolean(), feedback: text })).length(3),
    fact: z.strictObject({ id: factId, title: text, text }),
    hints: z.tuple([text, text, text]), core: z.boolean(),
  })),
  prologue: cutscene, interlude: cutscene.optional(),
  gates: z.strictObject({ act1: gate.optional(), accuse: gate }),
  solution: z.strictObject({
    culpritId: suspectId, methods: z.array(choice).length(4), motives: z.array(choice).length(4), methodExplained: text, motiveExplained: text,
  }),
  showdown: z.strictObject({
    intro: lines, confession: lines,
    rounds: z.array(z.strictObject({
      id: id('sd', '\\d'), rebuttal: lines, prompt: text, cardIds: z.array(cardId).min(1), success: lines, miss: lines,
    })).min(2),
  }),
  wrongAccusation: z.record(suspectId, lines),
  endings: z.strictObject({ perfect: ending, solved: ending, wrong: ending, cold: ending }),
  epilogues: z.array(z.strictObject({ characterId: z.union([suspectId, z.literal('ch_z'), z.literal('ch_v')]), text })),
  truthReplay: z.array(z.strictObject({
    time: text, text, sceneId: sceneId.optional(), characterIds: z.array(z.union([suspectId, z.literal('ch_v')])).optional(),
  })),
  classic: classic.optional(),
});

export interface Issue {
  level: 'error' | 'warning';
  code: string;
  at: string;
  message: string;
}

export function parseCase(raw: unknown): { file?: CaseFile; issues: Issue[] } {
  const result = caseSchema.safeParse(raw);
  // Without a cast, so that the compiler finds it when this schema and the type drift apart.
  if (result.success) return { file: result.data, issues: [] };
  return {
    issues: result.error.issues.map(issue => ({
      level: 'error', code: 'shape', at: issue.path.map(String).join('.') || '(root)', message: issue.message,
    })),
  };
}
