// Content checks (lib/case-engine/{schema,validate,solver}.ts): the fixture is clean, and each check fires on a
// deliberately broken copy. Run: npm test

import type { CaseFile } from '@/types/case';

const { parseCase } = await import('../lib/case-engine/schema.ts');
const { validateCase } = await import('../lib/case-engine/validate.ts');
const { solveCase } = await import('../lib/case-engine/solver.ts');
const { miniCase } = await import('./fixtures/mini-case.ts');
const { check, finish } = await import('./support/check.ts');

const codes = (file: CaseFile): string[] => [...validateCase(file), ...solveCase(file).issues].filter(issue => issue.level === 'error').map(issue => `${issue.code}@${issue.at}`);
/** Breaks a fresh copy of the fixture and expects an error with this code. */
function breaks(name: string, code: string, edit: (file: CaseFile) => void): void {
  const file = structuredClone(miniCase);
  edit(file);
  const found = codes(file);
  check(name, found.some(entry => entry.startsWith(code)), `got ${found.join(', ') || 'no errors'}`);
}

console.log('Case content checks:');
const parsed = parseCase(JSON.parse(JSON.stringify(miniCase)));
check('fixture has a valid shape', parsed.issues.length === 0, parsed.issues.map(issue => `${issue.at}: ${issue.message}`).join('; '));
check('fixture has no content errors', codes(miniCase).length === 0, codes(miniCase).join(', '));
const report = solveCase(miniCase);
check('fixture can be finished with every card in hand', report.held.end === report.held.total, `${report.held.end}/${report.held.total}`);

const shape = structuredClone(miniCase) as unknown as { characters: { homeSceneId?: string }[] };
delete shape.characters[0].homeSceneId;
check('missing field is a shape error', parseCase(shape).issues.some(issue => issue.at === 'characters.0.homeSceneId'));
const extra = { ...structuredClone(miniCase), spoiler: 'x' };
check('unknown field is a shape error', parseCase(extra).issues.length === 1);

breaks('unknown evidence id', 'bad_ref', file => { file.scenes[0].hotspots[0].gives = { evidence: ['ev_99'] }; });
breaks('duplicate id', 'dup_id', file => { file.evidence[1].id = 'ev_01'; });
breaks('second culprit', 'culprit', file => { file.characters[0].isCulprit = true; });
breaks('two correct options', 'one_correct', file => { file.deductions[0].options[0].correct = true; });
breaks('statement given by the wrong person', 'statement_owner', file => { file.topics[0].gives = { statements: ['st_04'] }; });
breaks('breaking a true statement', 'breaks_truth', file => { file.statements[0].truth = 'true'; });
breaks('innocent without a reply to a false charge', 'wrong_accusation', file => { delete file.wrongAccusation.ch_a; });
breaks('evidence nobody hands out', 'orphan', file => { delete file.scenes[0].hotspots[1].gives; });
breaks('act 2 content without an interlude', 'act_without_interlude', file => { delete file.interlude; delete file.gates.act1; });
breaks('secret repeated in always-visible knowledge', 'leaked_secret', file => { file.characters[0].hides[0].secret = '十八点十分她把钥匙放进了抽屉里'; file.characters[0].knowledge[0] = '有人说十八点十分她把钥匙放进了抽屉里'; });
breaks('secret that is always open', 'open_secret', file => { file.characters[0].hides[0].revealedWhen = {}; });
breaks('banned method', 'banned_word', file => { file.evidence[0].text = '杯子里有毒。'; });
breaks('one card wins the whole showdown', 'showdown_same_card', file => { file.showdown.rounds[1].cardIds = ['fa_02']; });
breaks('scene that never opens', 'unreachable', file => { file.scenes[3].unlock = { all: ['hs_401'] }; });
breaks('gate that cannot open', 'act1_stuck', file => { file.gates.act1 = { of: ['ev_08', 'ev_07'], need: 1 }; });
breaks('reward that can be missed for good', 'none_misuse', file => { file.scenes[0].hotspots[0].requires = { none: ['ev_02'] }; });
breaks('gate item that can disappear', 'none_misuse', file => { file.topics[8].requires = { none: ['ct_01'] }; file.topics[5].requires = { all: ['tp_09'] }; });
breaks('scene given away without a locked hint', 'locked_hint', file => { delete file.scenes[2].unlock; delete file.scenes[2].lockedHint; file.contradictions[0].gives = { scenes: ['sc_3'] }; });
breaks('line that records a statement it does not give', 'records', file => { file.topics[0].lines[0].records = 'st_02'; });
breaks('period name without a sort key', 'sort_key', file => { file.statements[0].time = '亥时三刻'; });
breaks('showdown round nobody can answer', 'showdown_stuck', file => { file.evidence.push({ ...file.evidence[7], id: 'ev_09' }); file.showdown.rounds[1].cardIds = ['ev_09']; });

type Options = { text: string; correct: boolean }[];
/** Which answers give themselves away by their length, once the right one of these questions is `lead` characters longer than any other. */
function telling(lead: number, questions: (file: CaseFile) => Options[]): string {
  const file = structuredClone(miniCase);
  for (const options of questions(file)) {
    const longest = Math.max(...options.map(({ text }) => text.length));
    options.find(({ correct }) => correct)!.text = '长'.repeat(longest + lead);
  }
  return validateCase(file).filter(({ code }) => code.startsWith('telling')).map(({ level, code, at }) => `${level} ${code} ${at}`).join(', ');
}
const [first, second] = miniCase.deductions.map(({ id }) => id);
check('the fixture does not tell its answers', telling(0, () => []) === '', telling(0, () => []));
check('five characters more are seen', telling(5, file => [file.deductions[0].options]) === `warning telling_length ${first}`);
check('also in the report', telling(5, file => [file.solution.methods, file.solution.motives]) === 'warning telling_length solution.methods, warning telling_length solution.motives');
check('four are not', telling(4, file => [file.deductions[0].options]) === '');
check('unless another one is very short', telling(4, file => { file.deductions[1].options.find(({ correct }) => !correct)!.text = '短'; return [file.deductions[1].options]; }) === `warning telling_length ${second}`);
check('the longest one in most questions is a pattern, if only by a character', telling(1, file => file.deductions.map(({ options }) => options)) === 'warning telling_pattern questions');
check('in two of five it is chance', telling(1, file => [file.deductions[0].options, file.solution.methods]) === '');

finish();
