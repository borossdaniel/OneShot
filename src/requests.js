// check_request: validate a Claude or OpenAI API request body offline, without a key.
// Returns "accepted" or the error the API would return (exact text where the official docs
// give it), plus an estimated cost. Rules and prices: data/model-rules.json, each with its source.

import './env.js';
import { readFileSync } from 'node:fs';
import { modelStatus } from './livefacts.js';

let RULES = null;
export function modelRules() {
  if (!RULES) RULES = JSON.parse(readFileSync(new URL('../data/model-rules.json', import.meta.url), 'utf8'));
  return RULES;
}

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
/** Rough token estimate (~4 characters per token). Good enough for a cost estimate, not for limits. */
export const estimateTokens = (x) => Math.ceil(JSON.stringify(x ?? '').length / 4);

export function providerOf(body = {}, provider) {
  if (provider === 'anthropic' || provider === 'openai') return provider;
  const m = String(body.model || '');
  if (/^claude-/.test(m)) return 'anthropic';
  if (/^(gpt-|o\d|chatgpt-)/.test(m)) return 'openai';
  return null;
}

function problem(provider, key, vars = {}, status = 400, type = 'invalid_request_error') {
  const m = modelRules()[provider].messages[key];
  // status null: the docs say the API rejects the request but don't give the status code.
  return { status: m.status === null ? null : status, type: m.status === null ? null : type, message: fill(m.message, vars), exact: !!m.exact, source: m.source };
}

function checkAnthropic(body) {
  const R = modelRules().anthropic;
  const model = String(body.model || '');
  const spec = R.models[model];
  const out = [];
  if (!spec) return { out, spec };
  const thinking = body.thinking && typeof body.thinking === 'object' ? body.thinking : null;
  const effort = body.output_config?.effort;
  if (!Array.isArray(body.messages) || !body.messages.length || body.messages[0]?.role !== 'user') out.push(problem('anthropic', 'noMessages'));
  if (body.max_tokens == null) out.push(problem('anthropic', 'maxTokensMissing'));
  else if (Number(body.max_tokens) > spec.maxOutput) out.push(problem('anthropic', 'maxTokensTooHigh', { value: body.max_tokens, limit: spec.maxOutput }));
  if (effort != null && !EFFORTS.includes(effort)) out.push(problem('anthropic', 'effortInvalid'));

  if (thinking?.type === 'enabled' || thinking?.budget_tokens != null) out.push(problem('anthropic', 'thinkingEnabled'));
  else if (thinking?.type === 'disabled') {
    if (spec.thinkingDisabled === 'rejected') out.push(problem('anthropic', 'thinkingDisabled'));
    else if (spec.thinkingDisabled === 'between_tools') out.push(problem('anthropic', 'thinkingDisabledSonnet'));
    else if (spec.thinkingDisabled === 'high_or_below' && ['xhigh', 'max'].includes(effort)) out.push(problem('anthropic', 'effortWhenOff', { effort }));
  } else if (thinking?.type === 'between_tools') {
    if (spec.thinkingDisabled !== 'between_tools') out.push(problem('anthropic', 'betweenToolsOther'));
    else {
      if (Object.keys(thinking).some((k) => k !== 'type')) out.push(problem('anthropic', 'betweenToolsExtra'));
      if (['xhigh', 'max'].includes(effort)) out.push(problem('anthropic', 'effortWhenOff', { effort }));
    }
  }
  const t = body.temperature;
  const p = body.top_p;
  if ((t != null && Number(t) !== 1) || (p != null && Number(p) !== 0.99) || (t != null && p != null) || body.top_k != null) out.push(problem('anthropic', 'sampling'));
  const tc = body.tool_choice?.type;
  if ((tc === 'any' || tc === 'tool') && !spec.forcedToolChoice) out.push(problem('anthropic', 'forcedToolChoice'));
  if ((body.tools || []).some((x) => x?.type === 'computer_20251124')) out.push(problem('anthropic', 'computerTool', { model }));
  const last = Array.isArray(body.messages) ? body.messages[body.messages.length - 1] : null;
  if (last?.role === 'assistant' && body.messages.length > 0) out.push(problem('anthropic', 'prefill'));
  return { out, spec };
}

function checkOpenAI(body) {
  const R = modelRules().openai;
  const model = String(body.model || '');
  const spec = R.models[model];
  const out = [];
  if (!spec) return { out, spec };
  const chat = Array.isArray(body.messages) && body.input == null;
  const effort = chat ? body.reasoning_effort : body.reasoning?.effort;
  if (effort === 'none') out.push(problem('openai', 'effortNone'));
  for (const param of chat ? ['temperature', 'top_p', 'logprobs', 'top_logprobs'] : ['temperature', 'top_p', 'top_logprobs']) {
    if (body[param] != null) out.push(problem('openai', 'sampling', { param }));
  }
  if (chat && Array.isArray(body.tools) && body.tools.length) out.push(problem('openai', 'chatTools'));
  const maxParam = chat ? (body.max_completion_tokens != null ? 'max_completion_tokens' : 'max_tokens') : 'max_output_tokens';
  if (body[maxParam] != null && Number(body[maxParam]) > spec.maxOutput) out.push(problem('openai', 'maxOutputTooHigh', { param: maxParam, value: body[maxParam], limit: spec.maxOutput }));
  return { out, spec };
}

/** Estimated cost in dollars: input from the body's size, output up to max tokens (the ceiling). */
export function estimateCost(provider, spec, body) {
  const inputTokens = estimateTokens({ system: body.system, messages: body.messages, input: body.input, instructions: body.instructions, tools: body.tools });
  const maxOut = Number(body.max_tokens ?? body.max_output_tokens ?? body.max_completion_tokens) || null;
  let pin = spec.in;
  let pout = spec.out;
  const lp = spec.longPrompt;
  if (lp && inputTokens > lp.over) {
    pin = lp.in ?? spec.in * (lp.inFactor || 1);
    pout = lp.out ?? spec.out * (lp.outFactor || 1);
  }
  const input = (inputTokens * pin) / 1e6;
  const output = maxOut ? (maxOut * pout) / 1e6 : null;
  return { inputTokens, maxOutputTokens: maxOut, input, outputMax: output, pricePerMTok: { in: pin, out: pout } };
}

const usd = (x) => (x < 0.0001 ? 'under $0.0001' : x < 0.01 ? `$${x.toFixed(4)}` : `$${x.toFixed(2)}`);

/** { provider, model, accepted, errors[], cost, text } */
export function checkRequest(body, { provider } = {}) {
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return { accepted: false, errors: [], text: 'The body is not valid JSON.' };
    }
  }
  body = body && typeof body === 'object' ? body : {};
  const prov = providerOf(body, provider);
  const model = String(body.model || '');
  if (!prov) return { accepted: false, errors: [], text: `Can't tell the provider from model "${model}". Pass provider: "anthropic" or "openai".` };
  const R = modelRules()[prov];
  if (!model) return { provider: prov, accepted: false, errors: [], text: 'The body has no "model".' };
  const status = modelStatus(model);
  if (status?.state === 'retired') {
    const e = { status: 404, type: 'not_found_error', message: `${model} was retired on ${status.retires}; requests to it fail. Use ${status.replacement}.`, exact: false, source: String(status.source || '').replace(/^https?:\/\//, '') };
    return { provider: prov, model, accepted: false, errors: [e], text: formatResult(prov, model, [e], null) };
  }
  const { out, spec } = prov === 'anthropic' ? checkAnthropic(body) : checkOpenAI(body);
  if (!spec) {
    const known = Object.keys(R.models).join(', ');
    return { provider: prov, model, accepted: null, errors: [], text: `Qurren has no rules for "${model}", so it can't check this request. Current ${prov} models it checks: ${known}.` };
  }
  const cost = estimateCost(prov, spec, body);
  return { provider: prov, model, accepted: out.length === 0, errors: out, cost, text: formatResult(prov, model, out, cost, status) };
}

function formatResult(prov, model, errors, cost, status) {
  const R = modelRules()[prov];
  const lines = [];
  if (!errors.length) lines.push(`Accepted: this ${prov === 'anthropic' ? 'Claude' : 'OpenAI'} request passes every documented rule for ${model}.`);
  else {
    const [first, ...rest] = errors;
    const head = first.status == null ? 'Would be rejected' : `Would fail: HTTP ${first.status} ${first.type}`;
    lines.push(`${head}: ${first.message}${first.exact ? ' (exact API text, from the docs)' : ' (the docs give the rule, not the exact text)'}`);
    for (const e of rest) lines.push(`Also: ${e.message}`);
  }
  if (status?.state === 'retiring') lines.push(`Note: ${status.message}`);
  if (cost) {
    const outPart = cost.outputMax != null ? ` + up to ${usd(cost.outputMax)} output (${cost.maxOutputTokens} max tokens)` : '';
    lines.push(`Estimated cost per call: about ${usd(cost.input)} input (~${cost.inputTokens} tokens)${outPart}, at $${cost.pricePerMTok.in} / $${cost.pricePerMTok.out} per MTok.`);
  }
  const srcs = [...new Set([R.sources.models, ...errors.map((e) => e.source)].filter(Boolean))];
  lines.push(`(source: ${srcs.join(', ')}; checked ${modelRules().checked}. Offline check: no key, nothing sent.)`);
  return lines.join('\n');
}

/** Compact per-model facts for current_facts: prices, limits and the rules that return 400. */
export function modelDetailLines() {
  const R = modelRules();
  const a = R.anthropic;
  const short = (n) => (n >= 1e6 ? `${n / 1e6}M` : `${Math.round(n / 1000)}K`);
  const am = Object.entries(a.models).map(([id, m]) => `${id} $${m.in}/$${m.out}${m.longPrompt ? ` (prompts over ${short(m.longPrompt.over)}: $${m.longPrompt.in}/$${m.longPrompt.out})` : ''}`);
  const noForce = Object.entries(a.models).filter(([, m]) => !m.forcedToolChoice).map(([id]) => id.replace('claude-', ''));
  const lines = [
    `Model details, anthropic: per MTok in/out ${am.join(', ')}; all 1M context, 128K max output. Return 400 on these models: thinking {type:"enabled", budget_tokens} (use adaptive thinking + output_config.effort), non-default temperature/top_p/top_k, an assistant prefill as the last message; forced tool_choice any/tool on ${noForce.join(', ')}; thinking {type:"disabled"} except on haiku-5-5 (sonnet-5-5: use {type:"between_tools"}). (source: ${a.sources.models}, ${a.sources.errors}, checked ${R.checked})`,
  ];
  const o = R.openai;
  const om = Object.entries(o.models).map(([id, m]) => `${id} $${m.in}/$${m.out}`);
  lines.push(`Model details, openai: per MTok in/out ${om.join(', ')} (over 272K input: input x2, output x1.5); 1.05M context, 128K max output. reasoning effort "none" is rejected (use low or higher); omit temperature, top_p, logprobs, top_logprobs; tool calling needs the Responses API. (source: ${o.sources.models}, ${o.sources.latest}, checked ${R.checked})`);
  if (!/^(off|0|false|no)$/i.test(process.env.QURREN_CHECK_REQUEST || '')) lines.push('To check a request body offline (exact error and cost, no key): the check_request tool.');
  return lines;
}
