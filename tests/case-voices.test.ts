// lib/cases/voices.ts: recordings reach the player together with the line they belong to, and in no other way.
// Run: node --experimental-strip-types tests/case-voices.test.ts

import type { VoiceClip } from '@/types/case';

import { voiceKey, voiced, type Voices } from '../lib/cases/voices.ts';
import { check, finish } from './support/check.ts';

const clip = (name: string): VoiceClip => ({ src: `/voices/x/${name}.m4a`, seconds: 2 });
const voices: Voices = {
  [voiceKey('ch_a', '我一直在屋里。')]: clip('a'),
  [voiceKey('ch_b', '我一直在屋里。')]: clip('b'),
  [voiceKey('narrator', '雨停了。')]: clip('n'),
  [voiceKey('ch_a', '还没有人听过这句。')]: clip('later'),
};

const sent = {
  lines: [{ speaker: 'ch_a', text: '我一直在屋里。', emotion: 'neutral' }, { speaker: 'ch_b', text: '我一直在屋里。' }, { speaker: 'ch_a', text: '即兴的一句。' }],
  deep: { beats: [{ text: '雨停了。' }, { speaker: 'detective', text: '雨停了。' }] },
  count: 3, nothing: null, flag: true, list: ['雨停了。'],
};
const before = JSON.stringify(sent);
const heard = voiced(sent, voices);

check('the same words are another recording for another person', (heard.lines as { voice?: VoiceClip }[]).map(line => line.voice?.src).join() === '/voices/x/a.m4a,/voices/x/b.m4a,');
check('what has no speaker is read by the narrator, the detective stays silent', (heard.deep.beats as { voice?: VoiceClip }[]).map(beat => beat.voice?.src).join() === '/voices/x/n.m4a,');
check('nothing else changes', JSON.stringify(heard, (key, value: unknown) => (key === 'voice' ? undefined : value)) === before);
check('the original is left alone', JSON.stringify(sent) === before);
check('a recording nobody has reached yet is not mentioned', !JSON.stringify(heard).includes('later'));
check('without recordings the answer is passed through', voiced(sent, null) === sent);
finish();
