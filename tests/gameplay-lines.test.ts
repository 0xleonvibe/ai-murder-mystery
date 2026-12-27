// What an NPC says when no language model speaks for it: its first words, an answer that fits, and what is left of a claim
// once a clue on the table has disproved it. It has the words of the script, and nothing in them tells what the others must
// not hear yet.

import './room-setup.ts';

import type { ClassicPhrase } from '@/types/case';
import type { Character, Clue, GamePhase, Room, Scenario } from '@/types/game';

import { contribute } from '../lib/game-engine/prepared-lines.ts';
import type { Contribution } from '../lib/game-engine/prepared-lines.ts';
import { answerAloud, sayAloud, speakUp } from '../lib/game-engine/table-talk.ts';
import { openTable } from './support/classic-store.ts';
import { scenario } from './support/classic.ts';
import { check, finish } from './support/check.ts';

const [first, second, third] = scenario.characters;
const person = (id: string): Character => scenario.characters.find(character => character.id === id)!;
/** The words of a statement, and what its speaker says once it has fallen. */
const line = (id: string) => scenario.characters.flatMap(({ lines = [] }) => lines).find(entry => entry.id === id)!;
const answersOf = ({ lines = [] }: Character): string[] => lines.filter(({ about }) => about && about !== 'self').map(({ text }) => text);
const phrases = (id: string, kind: ClassicPhrase, name = '', clue = ''): string[] => person(id).phrases![kind].map(phrase => phrase.replaceAll('{name}', name).replaceAll('{clue}', clue));

/** One player, who plays 甲一, sits with two NPCs. */
class Talk {
  room: Room;
  readonly played: Scenario;
  private ids = 0;

  constructor(phase: GamePhase = 'DISCUSSION_1', isIntroduced = true, played = scenario) {
    this.played = played;
    this.room = openTable(phase, 1, played);
    if (isIntroduced) for (const { id, introduction } of played.characters.slice(1)) this.hear(id, introduction!);
  }

  private message(role: 'player' | 'npc', characterId: string, content: string) {
    this.ids += 1;
    return { id: `m${this.ids}`, role, characterId, content, timestamp: this.ids, ...(role === 'player' ? { playerId: this.room.players[0].id } : {}) };
  }

  hear(characterId: string, words: string): void {
    this.room = sayAloud(this.room, this.message('npc', characterId, words));
  }

  /** Some clues have come to lie on the table, without a word. */
  lay(...clueIds: string[]): this {
    const clues: Clue[] = this.played.locations.flatMap(place => place.clues).filter(({ id }) => clueIds.includes(id));
    this.room = { ...this.room, publicClues: [...this.room.publicClues, ...clues] };
    return this;
  }

  /** The player says something, or nothing, and somebody answers. */
  ask(characterId: string, words: string, clueId?: string): Contribution {
    if (words) this.room = speakUp(this.room, this.message('player', first.id, words));
    const remark = { phase: this.room.currentPhase, words, characterId: first.id, clueId };
    const said = contribute(this.room, this.played, characterId, remark);
    this.room = answerAloud(this.room, this.played, characterId, this.message('npc', characterId, said.text), remark);
    return said;
  }

  /** What they say when they are given the floor so many times. */
  floor(characterId: string, times: number): string[] {
    return Array.from({ length: times }, () => this.ask(characterId, '').text);
  }
}
/** All of them, in any order. */
const isSame = (some: string[], others: string[]): boolean => some.toSorted().join('|') === others.toSorted().join('|');

console.log('First words:');
for (const { id, introduction } of [second, third]) {
  check(`${id}: the introduction, as it is`, new Talk('INTRO', false).ask(id, '').text === introduction);
}
const asked = new Talk('INTRO', false).ask('ch_b', '乙二，仓库你进去过吗？').text;
check('with an answer, if somebody has asked for something', asked === `${second.introduction}${line('st_04').text}`, asked);
const accused = new Talk('INTRO', false).ask('ch_b', '乙二，你吃过晚饭没有？').text;
check('but never with anything that has nothing to do with it', accused === second.introduction, accused);

console.log('Before anything has been found:');
for (const { id } of [second, third]) {
  const talk = new Talk();
  const topics = answersOf(person(id));
  const said = talk.floor(id, topics.length + 2);
  check(`${id}: unasked they talk of that evening, of the victim and of the others`, isSame(said.slice(0, topics.length), topics), said.join(' | '));
  check(`${id}: and then they have nothing to add`, said.slice(topics.length).every(words => phrases(id, 'done').includes(words)) && said.at(-1) !== said.at(-2), said.slice(topics.length).join(' | '));
}
const nobody = new Talk().ask('ch_c', '丙三，你怀疑谁？').text;
check('nobody is suspected', phrases('ch_c', 'dodge').includes(nobody), nobody);

console.log('Questions:');
{
  const talk = new Talk();
  const about = talk.ask('ch_b', '乙二，丙三这个人怎么样？');
  check('a name in the question leads to what is said of that person', about.text === answersOf(second)[1] && about.isNew, about.text);
  const claim = talk.ask('ch_b', '乙二，仓库你进去过吗？');
  check('an answer that fits is said as it is', claim.text === line('st_04').text, claim.text);
  const again = talk.ask('ch_b', '仓库你真的没进去过？');
  check('a second time they say that they repeat it', phrases('ch_b', 'again').some(words => again.text === `${words}${line('st_04').text}`) && !again.isNew, again.text);
  const other = talk.ask('ch_b', '乙二，仓库的钥匙谁管？');
  check('something new that fits as well is better than that', other.text === line('st_05').text, other.text);
  const nothing = [talk.ask('ch_b', '乙二，你吃过晚饭没有？'), talk.ask('ch_b', '乙二，外面几度？')].map(({ text }) => text);
  check('without anything that fits, they say so, and nothing else', nothing.every(words => phrases('ch_b', 'dodge').includes(words)) && nothing[0] !== nothing[1], nothing.join(' | '));
  const charged = talk.ask('ch_b', '乙二，就是你干的。');
  check('whoever is accused denies it', phrases('ch_b', 'deny').includes(charged.text) && charged.isDefence === true, charged.text);
}

console.log('What needs a clue:');
{
  const label = line('st_03');
  const talk = new Talk();
  const before = talk.ask('ch_c', '丙三，底座背面是怎么回事？').text;
  check('nobody tells what nobody can have seen yet', phrases('ch_c', 'dodge').includes(before), before);
  const shown = talk.lay('ev_01').ask('ch_c', '', 'ev_01');
  check('they do when the clue is there', shown.text === label.text && shown.fit === 2, shown.text);
  const stranger = talk.ask('ch_b', '', 'ev_01');
  check('whom it does not concern has nothing to say to it', stranger.fit === 0 && phrases('ch_b', 'done').includes(stranger.text), stranger.text);
  const old = talk.ask('ch_c', '', 'ev_01');
  check('nor has anybody who has said it all: there is only a shrug left', phrases('ch_c', 'shrug').includes(old.text) && old.fit > 0 && old.fit < 1, old.text);
}

console.log('A claim that has fallen:');
{
  const talk = new Talk();
  talk.ask('ch_b', '乙二，仓库你进去过吗？');
  talk.lay('ev_05');
  const claim = line('st_04');
  const given = talk.ask('ch_b', '', 'ev_05');
  check('whoever has made it gives way as soon as the clue lies there', given.text === claim.retreat && given.fit === 3, given.text);
  const later = ['乙二，仓库你进去过吗？', '乙二，你去过仓库？说实话！', '乙二，那只木箱呢？'].map(words => talk.ask('ch_b', words).text);
  check('and never says it again', later.every(words => !words.includes(claim.text) && words.endsWith(claim.retreat!)), later.join(' | '));
  const rest = talk.floor('ch_b', 8);
  check('nor takes it back twice, unasked', !rest.some(words => words.includes(claim.retreat!) || words.includes(claim.text)), rest.join(' | '));
}
{
  const talk = new Talk().lay('ev_05');
  const [once] = talk.floor('ch_b', 1);
  check('without being asked as well, at the first occasion', once === line('st_04').retreat, once);
}
{
  const talk = new Talk().lay('ev_05');
  const cornered = talk.ask('ch_b', '乙二，你在撒谎！').text;
  check('and instead of a denial', cornered === line('st_04').retreat, cornered);
}
{
  // Only 甲一 has a statement that comes after a lie. 丙三 plays it here.
  const played: Scenario = { ...scenario, characters: [first, second, { ...third, lines: first.lines!.map(entry => ({ ...entry, about: undefined })) }] };
  const talk = new Talk('DISCUSSION_1', true, played);
  const before = talk.ask('ch_c', '丙三，那把钥匙借给过谁？').text;
  talk.lay('ev_02');
  const after = [talk.ask('ch_c', '丙三，你几点到的？').text, talk.ask('ch_c', '丙三，那把钥匙借给过谁？').text];
  check('what comes after a lie comes out after it, for the asking', phrases('ch_c', 'dodge').includes(before) && after.join('|') === `${line('st_01').retreat}|${line('st_08').text}`, [before, ...after].join(' | '));
}
{
  // The same card disproves something that both of them have said.
  const both: Scenario = { ...scenario, characters: scenario.characters.map(character => ({ ...character, lines: character.lines!.map(entry => (entry.id === 'st_06' ? { ...entry, brokenBy: [['ev_05']] } : entry)) })) };
  const talk = new Talk('DISCUSSION_1', true, both).lay('ev_05');
  const ready = ['ch_b', 'ch_c'].map(id => contribute(talk.room, both, id, { phase: 'DISCUSSION_1', words: '', characterId: first.id, clueId: 'ev_05' }));
  check('one card can be against two of them', ready.every(({ fit }) => fit === 3) && ready[0].text === line('st_04').retreat && ready[1].text === line('st_06').retreat, ready.map(({ text }) => text).join(' | '));
}
{
  const talk = new Talk('DISCUSSION_2');
  const early = talk.ask('ch_b', '乙二，那只挂钟呢？').text;
  const claim = line('st_09');
  const late = talk.lay('ev_07').ask('ch_b', '', 'ev_07').text;
  check('a claim about the very clue that disproves it is never made', phrases('ch_b', 'dodge').includes(early) && late !== claim.text, `${early} | ${late}`);
  const silent = new Talk().ask('ch_c', '丙三，你们以前认识吗？').text;
  const still = new Talk().lay('ev_04').ask('ch_c', '丙三，你们以前认识吗？').text;
  check('and one that needs a conclusion stands to the end', silent === line('st_07').text && still === silent, `${silent} | ${still}`);
}

console.log('Clues that others have to answer for:');
{
  const talk = new Talk().lay('ev_02');
  const question = talk.ask('ch_b', '', 'ev_02');
  check('they ask about it, by the name of the clue', phrases('ch_b', 'ask', first.name, '签到簿').includes(question.text) && question.fit === 1, question.text);
  const next = talk.ask('ch_c', '').text;
  check('and nobody else asks the same', next !== question.text && answersOf(third).includes(next), next);
  const opinion = talk.ask('ch_b', '乙二，你怀疑谁？').text;
  check('whom they suspect they say with the reason', phrases('ch_b', 'suspect', first.name, '签到簿').includes(opinion), opinion);
  const spared = [talk.ask('ch_c', '丙三，你怀疑谁？').text, ...talk.floor('ch_c', 8)];
  check('but not if it is somebody they would spare', third.spares!.includes(first.id) && !spared.some(words => words.includes('签到簿') || words.includes(first.name) && !answersOf(third).includes(words)), spared.join(' | '));
}
{
  const talk = new Talk('FINAL_DISCUSSION').lay('ev_02');
  talk.hear('ch_c', phrases('ch_c', 'ask', first.name, '签到簿')[0]);
  const [last] = talk.floor('ch_b', 1);
  check('in the end they come out with it unasked', phrases('ch_b', 'suspect', first.name, '签到簿').includes(last), last);
}

finish();
