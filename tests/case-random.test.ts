// Players who tap at random must still reach an ending: no dead ends, no lost progress, no double charges.

const { miniCase } = await import('./fixtures/mini-case.ts');
const { check, finish } = await import('./support/check.ts');
const { Game, seeded } = await import('./support/game.ts');

console.log('Random games:');
let stuck = 0, won = 0, longest = 0, repeats = 0, bounds = 0, total = 0;
const where = new Set<string>();
for (let seed = 1; seed <= 60; seed += 1) {
  const play = new Game(miniCase, seed);
  play.checkInput = false;
  const random = seeded(seed * 7919);
  play.all({ type: 'begin' });
  let turns = 0;
  for (; turns < 3000; turns += 1) {
    const action = play.randomTap(random);
    if (!action) break;
    const unlocked = play.state.unlocked.length;
    play.do(action);
    if (play.state.unlocked.length < unlocked || play.state.credibility < 0 || play.state.credibility > 5) bounds += 1;
    // A resend is common on mobile networks. Hints are the exception: asking again means asking for more.
    if (turns % 3 === 0 && !['show', 'hint', 'withdraw'].includes(action.type)) {
      const snapshot = JSON.stringify({ ...play.state, log: 0, threads: 0 });
      play.try(action);
      if (JSON.stringify({ ...play.state, log: 0, threads: 0 }) !== snapshot) { repeats += 1; where.add(`repeated ${action.type}`); }
    }
  }
  longest = Math.max(longest, turns);
  total += turns;
  if (play.state.stage !== 'epilogue') { stuck += 1; where.add(`${play.state.stage} at credibility ${play.state.credibility}`); }
  if (play.state.ending === 'solved' || play.state.ending === 'perfect') won += 1;
}
check('60 random players all reach an ending', stuck === 0, `${stuck} stuck: ${[...where].join(', ')}`);
check('and some of them win', won > 0, `${won}`);
check('sending any action twice changes nothing the second time', repeats === 0, `${repeats} changed: ${[...where].join(', ')}`);
check('progress never shrinks and credibility stays within 0–5', bounds === 0);
console.log(`    (${total} actions in all, longest game ${longest}, ${won} of 60 won)`);

finish();

export {};
