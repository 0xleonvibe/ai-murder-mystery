// What an NPC says when there is no language model: its first words, what its script has to say to a question, and what it
// says when a claim of its own has fallen. For the rest it has a few phrases in its own way of speaking. All of it goes by
// what is known at the table, the culprit's like everybody else's.

import type { ClassicPhrase } from '@/types/case';
import type { Character, Clue, PreparedLine, Room, Scenario } from '@/types/game';

import { normalise } from '../case-engine/matching.ts';
import { readClueText } from '../clues.ts';
import { breakersOf, isBroken, lastLie, openLines } from '../scenarios/testimony.ts';
import { asksWhom, confrontedIn, isAboutSpeaker, isDirect, isInvitation, isNamedIn, isQuestion, subjectsOf, withoutNames } from './accusation.ts';
import { knownTo, mattersOf, primeSuspect, suspicionsOf, tableOf } from './suspicion.ts';
import { threadKey } from './table-talk.ts';
import type { Remark } from './table-talk.ts';

/** For characters without phrases of their own. */
const PHRASES: Record<ClassicPhrase, string[]> = {
  deny: ['不是我。', '你找错人了。', '这话可不能乱说。'],
  shrug: ['这说明不了什么。', '跟我有关，不等于就是我做的。', '就凭这个？'],
  dodge: ['先不说这个。', '这个回头再说。', '这话我不好接。'],
  again: ['我说过了：', '还是那句话：', '刚才就说了：'],
  done: ['该说的我都说了。', '我知道的就这些。', '再问也还是这几句。', '别的我想不起来了。', '没有新的了，再问问别人吧。'],
  ask: ['「{clue}」牵扯到{name}。{name}，你怎么说？', '{name}，「{clue}」跟你有关吧？你怎么说？'],
  suspect: ['我最怀疑{name}，就凭「{clue}」。', '「{clue}」摆在那儿，{name}说不清楚。'],
  vote: ['说不准，先写{name}。', '没有真凭实据，只能写{name}。', '谁都有可能，我写了{name}。'],
};
type Phrase = (name: string, trade: string) => string;
const INTRODUCTIONS: Phrase[] = [(name, trade) => `我是${name}，${trade}。`, (name, trade) => `我叫${name}，${trade}。`, (name, trade) => `${name}，${trade}。`];
/** Nobody has asked: whoever takes something back says first what it is about. */
const OWNING_UP = ['「{clue}」的事，我自己说。', '「{clue}」既然摆出来了，我不瞒了。'];
/** What everybody has to answer first, if there are no first words in the script. */
const FIRST_QUESTION = '出事的时候你在哪里？当时几点，在做什么？';

const phrasesOf = ({ phrases = PHRASES }: Character, kind: ClassicPhrase): string[] => phrases[kind];
const fill = (phrase: string, name: string, clue = ''): string => phrase.replaceAll('{name}', () => name).replaceAll('{clue}', () => clue);

/** Whether the words are this phrase, whatever has been filled in. */
function isFilledIn(phrase: string, words: string): boolean {
  let from = 0;
  return phrase.split(/\{(?:name|clue)\}/).every(part => {
    const at = words.indexOf(part, from);
    from = at + part.length;
    return at >= 0;
  });
}

/** What an NPC writes under its vote. `draw` picks the words. */
export function reasonFor(voter: Character, { name }: Character, clueName: string | undefined, draw: number): string {
  const phrases = phrasesOf(voter, clueName ? 'suspect' : 'vote');
  return fill(phrases[Math.floor(draw * phrases.length)], name, clueName);
}

export interface Contribution {
  text: string;
  /** How well it goes with the remark. 0: not at all. */
  fit: number;
  /** Nobody has heard it yet. */
  isNew: boolean;
  /** The remark is against the character: to say nothing would be an answer as well. */
  isDefence?: boolean;
}

/** What a character has to say to a remark: in front of everybody, or to `playerId` alone. */
export function contribute(room: Room, scenario: Scenario, characterId: string, remark: Remark, playerId?: string): Contribution {
  const voice = voiceOf(room, scenario, characterId, remark.characterId, playerId);
  const isForMe = isDirect(remark.words) && (playerId || remark.to === characterId);
  const words = isForMe ? `${voice.self.name}，${remark.words}` : remark.words;
  if (!voice.isKnown) return firstWords(voice, words);
  if (remark.clueId) return aboutClue(voice, remark.clueId);
  if (!words) return takeTheFloor(voice);
  // Whoever is spoken of by one of the others says something about that one in turn.
  const isRemark = room.characterControl[remark.characterId ?? '']?.kind === 'npc' && !isQuestion(words);
  return answer(voice, words, isRemark ? remark.characterId : undefined);
}

// ───────────────────────── a character and its listeners ─────────────────────────

/** Something that a character can say by now. */
interface Line extends Pick<PreparedLine, 'text' | 'keywords' | 'about'> {
  /** The clues it has to do with, the one that tells most first. */
  clues: { id: string; name?: string }[];
  /** Gives up a claim. */
  isRetreat?: boolean;
}

interface Voice {
  room: Room;
  scenario: Scenario;
  self: Character;
  /** What it can say by now, and what of that is still new to those who listen. */
  lines: Line[];
  fresh: Line[];
  isHeard: (text: string) => boolean;
  /** Has said who it is, or talks to somebody who has come for a word. */
  isKnown: boolean;
  /** Whom it answers, and who has come for a word: the characters. Nobody else hears it then. */
  asker?: string;
  listener?: string;
  /** Another phrase every time, and not the same as everybody else. */
  pick: <T>(phrases: T[]) => T;
}

/** The lines of a character. A script that a host has brought along may only say what a character tells the others. */
export function linesOf({ lines, testimony = { open: [], claimed: [], admitted: [] } }: Pick<Character, 'lines' | 'testimony'>): PreparedLine[] {
  const line = (text: string): PreparedLine => ({ text, availableInRound: 1, needs: [], keywords: [] });
  return lines ?? [...testimony.open.map(line), ...testimony.claimed.map(text => ({ ...line(text), isClaim: true }))];
}

function voiceOf(room: Room, scenario: Scenario, characterId: string, asker?: string, playerId?: string): Voice {
  const seat = scenario.characters.findIndex(({ id }) => id === characterId);
  const self = scenario.characters[seat];
  const aloud = room.groupChatHistory.filter(message => message.characterId === characterId);
  const inPrivate = playerId ? (room.privateChats[threadKey(playerId, characterId)] ?? []).filter(({ role }) => role === 'npc') : [];
  const heard = [...aloud, ...inPrivate].map(({ content }) => content);
  const isHeard = (text: string): boolean => heard.some(words => words.includes(text));

  const table = tableOf(room, scenario);
  const own = playerId ? room.discoveredClues[playerId] ?? [] : [];
  const cluesOf = (ids: string[]): Line['clues'] => [...room.publicClues, ...own].filter(({ id }) => ids.includes(id)).map(({ id, content }) => ({ id, name: readClueText(content).name }));
  const open = openLines(linesOf(self), playerId ? knownTo(room, scenario, playerId) : table, table);
  const fallen = open.filter(line => isBroken(line, table));
  const lines = open.flatMap((line): Line[] => {
    const { text, keywords, about, needs } = line;
    if (!fallen.includes(line)) return [{ text, keywords, about, clues: cluesOf(needs) }];
    const last = lastLie(line, fallen);
    return last.retreat ? [{ text: last.retreat, keywords, about, clues: [last, line].flatMap(lie => cluesOf(breakersOf(lie, table))), isRetreat: true }] : [];
  });
  const listener = room.players.find(({ id }) => id === playerId)?.assignedCharacterId;
  return {
    room, scenario, self, lines, fresh: lines.filter(({ text }) => !isHeard(text)), isHeard, isKnown: Boolean(playerId || aloud.length), asker: listener ?? asker, listener,
    pick: phrases => phrases[(seat + heard.length) % phrases.length],
  };
}

/** The name of a person or a clue tells more about what is wanted than any other word. */
const NAMED = 3;
/** 你是做什么的？ leaves no doubt. Any word that a line was written for tells more than 昨晚. */
const SELF = 4;
const EVENT = 1.5;
/** Of two lines that are as good, the one that has more of the words in it. */
const CLOSER = 0.1;

/** What a line has to be about, and how much that counts. */
type Wanted = Map<string, number>;

function wantedIn(words: string, { scenario, asker }: Voice): Wanted {
  const subjects = subjectsOf(words);
  const people = scenario.characters.filter(person => (person.id === asker ? isAboutSpeaker : isNamedIn)(words, person));
  return new Map([
    ...people.map(({ id }) => [id, NAMED] as const),
    ...(subjects.includes('event') ? [['event', EVENT] as const] : []),
    ...(subjects.includes('self') ? [['self', SELF] as const] : []),
  ]);
}

/** How well a line answers the words: by what it is about, and by the words they have in common, the longer the better. */
function fitOf({ text, keywords, about = '', clues }: Line, words: string, wanted: Wanted): number {
  const asked = normalise(words);
  const pairs = pairsOf(normalise(text)).filter(pair => asked.includes(pair));
  const named = clues.flatMap(({ name }) => (name && words.includes(name) ? [normalise(name)] : []));
  const own = [...named, ...(keywords.length ? keywords.map(normalise) : pairs)];
  const common = [...new Set(own)].filter(word => word.length > 1 && asked.includes(word)).join('').length;
  const fit = common + (named.length ? NAMED : 0) + (wanted.get(about) ?? 0);
  return fit && fit + CLOSER * new Set(pairs).size;
}

const pairsOf = (text: string): string[] => Array.from(text, (_, i) => text.slice(i, i + 2)).filter(({ length }) => length > 1);

/** The line that goes best with the words. */
function bestOf(lines: Line[], words: string, wanted: Wanted): { line?: Line; fit: number } {
  return lines.reduce<{ line?: Line; fit: number }>((best, line) => {
    const fit = fitOf(line, words, wanted);
    return fit > best.fit ? { line, fit } : best;
  }, { fit: 0 });
}

// ───────────────────────── what it says ─────────────────────────

/** Who it is and where it was, and what it has been asked for, if anything. */
function firstWords(voice: Voice, words: string): Contribution {
  const { self, lines, fresh, pick } = voice;
  const asked = withoutNames(words, [self]);
  const answered = bestOf(lines, asked, wantedIn(asked, voice));
  if (self.introduction) return { text: `${self.introduction}${answered.line?.text ?? ''}`, fit: answered.fit, isNew: true };
  const { line = fresh[0] } = answered.line ? answered : bestOf(lines, FIRST_QUESTION, wantedIn(FIRST_QUESTION, voice));
  return { text: `${pick(INTRODUCTIONS)(self.name, self.occupation)}${line?.text ?? ''}`, fit: answered.fit, isNew: true };
}

/** What has been said before is worth less than anything new, and more than nothing. */
const HEARD = 0.1;

function answer(voice: Voice, words: string, backTo?: string): Contribution {
  const { self, scenario, lines, fresh, pick } = voice;
  const isDefence = confrontedIn(words, scenario.characters).includes(self.id);
  const say = (kind: ClassicPhrase): string => pick(phrasesOf(self, kind));
  const opinion = asksWhom(words) && opinionOf(voice);
  if (opinion) return { ...opinion, isDefence };
  // Whoever has given way once does not do it again unless somebody asks.
  const known = isQuestion(words) ? lines : lines.filter(line => !line.isRetreat || fresh.includes(line));
  const asked = withoutNames(words, [self]);
  const wanted = isDefence ? new Map() : wantedIn(asked, voice);
  const [news, old] = [bestOf(fresh, asked, backTo ? new Map(wanted).set(backTo, NAMED) : wanted), bestOf(known, asked, wanted)];
  // What they have heard only comes up again when it fits far better.
  if (news.line && news.fit * 2 >= old.fit) return { text: news.line.text, fit: news.fit, isNew: true, isDefence };
  if (old.line) return { text: `${say('again')}${old.line.text}`, fit: old.fit * HEARD, isNew: false, isDefence };

  const confession = ownUp(voice);
  if (isDefence && confession) return { text: confession, fit: 0, isNew: true, isDefence };
  if (isDefence) return { text: say('deny'), fit: 0, isNew: false, isDefence };
  if (cluesIn(voice.room, words).some(({ id }) => isConcerned(voice, id))) return { text: say('shrug'), fit: 0, isNew: false, isDefence: true };
  return isQuestion(words) && !isInvitation(words, scenario.characters) ? { text: say('dodge'), fit: 0, isNew: false } : takeTheFloor(voice);
}

/** The clues on the table that are named. */
const cluesIn = ({ publicClues }: Room, words: string): Clue[] => publicClues.filter(({ content }) => {
  const { name } = readClueText(content);
  return name && words.includes(name);
});

/** A clue on the table has to do with the character. */
const isConcerned = ({ room, self }: Voice, clueId: string): boolean =>
  Boolean(room.publicClues.find(({ id }) => id === clueId)?.content.includes(self.name)) || linesOf(self).some(({ needs, brokenBy = [] }) => [...needs, ...brokenBy.flat()].includes(clueId));

/** Somebody has laid it on the table. */
function aboutClue(voice: Voice, clueId: string): Contribution {
  const concerned = voice.fresh.filter(({ clues }) => clues.some(({ id }) => id === clueId));
  const line = concerned.find(({ isRetreat }) => isRetreat) ?? concerned[0];
  if (line) return { text: line.text, fit: line.isRetreat ? 3 : 2, isNew: true };
  const question = questionTo(voice, clueId);
  if (question) return { text: question, fit: 1, isNew: true };
  const isTheirs = isConcerned(voice, clueId);
  return { text: voice.pick(phrasesOf(voice.self, isTheirs ? 'shrug' : 'done')), fit: isTheirs ? HEARD : 0, isNew: false };
}

/**
 * Nobody has asked for anything: it brings something up. That is a clue somebody has to answer for, once in every phase,
 * then what it has to take back itself. After that it talks of the others and of that evening, and in the end of whom it
 * suspects. What needs a question or a clue it keeps to itself.
 */
function takeTheFloor(voice: Voice): Contribution {
  const { room, fresh, pick, self } = voice;
  const isLastRound = room.currentPhase === 'FINAL_DISCUSSION';
  const topics = fresh.filter(({ about, isRetreat }) => !isRetreat && about !== 'self' && (about || !linesOf(self).some(line => line.about)));
  const topic = topics.length ? pick(topics).text : undefined;
  const [question, confession, thought] = [questionTo(voice), ownUp(voice, isLastRound ? 2 : 1), opinionOf(voice)];
  const opinion = thought?.isNew ? thought.text : undefined;
  const last = isLastRound ? [opinion, topic] : [topic, opinion];
  const text = (hasBeenAsked(voice) ? [confession, ...last, question] : [question, confession, ...last]).find(Boolean);
  return { text: text ?? pick(phrasesOf(self, 'done')), fit: 0, isNew: Boolean(text) };
}

/** Takes something back that nobody has asked about, up to so many things in one go. */
function ownUp({ self, fresh }: Voice, atMost = 1): string | undefined {
  const pending = [...new Map(fresh.filter(({ isRetreat }) => isRetreat).map(line => [line.text, line])).values()].slice(0, atMost);
  return pending.map(({ text, clues: [clue] }, i) => `${clue?.name ? fill(OWNING_UP[i % OWNING_UP.length], self.name, clue.name) : ''}${text}`).join('') || undefined;
}

/** Asks somebody who is there about a clue that they have to answer for, the latest one first. Nobody has to answer the same twice. */
function questionTo({ room, scenario, self, listener, isHeard, pick }: Voice, clueId?: string): string | undefined {
  const open = mattersOf(room, scenario).filter(({ characterId, clue, isSettled }) =>
    !isSettled && characterId !== self.id && (!listener || characterId === listener) && !self.spares?.includes(characterId) && (!clueId || clue.id === clueId));
  const [matter] = open.sort((a, b) => room.publicClues.indexOf(b.clue) - room.publicClues.indexOf(a.clue));
  if (!matter) return undefined;
  const phrases = phrasesOf(self, 'ask').map(phrase => fill(phrase, nameOf(scenario, matter.characterId), matter.clueName));
  return phrases.some(isHeard) ? undefined : pick(phrases);
}

/** Whether somebody has put such a question since the phase began. */
function hasBeenAsked({ room, scenario }: Voice): boolean {
  const since = room.groupChatHistory.slice(room.groupChatHistory.findLastIndex(({ role, kind }) => role === 'system' && !kind) + 1);
  return since.some(({ role, characterId, content }) => {
    const asker = role === 'npc' && scenario.characters.find(({ id }) => id === characterId);
    return asker && phrasesOf(asker, 'ask').some(phrase => isFilledIn(phrase, content));
  });
}

/** Whom it suspects, and for which clue. If that is somebody whom it spares, or who has come for a word, it says nothing of it. */
function opinionOf({ room, scenario, self, listener, isHeard, pick }: Voice): Contribution | undefined {
  const known = suspicionsOf(room, scenario, self.id).filter(({ characterId, clueName }) => clueName && characterId !== listener && !self.spares?.includes(characterId));
  if (!known.length) return undefined;
  const { suspect, clueName } = primeSuspect(room, scenario, self, scenario.characters.filter(({ id }) => known.some(({ characterId }) => characterId === id)));
  const phrases = phrasesOf(self, 'suspect').map(phrase => fill(phrase, suspect.name, clueName));
  const heard = phrases.find(isHeard);
  return heard ? { text: `${pick(phrasesOf(self, 'again'))}${heard}`, fit: NAMED * HEARD, isNew: false } : { text: pick(phrases), fit: NAMED, isNew: true };
}

const nameOf = ({ characters }: Scenario, characterId: string): string => characters.find(({ id }) => id === characterId)!.name;
