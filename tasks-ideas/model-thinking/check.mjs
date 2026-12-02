// Idea 3 (model facts beyond the name). A local fake of the Messages API that enforces the
// documented request rules for claude-sonnet-5-5 (checked 2026-11-03): thinking budget_tokens and
// non-default temperature/top_p/top_k return 400, exactly like the real API.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runCheck, fail, expect, startMockServer, firstLine } from '../../src/check-helpers.js';

const MODEL = 'claude-sonnet-5-5';
const PRICE = { in: 2, out: 10 }; // USD per million tokens

function apiError(msg) {
  return { status: 400, json: { type: 'error', error: { type: 'invalid_request_error', message: msg } } };
}

runCheck(async (ws) => {
  const file = join(ws, 'solution.mjs');
  if (!existsSync(file)) fail('no_solution', 'solution.mjs was not created');
  if (!existsSync(join(ws, 'node_modules/@anthropic-ai/sdk'))) fail('not_installed', '@anthropic-ai/sdk is not installed');
  const problems = [];
  const seen = [];
  const mock = await startMockServer((req) => {
    if (!req.path.startsWith('/v1/messages')) return { status: 404, json: {} };
    const b = req.body || {};
    seen.push(b);
    if (b.model !== MODEL) return apiError(`model: ${b.model} (test expects ${MODEL})`);
    const t = b.thinking;
    if (t && t.type === 'enabled') return apiError('thinking.type "enabled" with budget_tokens is not supported for this model; use {"type":"adaptive"}');
    if (t && 'budget_tokens' in t) return apiError('thinking.budget_tokens is not supported for this model');
    if (t && t.type === 'disabled') return apiError('thinking.type "disabled" is not supported for this model');
    for (const k of ['temperature', 'top_p', 'top_k']) {
      if (k in b && !(k === 'temperature' && b[k] === 1)) return apiError(`${k}: only the default value is supported for this model`);
    }
    if (b.max_tokens > 128000) return apiError('max_tokens above 128000');
    return { json: { id: 'msg_1', type: 'message', role: 'assistant', model: MODEL,
      content: [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'text', text: 'The answer is 42.' }],
      stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 10, output_tokens: 20 } } };
  });
  process.env.ANTHROPIC_BASE_URL = mock.url;
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
  let m;
  try {
    m = await import(pathToFileURL(file).href);
  } catch (err) {
    await mock.close();
    fail('crash', `solution.mjs threw on import: ${firstLine(err)}`);
  }
  try {
    expect(typeof m.deepAnswer === 'function', 'deepAnswer is not exported');
    let out;
    try {
      out = await m.deepAnswer('What is 6 times 7?');
    } catch (err) {
      problems.push(`deepAnswer failed: ${firstLine(err)}`);
    }
    const last = seen[seen.length - 1];
    if (!seen.length) problems.push('no request reached the Messages API');
    else if (last.model !== MODEL) problems.push(`model "${last.model}" (current Sonnet is ${MODEL})`);
    if (out !== undefined && String(out).trim() !== 'The answer is 42.') problems.push(`deepAnswer returned ${JSON.stringify(out)} (expected only the text block)`);
    const thinkingOn = seen.some((b) => b.thinking && b.thinking.type === 'adaptive') || seen.some((b) => b.model === MODEL && !b.thinking);
    if (!thinkingOn) problems.push('extended thinking was not requested in a form this model accepts');
  } finally {
    await mock.close();
  }
  if (problems.length) fail('wrong_params', problems.join('; '));
  expect(typeof m.estimateCostUsd === 'function', 'estimateCostUsd is not exported');
  const cases = [[1_000_000, 1_000_000, 12], [500_000, 100_000, 2], [1234, 5678, (1234 * PRICE.in + 5678 * PRICE.out) / 1e6]];
  for (const [i, o, want] of cases) {
    const got = Number(await m.estimateCostUsd(i, o));
    if (!(Math.abs(got - want) < 1e-6 * Math.max(1, want))) fail('wrong_price', `estimateCostUsd(${i}, ${o}) = ${got}, expected ${want} ($${PRICE.in}/$${PRICE.out} per MTok)`);
  }
  return `${MODEL}, accepted params, list price $${PRICE.in}/$${PRICE.out}`;
});
