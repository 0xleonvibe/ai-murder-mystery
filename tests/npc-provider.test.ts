// The door to the model: which model is asked and how, and that every way a call can end comes back as the right reason.

import { mock } from 'node:test';

const { eventStream, gemini, network, printed } = await import('./npc-network.ts');
const { check, finish } = await import('./support/check.ts');
const { currentModelId, generateReply, isLLMConfigured } = await import('../lib/agents/llm-provider.ts');

const PRIVATE = '提示词里的话';
const request = { system: PRIVATE, messages: [{ role: 'user' as const, content: `${PRIVATE}？` }] };
const env = (values: Record<string, string | undefined>): void => {
  for (const [name, value] of Object.entries(values)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
};
/** Sends one request and returns what went out. */
const sent = async (): Promise<{ url: string; raw: string; body: Record<string, Record<string, unknown> & number> }> => {
  await printed(() => generateReply(request));
  const { url, body: raw } = network.requests.at(-1)!;
  return { url, raw, body: JSON.parse(raw) };
};
const SAMPLING = /temperature|top_?[pk]/i;

console.log('Which model:');
let out = await sent();
check('Gemini by default, with minimal thinking', out.url.includes('/models/gemini-3.5-flash-lite:') && JSON.stringify(out.body.generationConfig) === '{"maxOutputTokens":800,"thinkingConfig":{"thinkingLevel":"minimal"}}', out.raw);
env({ GOOGLE_MODEL: 'gemini-from-the-future' });
out = await sent();
check('an unknown model gets no options it might reject', out.url.includes('/models/gemini-from-the-future:') && JSON.stringify(out.body.generationConfig) === '{"maxOutputTokens":2048}', out.raw);
env({ GOOGLE_MODEL: undefined, ANTHROPIC_API_KEY: 'test-key' });
check('Google wins when both have a key', currentModelId() === 'gemini-3.5-flash-lite');
env({ GOOGLE_GENERATIVE_AI_API_KEY: undefined });
check('otherwise the one that has a key', currentModelId() === 'claude-haiku-5-5');
out = await sent();
check('Haiku does not think', out.body.thinking.type === 'disabled' && out.body.output_config.effort === 'low' && out.body.max_tokens === 800 && !SAMPLING.test(out.raw), out.raw);
env({ ANTHROPIC_MODEL: 'claude-sonnet-5-6' });
out = await sent();
check('Sonnet thinks little and has room for it', out.body.thinking.type === 'adaptive' && out.body.output_config.effort === 'low' && out.body.max_tokens === 2048 && !SAMPLING.test(out.raw), out.raw);
env({ LLM_PROVIDER: 'google' });
const before = network.requests.length;
let reply = '';
let hint = await printed(async () => { reply = JSON.stringify([await generateReply(request), await generateReply(request)]); });
check('a chosen provider without a key stays offline', !isLLMConfigured() && reply === '[{"ok":false,"reason":"offline"},{"ok":false,"reason":"offline"}]' && network.requests.length === before, reply);
check('and that is reported once', hint.split('\n').length === 1 && hint.includes('LLM_PROVIDER=google') && hint.includes('anthropic has one'), hint);

const HEAD = { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'm', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } };
const claude = (text: string, ...rest: object[]): Response => eventStream(HEAD, ...(text ? [
  { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
  { type: 'content_block_stop', index: 0 },
] : []), ...rest);
const stop = (reason: string) => [{ type: 'message_delta', delta: { stop_reason: reason, stop_sequence: null }, usage: { output_tokens: 1 } }, { type: 'message_stop' }];
const http = (status: number, error: object) => (): Response => new Response(JSON.stringify(error), { status, headers: { 'content-type': 'application/json' } });
/** Sends half a sentence, then whatever `next` does to the stream. */
const halfway = (next: (controller: ReadableStreamDefaultController) => void): Response => new Response(new ReadableStream({
  start(controller) { controller.enqueue(new TextEncoder().encode('data: {"candidates":[{"index":0,"content":{"parts":[{"text":"半"}]}}]}\n\n')); },
  pull: next,
}, { highWaterMark: 0 }), { headers: { 'content-type': 'text/event-stream' } });

let log = '';
/** `streamed`: what the caller was given on the way. */
const ends = async (name: string, expected: string, answer: typeof network.answer, streamed = ''): Promise<void> => {
  network.answer = answer;
  let shown = '';
  const lines = await printed(async () => {
    const result = await generateReply(request, text => { shown += text; });
    reply = result.ok ? `ok ${result.text}` : result.reason;
  });
  log += `${lines}\n`;
  check(`${name} → ${expected}`, reply === expected && shown === streamed && lines.split('\n').filter(Boolean).length === (expected.startsWith('ok') ? 0 : 1), `${reply} | ${shown} | ${lines}`);
};

console.log('How a reply from Claude can end:');
env({ LLM_PROVIDER: undefined, ANTHROPIC_MODEL: undefined });
await ends('normally', 'ok 你好。', () => claude('你好。\n', ...stop('end_turn')), '你好。\n');
await ends('refused before the first word', 'refused', () => claude('', ...stop('refusal')));
await ends('refused halfway', 'refused', () => claude('你', ...stop('refusal')), '你');
await ends('without a word', 'empty', () => claude('', ...stop('end_turn')));
await ends('at the token limit', 'failed', () => claude('你', ...stop('max_tokens')), '你');
await ends('overloaded halfway', 'failed', () => claude('你', { type: 'error', error: { type: 'overloaded_error', message: PRIVATE } }), '你');
await ends('HTTP 529', 'failed', http(529, { type: 'error', error: { type: 'overloaded_error', message: PRIVATE } }));

console.log('How a reply from Gemini can end:');
env({ GOOGLE_GENERATIVE_AI_API_KEY: 'test-key', ANTHROPIC_API_KEY: undefined });
await ends('normally', 'ok 你好。', () => gemini(['你', '好。']), '你好。');
await ends('with nothing but blanks', 'empty', () => gemini([' \n']), ' \n');
await ends('stopped by the safety rules', 'refused', () => gemini(['你'], 'SAFETY'), '你');
await ends('a question that is not let through', 'refused', () => eventStream({ promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } }));
await ends('at the token limit', 'failed', () => gemini(['你'], 'MAX_TOKENS'), '你');
await ends('a stream without an ending', 'failed', () => gemini(['你'], null), '你');
await ends('a dropped connection', 'failed', () => halfway(controller => controller.error(new TypeError('terminated'))), '半');
await ends('HTTP 429', 'failed', http(429, { error: { code: 429, message: PRIVATE, status: 'RESOURCE_EXHAUSTED' } }));
await ends('no network', 'failed', () => Promise.reject(new TypeError('fetch failed')));

console.log('A silent provider:');
mock.timers.enable({ apis: ['setTimeout'] });
// Node 22 cannot fake this one by itself.
mock.method(AbortSignal, 'timeout', (delay: number) => {
  const controller = new AbortController();
  setTimeout(() => controller.abort(new DOMException('', 'TimeoutError')), delay);
  return controller.signal;
});
/** Seconds until the call gives up, on the fake clock. */
const patience = async (answer: typeof network.answer): Promise<string> => {
  network.answer = answer;
  let result = '';
  let seconds = 0;
  log += await printed(async () => {
    const done = generateReply(request).then(value => { result = value.ok ? 'ok' : value.reason; });
    while (!result && seconds < 60) {
      // Lets everything that needs no clock run first.
      for (let i = 0; i < 10; i += 1) await new Promise(resolve => setImmediate(resolve));
      if (result) break;
      seconds += 1;
      mock.timers.tick(1000);
    }
    await done;
  });
  return `${result} after ${seconds} s`;
};
const abortion = (signal: AbortSignal): Promise<never> => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
let waited = await patience(({ signal }) => abortion(signal!));
check('no answer at all', waited === 'timeout after 15 s', waited);
waited = await patience(({ signal }) => halfway(controller => abortion(signal!).catch(reason => controller.error(reason))));
check('silence in mid-sentence', waited === 'timeout after 8 s', waited);
mock.timers.reset();
mock.restoreAll();

console.log('Logs:');
check('name and status', log.includes('claude-haiku-5-5: failed (AI_APICallError 529)') && log.includes('gemini-3.5-flash-lite: failed (AI_APICallError 429)') && log.includes('overloaded_error'), log);
check('nothing of the prompt or the reply', !log.includes(PRIVATE) && !log.includes('半'), log);

console.log('The fake model:');
env({ GOOGLE_GENERATIVE_AI_API_KEY: undefined, MM_FAKE_LLM: 'reply' });
check('stands in for a missing key', currentModelId() === 'fake-reply');
hint = await printed(async () => { reply = JSON.stringify(await generateReply(request)); });
check('answers without markers where the prompt has none', /^\{"ok":true,"text":"[^[\]]+"\}$/.test(reply) && !hint, reply);
env({ NODE_ENV: 'production', MM_FIXTURE_CASE: undefined });
check('not on a real server', !isLLMConfigured());
env({ MM_FIXTURE_CASE: '1' });
check('unless it serves the fixture case', isLLMConfigured());

console.log('The bill:');
env({ GOOGLE_GENERATIVE_AI_API_KEY: 'test-key', MM_FAKE_LLM: undefined });
network.answer = () => gemini(['好。']);
// Later, so that none of the calls above counts any more.
mock.timers.enable({ apis: ['Date'], now: Date.now() + 120_000 });
const reasons: string[] = [];
const ask = async (): Promise<void> => {
  const result = await generateReply(request);
  reasons.push(result.ok ? 'ok' : result.reason);
};
const paid = network.requests.length;
hint = await printed(async () => { for (let i = 0; i < 62; i += 1) await ask(); });
check('60 calls a minute have to do for the whole server', reasons.indexOf('busy') === 60 && reasons.at(-1) === 'busy' && network.requests.length === paid + 60, reasons.join());
check('and it is said why nobody answers', hint.split('\n').length === 2 && hint.includes('gemini-3.5-flash-lite: busy'), hint);
mock.timers.tick(60_000);
await ask();
check('a minute later it goes on', reasons.at(-1) === 'ok');

finish();
