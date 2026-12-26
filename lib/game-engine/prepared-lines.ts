// What an NPC says when there is no language model: the lines that its script has ready, which anybody could hear for the
// asking, and a few phrases that make a conversation of them. The phrases go by what is known at the table, and they are
// the same for everybody, the culprit included.

import type { Character, PreparedLine, Room, Scenario } from '@/types/game';

import { normalise } from '../case-engine/matching.ts';
import { readClueText } from '../clues.ts';
import { accusedIn } from './accusation.ts';
import { primeSuspect } from './memory-manager.ts';
import { openRound } from './room-investigation.ts';
import { threadKey } from './table-talk.ts';
import type { Remark } from './table-talk.ts';

type Phrase = (first: string, second: string) => string;
const INTRODUCTIONS: Phrase[] = [(name, trade) => `我是${name}，${trade}。`, (name, trade) => `我叫${name}，${trade}。`, (name, trade) => `${name}，${trade}。`];
const QUESTIONS: Phrase[] = [(clue, name) => `「${clue}」牵扯到${name}。${name}，你怎么说？`, (clue, name) => `${name}，「${clue}」跟你有关吧？你怎么说？`];
const DENIALS = ['不是我。', '你找错人了。', '这话可不能乱说。'];
const DEFENCES = ['这说明不了什么。', '跟我有关，不等于就是我做的。', '就凭这个？'];
const EVASIONS = ['先不说这个。', '这个回头再说。', '这话我不好接。'];
const REPEATS = ['我说过了：', '还是那句话：', '刚才就说了：'];
const CLOSINGS = ['该说的我都说了。', '我知道的就这些。', '再问也还是这几句。', '别的我想不起来了。', '没有新的了，再问问别人吧。'];

/** What everybody has to answer first. */
const FIRST_QUESTION = '出事的时候你在哪里？当时几点，在做什么？';

export interface Contribution {
  text: string;
  /** How well something new goes with the remark. 0: not at all. */
  fit: number;
  /** It is worth breaking a silence for. */
  isNew: boolean;
  /** The remark is against the character: to say nothing would be an answer as well. */
  isDefence?: boolean;
}

/** What a character has to say to a remark: in front of everybody, or to `playerId` alone. */
export function contribute(room: Room, scenario: Scenario, characterId: string, remark: Remark, playerId?: string): Contribution {
  const voice = voiceOf(room, scenario, characterId, playerId);
  if (remark.clueId) return aboutClue(voice, remark.clueId);
  if (!voice.isKnown) return firstWords(voice, remark.words);
  return remark.words ? answer(voice, playerId ? `${voice.self.name}，${remark.words}` : remark.words) : takeTheFloor(voice);
}

/** The lines of a character. A script that a host has brought along may only say what a character tells the others. */
export const linesOf = ({ lines, testimony }: Character): PreparedLine[] =>
  lines ?? [...(testimony?.open ?? []), ...(testimony?.claimed ?? [])].map(text => ({ text, availableInRound: 1, needs: [], keywords: [] }));

// ───────────────────────── a character and its listeners ─────────────────────────

interface Voice {
  room: Room;
  scenario: Scenario;
  self: Character;
  /** What it can say by now, and what of that is still new to those who listen. */
  lines: PreparedLine[];
  fresh: PreparedLine[];
  isHeard: (text: string) => boolean;
  /** Has said who it is, or talks to somebody who has come for a word. */
  isKnown: boolean;
  /** Another phrase every time, and not the same as everybody else. */
  pick: <T>(phrases: T[]) => T;
}

function voiceOf(room: Room, scenario: Scenario, characterId: string, playerId?: string): Voice {
  const seat = scenario.characters.findIndex(({ id }) => id === characterId);
  const self = scenario.characters[seat];
  const aloud = room.groupChatHistory.filter(message => message.characterId === characterId);
  const inPrivate = playerId ? (room.privateChats[threadKey(playerId, characterId)] ?? []).filter(({ role }) => role === 'npc') : [];
  const heard = [...aloud, ...inPrivate].map(({ content }) => content);
  const isHeard = (text: string): boolean => heard.some(words => words.includes(text));

  const clues = new Set([...room.publicClues, ...(playerId ? room.discoveredClues[playerId] ?? [] : [])].map(({ id }) => id));
  const round = openRound(room, scenario);
  const lines = linesOf(self).filter(({ availableInRound, needs }) => availableInRound <= round && needs.every(id => clues.has(id)));
  // The latest news first.
  const fresh = lines.filter(({ text }) => !isHeard(text)).sort((a, b) => Number(b.needs.length > 0) - Number(a.needs.length > 0));
  return {
    room, scenario, self, lines, fresh, isHeard, isKnown: Boolean(playerId || aloud.length),
    pick: phrases => phrases[(seat + heard.length) % phrases.length],
  };
}

/** How well a line answers the words: by the ones they have in common, the longer the better. */
function fitOf({ text, keywords }: PreparedLine, words: string): number {
  const asked = normalise(words);
  const own = keywords.length ? keywords.map(normalise) : pairsOf(normalise(text));
  return [...new Set(own)].filter(word => word.length > 1 && asked.includes(word)).join('').length;
}

const pairsOf = (text: string): string[] => Array.from(text, (_, i) => text.slice(i, i + 2));

function bestOf(lines: PreparedLine[], words: string): { line?: PreparedLine; fit: number } {
  return lines.reduce<{ line?: PreparedLine; fit: number }>((best, line) => {
    const fit = fitOf(line, words);
    return fit > best.fit ? { line, fit } : best;
  }, { fit: 0 });
}

// ───────────────────────── what it says ─────────────────────────

/** Who it is, and where it was at the time, unless it has been asked for something else. */
function firstWords({ self, lines, fresh, pick }: Voice, words: string): Contribution {
  const wanted = bestOf(lines, words);
  const { line = fresh[0] } = wanted.line ? wanted : bestOf(lines, FIRST_QUESTION);
  return { text: `${pick(INTRODUCTIONS)(self.name, self.occupation)}${line?.text ?? ''}`, fit: wanted.fit, isNew: true };
}

function answer(voice: Voice, words: string): Contribution {
  const { self, scenario, lines, fresh, pick } = voice;
  const isAccused = accusedIn(words, scenario.characters).includes(self.id);
  const defence = isAccused ? pick(DENIALS) : isAskedForAnswer(voice, words) ? pick(DEFENCES) : '';
  const isDefence = Boolean(defence);
  const [news, old] = [bestOf(fresh, words), bestOf(lines, words)];
  // What has been said before only comes up again when it fits far better.
  if (news.line && news.fit * 2 >= old.fit) return { text: `${defence}${news.line.text}`, fit: news.fit, isNew: true, isDefence };
  if (old.line) return { text: `${defence}${pick(REPEATS)}${old.line.text}`, fit: 0, isNew: false, isDefence };
  if (fresh.length) return { text: `${defence || pick(EVASIONS)}${fresh[0].text}`, fit: 0, isNew: true, isDefence };
  return { text: defence || pick(CLOSINGS), fit: 0, isNew: false, isDefence };
}

/** Nobody has asked for anything: it brings something up. In the end that is whom it suspects. */
function takeTheFloor(voice: Voice): Contribution {
  const [question, line, opinion] = [questionTo(voice), voice.fresh[0]?.text, opinionOf(voice)];
  const text = (voice.room.currentPhase === 'FINAL_DISCUSSION' ? [opinion, question, line] : [question, line, opinion]).find(Boolean);
  return { text: text ?? voice.pick(CLOSINGS), fit: 0, isNew: Boolean(text) };
}

function aboutClue(voice: Voice, clueId: string): Contribution {
  const line = voice.fresh.find(({ needs }) => needs.includes(clueId))?.text;
  const text = line ?? questionTo(voice, clueId);
  return { text: text ?? voice.pick(CLOSINGS), fit: line ? 2 : text ? 1 : 0, isNew: Boolean(text) };
}

/** A clue that names more people than this points to none of them. */
const SUSPECTS_PER_CLUE = 2;

/** Asks somebody about a clue on the table that names them, the latest one first. Nobody has to answer the same twice. */
function questionTo({ room, scenario, self, pick }: Voice, clueId?: string): string | undefined {
  const clues = room.publicClues.filter(({ id }) => !clueId || id === clueId).reverse();
  for (const { content } of clues) {
    const { name: clue } = readClueText(content);
    const named = scenario.characters.filter(({ name }) => content.includes(name));
    if (!clue || named.length > SUSPECTS_PER_CLUE) continue;
    const isAsked = (name: string): boolean => QUESTIONS.some(ask => room.groupChatHistory.some(line => line.content.includes(ask(clue, name))));
    const suspect = named.find(({ id, name }) => id !== self.id && !isAsked(name));
    if (suspect) return pick(QUESTIONS)(clue, suspect.name);
  }
}

const isAskedForAnswer = ({ room, self }: Voice, words: string): boolean =>
  room.publicClues.some(({ content }) => QUESTIONS.some(ask => words.includes(ask(readClueText(content).name ?? '', self.name))));

/** Whom it suspects, and why. Once for every suspect. */
function opinionOf({ room, scenario, self, isHeard }: Voice): string | undefined {
  const { suspect, reason } = primeSuspect(room.characterMemories[self.id], scenario.characters.filter(({ id }) => id !== self.id));
  return isHeard(`我最怀疑${suspect.name}`) ? undefined : reason;
}
