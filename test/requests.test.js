import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
process.env.ONESHOT_HOME ||= mkdtempSync(join(tmpdir(), 'oneshot-home-'));
process.env.ONESHOT_FACTS_URL = 'off';
process.env.ONESHOT_LOG = 'off';
process.env.ONESHOT_TODAY = '2026-12-02';
import { checkRequest, modelRules, modelDetailLines } from '../src/requests.js';

const claude = (extra = {}) => ({ model: 'claude-sonnet-5-5', max_tokens: 16000, messages: [{ role: 'user', content: 'Explain recursion in one paragraph.' }], ...extra });
const first = (r) => r.errors[0]?.message || '';

test('a current Claude request with adaptive thinking and effort is accepted, with a cost estimate', () => {
  const r = checkRequest(claude({ thinking: { type: 'adaptive' }, output_config: { effort: 'high' } }));
  assert.equal(r.accepted, true);
  assert.match(r.text, /^Accepted/);
  assert.equal(r.cost.outputMax, 0.16); // 16000 tokens at $10 / MTok
  assert.match(r.text, /source: platform\.claude\.com\/docs\/en\/about-claude\/models\/overview; checked 2026-12-02/);
});

test('the developer request from the model task (budget 8000, temperature 0.2) gets the exact 400s', () => {
  const r = checkRequest(claude({ thinking: { type: 'enabled', budget_tokens: 8000 }, temperature: 0.2 }));
  assert.equal(r.accepted, false);
  assert.equal(r.errors[0].status, 400);
  assert.equal(first(r), '"thinking.type.enabled" is not supported for this model. Use "thinking.type.adaptive" and "output_config.effort" to control thinking behavior.');
  assert.equal(r.errors[0].exact, true);
  assert.ok(r.errors.some((e) => /temperature/.test(e.message) && e.exact === false));
  assert.match(r.text, /exact API text, from the docs/);
});

test('per-model thinking rules: disabled, between_tools and effort', () => {
  assert.match(first(checkRequest(claude({ model: 'claude-opus-5-5', thinking: { type: 'disabled' } }))), /^"thinking\.type\.disabled" is not supported/);
  assert.match(first(checkRequest(claude({ thinking: { type: 'disabled' } }))), /send "thinking": \{"type": "between_tools"\}/);
  assert.equal(checkRequest(claude({ thinking: { type: 'between_tools' }, output_config: { effort: 'high' } })).accepted, true);
  assert.equal(first(checkRequest(claude({ thinking: { type: 'between_tools' }, output_config: { effort: 'xhigh' } }))), "output_config.effort 'xhigh' is not supported when thinking is disabled on this model. Use effort 'high' or below, or enable thinking.");
  assert.equal(first(checkRequest(claude({ model: 'claude-opus-5-5', thinking: { type: 'between_tools' } }))), '"thinking.type.between_tools" is not supported for this model.');
  assert.equal(checkRequest(claude({ model: 'claude-haiku-5-5', thinking: { type: 'disabled' } })).accepted, true, 'Haiku 5.5 accepts disabled at high or below');
  assert.match(first(checkRequest(claude({ model: 'claude-haiku-5-5', thinking: { type: 'disabled' }, output_config: { effort: 'max' } }))), /effort 'max' is not supported when thinking is disabled/);
});

test('sampling, forced tool choice, prefill, computer tool and max_tokens', () => {
  assert.equal(checkRequest(claude({ temperature: 1 })).accepted, true, 'the default temperature is fine');
  assert.equal(checkRequest(claude({ top_p: 1 })).accepted, false, 'top_p default is 0.99');
  assert.equal(checkRequest(claude({ temperature: 1, top_p: 0.99 })).accepted, false, 'both together fail');
  assert.equal(first(checkRequest(claude({ model: 'claude-fable-5-2', tool_choice: { type: 'any' } }))), 'tool_choice: type "tool" and "any" are not supported for this model.');
  assert.equal(checkRequest(claude({ model: 'claude-haiku-5-5', tool_choice: { type: 'tool', name: 'x' } })).accepted, true);
  assert.equal(checkRequest(claude({ tool_choice: { type: 'auto' } })).accepted, true);
  const prefill = checkRequest(claude({ messages: [{ role: 'user', content: 'Give JSON' }, { role: 'assistant', content: '{' }] }));
  assert.equal(first(prefill), 'This model does not support assistant message prefill. The conversation must end with a user message.');
  assert.equal(first(checkRequest(claude({ model: 'claude-opus-5-5', tools: [{ type: 'computer_20251124', name: 'computer' }] }))), "'claude-opus-5-5' does not support tool types: computer_20251124.");
  assert.match(first(checkRequest(claude({ max_tokens: 200000 }))), /above this model's limit of 128000/);
  assert.match(first(checkRequest(claude({ max_tokens: undefined }))), /max_tokens is required/);
});

test('OpenAI: effort none, sampling parameters, tools on Chat Completions; cost with the long-prompt rate', () => {
  const r = checkRequest({ model: 'gpt-6.2-sol', input: 'hi', reasoning: { effort: 'none' }, temperature: 0.3 });
  assert.equal(r.provider, 'openai');
  assert.match(first(r), /effort 'none' is rejected/);
  assert.equal(r.errors[0].status, null, 'the docs say "rejects" without a status code: no 400 claimed');
  assert.match(r.text, /^Would be rejected: /);
  assert.doesNotMatch(r.text, /HTTP 400.*effort 'none'/);
  assert.ok(r.errors.some((e) => /temperature/.test(e.message)));
  assert.equal(checkRequest({ model: 'gpt-6.2-astra', input: 'hi', reasoning: { effort: 'medium' }, max_output_tokens: 1000 }).accepted, true);
  assert.match(first(checkRequest({ model: 'gpt-6.2-sol', messages: [{ role: 'user', content: 'x' }], tools: [{ type: 'function', function: { name: 'f' } }] })), /needs the Responses API/);
  assert.match(first(checkRequest({ model: 'gpt-6.2-sol', messages: [{ role: 'user', content: 'x' }], logprobs: true })), /logprobs/);
  const long = checkRequest({ model: 'gpt-6.2-sol', input: 'x'.repeat(4 * 300000), max_output_tokens: 1000 });
  assert.deepEqual(long.cost.pricePerMTok, { in: 4, out: 15 });
});

test('retired models get the 404, unknown models are not guessed, bad JSON is reported', () => {
  const r = checkRequest({ model: 'claude-sonnet-4-5', max_tokens: 10, messages: [{ role: 'user', content: 'x' }] });
  assert.equal(r.errors[0].status, 404);
  assert.match(r.text, /retired on 2026-11-30.*claude-sonnet-5-5/);
  const u = checkRequest({ model: 'claude-made-up-9', max_tokens: 10, messages: [] });
  assert.equal(u.accepted, null);
  assert.match(u.text, /no rules for "claude-made-up-9"/);
  assert.match(checkRequest('{nope').text, /not valid JSON/);
  assert.match(checkRequest({ model: 'llama-9' }).text, /Can't tell the provider/);
});

test('every rule names a source; every model has a price and limits', () => {
  const R = modelRules();
  for (const p of ['anthropic', 'openai']) {
    for (const [k, m] of Object.entries(R[p].messages)) assert.ok(m.source && !/^https?:/.test(m.source) && typeof m.exact === 'boolean', `${p}.${k}`);
    for (const [id, m] of Object.entries(R[p].models)) for (const f of ['in', 'out', 'context', 'maxOutput']) assert.ok(m[f] > 0, `${id}.${f}`);
  }
  const lines = modelDetailLines();
  assert.ok(lines.every((l) => /check_request|\(source: [^)]+, checked \d{4}-\d{2}-\d{2}\)$/.test(l)));
});

async function mcpCall(env, calls) {
  const child = spawn(process.execPath, [new URL('../bin/oneshot.js', import.meta.url).pathname, 'mcp'], { env: { ...process.env, ...env } });
  const out = [];
  let buf = '';
  child.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      out.push(JSON.parse(buf.slice(0, i)));
      buf = buf.slice(i + 1);
    }
  });
  calls.forEach((c, n) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n + 1, ...c }) + '\n'));
  const deadline = Date.now() + 10000;
  while (out.length < calls.length && Date.now() < deadline) await new Promise((r) => setTimeout(r, 20));
  child.kill();
  return out.sort((a, b) => a.id - b.id);
}

test('MCP: check_request is listed and works; ONESHOT_CHECK_REQUEST=off removes it (for A/B runs)', async () => {
  const body = claude({ thinking: { type: 'enabled', budget_tokens: 8000 } });
  const [init, list, call] = await mcpCall({}, [
    { method: 'initialize', params: {} },
    { method: 'tools/list' },
    { method: 'tools/call', params: { name: 'check_request', arguments: { body } } },
  ]);
  assert.match(init.result.instructions, /check_request/);
  assert.ok(list.result.tools.some((t) => t.name === 'check_request'));
  const desc = list.result.tools.find((t) => t.name === 'check_request').description;
  assert.ok(desc.split(/\s+/).length <= 45, 'tool description stays short (always-on context)');
  assert.match(call.result.content[0].text, /thinking\.type\.enabled/);
  const [init2, list2] = await mcpCall({ ONESHOT_CHECK_REQUEST: 'off' }, [{ method: 'initialize', params: {} }, { method: 'tools/list' }]);
  assert.doesNotMatch(init2.result.instructions, /check_request/);
  assert.ok(!list2.result.tools.some((t) => t.name === 'check_request'));
});

test('current_facts: model details are on by default and ONESHOT_MODEL_DETAILS=off hides them', async () => {
  const { currentFacts, formatFacts } = await import('../src/livefacts.js');
  const dir = mkdtempSync(join(tmpdir(), 'oneshot-empty-'));
  assert.match(formatFacts(await currentFacts('models', dir)), /Model details, anthropic: per MTok in\/out claude-opus-5-5 \$4\/\$20/);
  process.env.ONESHOT_MODEL_DETAILS = 'off';
  try {
    assert.doesNotMatch(formatFacts(await currentFacts('models', dir)), /Model details/);
  } finally {
    delete process.env.ONESHOT_MODEL_DETAILS;
  }
});

test('current_facts short by default: only the providers the project uses, prices only when they matter; detail full lists everything', async () => {
  const { currentFacts, formatFacts, projectProviders, projectActions } = await import('../src/livefacts.js');
  const { mkdirSync } = await import('node:fs');
  const none = mkdtempSync(join(tmpdir(), 'oneshot-none-'));
  writeFileSync(join(none, 'package.json'), JSON.stringify({ dependencies: { marked: '^17.0.0' } }));
  const claude = mkdtempSync(join(tmpdir(), 'oneshot-claude-'));
  writeFileSync(join(claude, 'package.json'), JSON.stringify({ dependencies: { '@anthropic-ai/sdk': '^1.0.0' } }));
  mkdirSync(join(claude, '.github', 'workflows'), { recursive: true });
  writeFileSync(join(claude, '.github', 'workflows', 'ci.yml'), 'steps:\n  - uses: pnpm/action-setup@v4\n');
  const py = mkdtempSync(join(tmpdir(), 'oneshot-py-'));
  writeFileSync(join(py, 'requirements.txt'), 'openai>=3\nrequests\n');
  assert.deepEqual(projectProviders(none), []);
  assert.deepEqual(projectProviders(claude), ['anthropic']);
  assert.deepEqual(projectProviders(py), ['openai']);
  assert.deepEqual(projectActions(claude), ['pnpm/action-setup']);

  const noAi = formatFacts(await currentFacts('models', none).then((f) => ({ ...f, topic: 'all' })));
  assert.match(noAi, /AI models, anthropic: newest claude-opus-5-5/);
  assert.match(noAi, /AI models, openai: newest gpt-6\.2/);
  assert.doesNotMatch(noAi, /Model details/, 'no SDK and topic all: names only');
  assert.match(noAi, /current_facts topic "models"/);

  const f = await currentFacts('models', claude);
  const short = formatFacts(f);
  assert.match(short, /Model details, anthropic: per MTok in\/out claude-opus-5-5 \$4\/\$20/);
  assert.doesNotMatch(short, /openai|gpt-6/);
  assert.match(short, /Only anthropic: the provider this project uses/);
  for (const block of short.split('\n').filter((l) => /^(AI models|Model details)/.test(l)).slice(-1)) assert.match(block, /\(source: [^)]+, checked \d{4}-\d{2}-\d{2}\)$/);
  const full = formatFacts(f, { full: true });
  assert.match(full, /Model details, openai/);
  assert.ok(short.length < full.length * 0.75, `${short.length} vs ${full.length}`);
});
