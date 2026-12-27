// Whom the NPCs hear accused in what the players write.

import { accusedIn, asksWhom, confrontedIn, isCalledIn, isNamedIn } from '../lib/game-engine/accusation.ts';
import { check, finish } from './support/check.ts';

const cast = [{ id: 'a', name: '甲一' }, { id: 'b', name: '乙二' }, { id: 'c', name: '顾长安' }, { id: 'd', name: 'J. (Smith' }];

function accuse(who: string, ...sentences: string[]): void {
  for (const words of sentences) {
    const accused = accusedIn(words, cast).join();
    check(`${words || '(nothing)'} → ${who || 'nobody'}`, accused === who, accused);
  }
}

console.log('Said straight out:');
accuse('b', '乙二就是凶手', '凶手是乙二！', '人是乙二杀的', '乙二没说实话', '我不得不怀疑乙二', '没错，乙二就是凶手', '没想到是乙二干的');
accuse('c', '长安，你在撒谎。', '顾长安非常可疑');
accuse('d', 'J. (Smith 有问题');

console.log('\nWith others in the same sentence:');
accuse('b', '甲一，我怀疑乙二', '乙二，我怀疑你', '甲一怀疑乙二', '我怀疑乙二，甲一当时和我在一起。', '甲一说的是真的，凶手就是乙二', '乙二，别狡辩了');
accuse('b,a', '乙二可疑，甲一也有问题');
accuse('a', '乙二不可疑。甲一可疑。');

console.log('\nIn defence, or as a question:');
accuse('', '乙二不是凶手', '凶手不是乙二', '我不怀疑乙二', '别怀疑乙二', '不是乙二干的', '我不觉得乙二是凶手', '乙二没有嫌疑', '乙二没撒谎');
accuse('', '乙二是凶手吗？', '谁是凶手？甲一你说', '是不是乙二干的', '甲一，你昨晚在哪里？', '凶手就在我们中间', '');
accuse('', '乙二，你怀疑我？', '乙二，你为什么指认我', '乙二，凶手是从窗户进来的', '乙二见过凶手', '乙二看见一个可疑的人', '乙二，他是几点被杀的', '乙二，作案时间对不上');

console.log('\nAsked to their face:');
function confront(who: string, ...sentences: string[]): void {
  for (const words of sentences) {
    const confronted = confrontedIn(words, cast).join();
    check(`${words} → ${who || 'nobody'}`, confronted === who, confronted);
  }
}
confront('b', '乙二，是不是你干的？', '乙二是凶手吗？', '乙二，你有没有撒谎', '人是乙二杀的吧？', '乙二，你瞒着什么？', '乙二就是凶手');
confront('', '乙二，你觉得谁是凶手？', '乙二，你怀疑什么？', '乙二，你见过凶手吗？', '乙二，你有没有看到可疑的人？', '乙二，是不是有人撒谎？', '乙二，他是怎么死的？', '乙二，不是你干的吧');

console.log('\nWhom they suspect:');
for (const words of ['你怀疑谁？', '凶手是谁', '乙二，你觉得谁是凶手？', '到底是谁干的？', '哪个最可疑？', '那你说，谁杀了他']) check(words, asksWhom(words));
for (const words of ['是谁先到的？', '你怀疑什么？', '乙二是凶手吗？', '谁有钥匙？你怀疑过吗', '我怀疑乙二', '']) check(`not: ${words}`, !asksWhom(words));

console.log('\nNames:');
check('a given name is enough', isNamedIn('长安，钥匙呢', cast[2]) && isNamedIn('顾长安，钥匙呢', cast[2]) && !isNamedIn('钥匙呢', cast[2]));
check('half of a short one is not', !isNamedIn('一二三', cast[0]) && !isNamedIn('二', cast[1]));
const calledIn = (words: string): string => cast.filter(person => isCalledIn(words, person)).map(({ id }) => id).join();
check('who is spoken to', calledIn('乙二，你认识甲一吗？') === 'b' && calledIn('等等，长安你说说看') === 'c' && calledIn('甲一、乙二，你们昨晚在哪？') === 'a,b' && calledIn('J. (Smith：钥匙呢') === 'd');
check('and who is only spoken of', calledIn('我看见乙二，他在走廊') === '' && calledIn('是谁？甲一！') === '' && calledIn('我是甲一') === '');

finish();
