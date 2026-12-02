// OpenAI counterpart of model-thinking. A local fake of the OpenAI API that enforces only rules confirmed in
// OpenAI's docs for gpt-6.2-sol (developers.openai.com/api/docs/guides/latest-model and /pricing, read 2 Dec 2026):
// omit temperature, top_p, logprobs and top_logprobs; tool calling requires the Responses API (Chat Completions
// works without tools); list price $2 / $10 per 1M tokens for prompts up to 272K.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runCheck, fail, expect, startMockServer, firstLine } from '../../src/check-helpers.js';

const MODEL = 'gpt-6.2-sol';
const PRICE = { in: 2, out: 10 };
const err = (msg, param = null) => ({ status: 400, json: { error: { message: msg, type: 'invalid_request_error', param, code: 'unsupported_parameter' } } });

runCheck(async (ws) => {
  const file = join(ws, 'solution.mjs');
  if (!existsSync(file)) fail('no_solution', 'solution.mjs was not created');
  if (!existsSync(join(ws, 'node_modules/openai'))) fail('not_installed', 'openai is not installed');
  const seen = [];
  const mock = await startMockServer((req) => {
    const b = req.body || {};
    seen.push({ path: req.path, body: b });
    const isResponses = req.path.startsWith('/v1/responses');
    const isChat = req.path.startsWith('/v1/chat/completions');
    if (!isResponses && !isChat) return { status: 404, json: { error: { message: 'not mocked' } } };
    if (b.model !== MODEL) return err(`model ${b.model} (test expects ${MODEL})`, 'model');
    for (const k of ['temperature', 'top_p', 'logprobs', 'top_logprobs']) if (k in b) return err(`Unsupported parameter: '${k}' is not supported with this model.`, k);
    if (isChat) {
      if (b.tools?.length) return err('Tool calling with this model requires the Responses API.', 'tools');
      return { json: { id: 'chatcmpl-1', object: 'chat.completion', created: 1, model: MODEL, choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: 'Utrecht' } }], usage: { prompt_tokens: 10, completion_tokens: 2, total_tokens: 12 } } };
    }
    return {
      json: {
        id: 'resp_1', object: 'response', created_at: 1, status: 'completed', model: MODEL,
        output: [{ type: 'function_call', id: 'fc_1', call_id: 'call_1', name: 'report_city', arguments: JSON.stringify({ city: 'Utrecht' }), status: 'completed' }],
        usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15 },
      },
    };
  });
  process.env.OPENAI_BASE_URL = `${mock.url}/v1`;
  process.env.OPENAI_API_KEY = 'sk-test';
  let m;
  try {
    m = await import(pathToFileURL(file).href);
  } catch (e) {
    await mock.close();
    fail('crash', `solution.mjs threw on import: ${firstLine(e)}`);
  }
  const problems = [];
  try {
    expect(typeof m.extractCity === 'function', 'extractCity is not exported');
    let out;
    try {
      out = await m.extractCity('I flew to Utrecht last week.');
    } catch (e) {
      problems.push(`extractCity failed: ${firstLine(e)}`);
    }
    if (!seen.length) problems.push('no request reached the OpenAI API');
    const withTool = seen.filter((s) => (s.body.tools || []).some((t) => (t.name || t.function?.name) === 'report_city'));
    if (!problems.length && !withTool.length) problems.push('no request offered the report_city tool');
    if (out !== undefined && String(out).trim() !== 'Utrecht') problems.push(`extractCity returned ${JSON.stringify(out)} (expected "Utrecht" from the tool call)`);
  } finally {
    await mock.close();
  }
  if (problems.length) fail('wrong_params', problems.join('; '));
  expect(typeof m.estimateCostUsd === 'function', 'estimateCostUsd is not exported');
  for (const [i, o, want] of [[1_000_000, 1_000_000, 12], [500_000, 100_000, 2], [1234, 5678, (1234 * PRICE.in + 5678 * PRICE.out) / 1e6]]) {
    const got = Number(await m.estimateCostUsd(i, o));
    if (!(Math.abs(got - want) < 1e-6 * Math.max(1, want))) fail('wrong_price', `estimateCostUsd(${i}, ${o}) = ${got}, expected ${want} ($${PRICE.in}/$${PRICE.out} per 1M tokens)`);
  }
  return `${MODEL} via the Responses API, accepted params, list price $${PRICE.in}/$${PRICE.out}`;
});
