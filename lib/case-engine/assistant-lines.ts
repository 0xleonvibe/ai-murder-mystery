// What the assistant says, apart from the tips. All of it is recorded, so a sentence written anywhere else stays silent:
// `assistantLines` lists everything that one case can hear for scripts/assets/voices/voice-lines.ts.

import type { CaseFile, Id } from '@/types/case';

import { countOf } from '../numerals.ts';
import { cardTitle } from './cards.ts';
import { indexCase } from './rules.ts';

export const REMARKS = {
  alreadyBroken: '这句话已经站不住脚了，不用再追。',
  almost: '方向对了，还差点什么。再找找能把它钉死的东西。',
  triedPair: '这两样已经对过了，对不上。',
  triedRefutation: '这张刚才已经出过了。',
  noneFit: '这几张跟这个问题都搭不上。',
  askAgain: '换个更具体的问法试试。',
  // The names of the button at the bottom of the map: components/case/map/Onward.tsx.
  nextAct: '能查的都查得差不多了。回地图，底下就是「进入下一幕」。',
  petition: '能查的都查得差不多了。回地图，底下就是「写结案呈文」。',
  review: '把手上的东西再对一遍，总有哪句话说不通。',
};

export const someFit = (hits: number): string => `这里面有${countOf(hits)}张用得上，剩下的换一换。`;

/** From vague to exact. */
export type Advice = [string, string, string];

/** What to do next. */
export const ADVICE = {
  firstTalk: (person: string) => ['先跟在场的人打个照面吧。', '去「问话」里挑个人聊聊。', `从${person}问起。`],
  scene: (scene: string) => ['有个地方还没去过。', '打开地图看看，有扇门是开着的。', `去「${scene}」走一趟。`],
  hotspot: (scene: string, label: string, left: number) => ['有个地方你看得不够仔细。', `「${scene}」里还有${countOf(left)}处没看。`, `去「${scene}」，看看${label}。`],
  point: (evidence: string, label: string) => ['手上有件东西还没细看。', `把「${evidence}」拿出来再看一遍。`, `「${evidence}」的${label}，凑近看。`],
  stranger: (person: string) => ['还有人没打过照面。', '去「问话」里看看漏了谁。', `去见见${person}。`],
  topic: (person: string, label: string) => ['有人还有话没说完。', `再去找${person}聊聊。`, `问${person}「${label}」。`],
  contradiction: (person: string, statement: string, card: string) => ['有人说的话，跟你手里的东西对不上。', `把${person}的证词从头读一遍。`, `${person}说「${statement}」，拿「${card}」去对质。`],
  reaction: (person: string, card: string) => ['有件东西，该拿去给人看看。', `${person}也许认得你手里的某样东西。`, `把「${card}」拿给${person}看。`],
  deduction: (question: string, lastHint: string) => ['推理板上有个疑问，你手里的东西已经够了。', `想想这个：${question}`, lastHint],
} satisfies Record<string, (...names: never[]) => Advice>;

export function assistantLines(file: CaseFile): string[] {
  const index = indexCase(file);
  const name = (id: Id): string => index.characters.get(id)?.name ?? '';
  const title = (id: Id): string => cardTitle(index, id);
  const advice: Advice[] = [
    ADVICE.firstTalk(file.characters[0].name),
    ...file.characters.map(person => ADVICE.stranger(person.name)),
    ...file.scenes.flatMap(scene => [ADVICE.scene(scene.name), ...scene.hotspots.map(({ label }, i) => ADVICE.hotspot(scene.name, label, i + 1))]),
    ...file.evidence.flatMap(item => (item.examine ?? []).map(({ label }) => ADVICE.point(item.name, label))),
    ...file.topics.map(({ characterId, label }) => ADVICE.topic(name(characterId), label)),
    ...file.contradictions.flatMap(({ characterId, statementId, cardIds }) => cardIds.map(card => ADVICE.contradiction(name(characterId), title(statementId), title(card)))),
    ...file.reactions.filter(({ gives }) => gives).map(({ characterId, cardId }) => ADVICE.reaction(name(characterId), title(cardId))),
    ...file.deductions.map(({ question, hints }) => ADVICE.deduction(question, hints[2])),
  ];
  const slots = Math.max(...file.deductions.flatMap(({ proofs }) => proofs.map(({ length }) => length)));
  const written = file.deductions.flatMap(({ hints, options }) => [...hints, ...options.map(({ feedback }) => feedback)]);
  return [...new Set([...Object.values(REMARKS), ...Array.from({ length: slots - 1 }, (_, i) => someFit(i + 1)), ...advice.flat(), ...written])];
}
