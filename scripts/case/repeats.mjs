// repeats.mjs [caseId]… — counts what players have complained about: a script that repeats itself, that is recited by the
// clock, and whose right answers can be told by their looks. Prints ids and numbers only. node scripts/case/repeats.mjs storm-mansion
import fs from 'node:fs';
import path from 'node:path';
const FOLDER = path.resolve(import.meta.dirname, '../../data/cases');
const bare = text => (text ?? '').replace(/[\s\p{P}]/gu, '');
const size = text => [...bare(text)].length;
/** Share of `a` that also stands in `b`, in pieces of `piece` characters or more. */
function cover(a, b, piece) {
  a = bare(a); b = bare(b);
  if (!a) return 0;
  const hit = new Uint8Array(a.length);
  for (let i = 0; i + piece <= a.length; i += 1) if (b.includes(a.slice(i, i + piece))) hit.fill(1, i, i + piece);
  return hit.reduce((sum, one) => sum + one, 0) / a.length;
}
const mean = list => (list.length ? Math.round((list.reduce((sum, one) => sum + one, 0) / list.length) * 100) : 0);
const pct = share => Math.round(share * 100);
const said = lines => lines.map(({ text }) => text).join('|');
const CLOCK = /(\d{1,2}[:：]\d{2}|[零〇一二两三四五六七八九十]+点(?:半|[零〇一二两三四五六七八九十]+分?|钟|整|多)?|[子丑寅卯辰巳午未申酉戌亥]时(?:[初正]?[一二三四]刻)?|[一二三四五]更)/g;
const clocks = text => (text.match(CLOCK) ?? []).length;
/** The right one is longer than each of the others. */
const sticksOut = options => { const right = size(options.find(o => o.correct).text); return options.every(o => o.correct || size(o.text) < right); };

const names = process.argv.slice(2);
for (const name of names.length ? names : ['tutorial-case', 'storm-mansion', 'tang-magistrate', 'shanghai-room']) {
  const c = JSON.parse(fs.readFileSync(path.join(FOLDER, `${name}.json`), 'utf8'));
  const cards = new Map([
    ...c.evidence.map(e => [e.id, [e.name, e.brief, e.text, e.document].join('|')]), ...c.evidence.flatMap(e => (e.examine ?? []).map(x => [x.id, x.text])),
    ...c.statements.map(s => [s.id, s.text]), ...c.deductions.map(d => [d.fact.id, `${d.fact.title}|${d.fact.text}`]),
  ]);
  const facts = c.deductions.map(d => `${d.fact.title}|${d.fact.text}`).join('|');
  const right = list => list.find(o => o.correct).text;

  console.log(`== ${c.id}`);
  const early = c.statements.filter(({ text }) => { const first = [...text.matchAll(CLOCK)][0]; return first && first.index <= 6; });
  console.log(`证词以钟点开头 ${early.length}/${c.statements.length}：${early.map(s => s.id).join(' ')}`);
  console.log(`证词一句报两个以上钟点 ${c.statements.filter(s => clocks(s.text) >= 2).map(s => s.id).join(' ') || '无'}`);

  const spots = c.scenes.flatMap(s => s.hotspots).filter(h => h.gives?.evidence?.length)
    .map(h => ({ id: h.id, share: Math.max(...h.gives.evidence.map(id => cover(c.evidence.find(e => e.id === id).text, h.text, 5))) }));
  console.log(`证物正文和现场说明重复：平均 ${mean(spots.map(s => s.share))}%，超过 20% 的 ${spots.filter(s => s.share > 0.2).map(s => `${s.id}(${pct(s.share)})`).join(' ') || '无'}`);

  const deductions = c.deductions.map(d => ({
    id: d.id, longest: sticksOut(d.options), spread: Math.max(...d.options.map(o => size(o.text))) - Math.min(...d.options.map(o => size(o.text))),
    copied: cover(right(d.options), d.proofs.flat().map(id => cards.get(id) ?? '').join('|'), 4), fact: cover(d.fact.text, d.options.find(o => o.correct).feedback + right(d.options), 4),
  }));
  console.log(`推演正确项是最长的 ${deductions.filter(d => d.longest).length}/${deductions.length}，三项长短相差超过 4 字的 ${deductions.filter(d => d.spread > 4).map(d => d.id).join(' ') || '无'}`);
  console.log(`正确项照抄卡上的字：平均 ${mean(deductions.map(d => d.copied))}%，超过 20% 的 ${deductions.filter(d => d.copied > 0.2).map(d => `${d.id}(${pct(d.copied)})`).join(' ') || '无'}`);
  console.log(`结论卡重复选项和反馈：平均 ${mean(deductions.map(d => d.fact))}%，超过 25% 的 ${deductions.filter(d => d.fact > 0.25).map(d => `${d.id}(${pct(d.fact)})`).join(' ') || '无'}`);

  for (const [label, list] of [['手法', c.solution.methods], ['动机', c.solution.motives]]) {
    console.log(`指认的${label}：正确项${sticksOut(list) ? '是' : '不是'}最长的，${list.map(o => size(o.text)).join('/')} 字，和结论卡重复 ${pct(cover(right(list), facts, 4))}%`);
  }
  for (const round of c.showdown.rounds) {
    const accepted = round.cardIds.map(id => cards.get(id) ?? '').join('|');
    console.log(`对决 ${round.id}：题面 ${size(round.prompt)} 字，和能过关的卡重复的字 ${pct(cover(round.prompt, accepted, 2))}%`);
  }
  const ends = { 招认: said(c.showdown.confession), 手法说明: c.solution.methodExplained, 动机说明: c.solution.motiveExplained, 回放: said(c.truthReplay), 尾声: said(c.epilogues), 结局: c.endings.perfect.paragraphs.join('|') };
  const seen = [];
  console.log(`结尾各段和前面几段重复：${Object.entries(ends).map(([label, text]) => { const share = pct(cover(text, seen.join('|'), 5)); seen.push(text); return `${label} ${size(text)} 字 ${share}%`; }).join('，')}`);
}
