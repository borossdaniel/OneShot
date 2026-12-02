// Tables for REPORT.md from results/idea-ranking/raw. Headline metric: cost per correct result
// = total agent cost of ALL runs in the group / number of correct runs. Time per correct result = total
// wall time of all runs / correct runs. A run killed at the timeout reports no cost; its cost is estimated
// from the tokens in its transcript (Claude Code rates for the model, x1.2 to match the reported figures
// of completed runs) and marked with *.
// Usage: node results/idea-ranking/analysis/summarize.mjs results/idea-ranking/raw
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] || 'results/idea-ranking/raw';
function estimate(ev) {
  let cw = 0, cr = 0, inp = 0, out = 0;
  const seen = new Set();
  for (const l of readFileSync(ev, 'utf8').split('\n')) {
    let j;
    try { j = JSON.parse(l); } catch { continue; }
    if (j.type === 'assistant' && j.message?.usage && !seen.has(j.message.id)) {
      seen.add(j.message.id);
      const u = j.message.usage;
      inp += u.input_tokens || 0; cw += u.cache_creation_input_tokens || 0; cr += u.cache_read_input_tokens || 0; out += u.output_tokens || 0;
    }
  }
  return (1.2 * (inp * 3 + cw * 6 + cr * 0.3 + out * 15)) / 1e6;
}
const groups = {};
for (const t of readdirSync(dir)) {
  const f = join(dir, t, 'result.json');
  if (!existsSync(f)) continue;
  const r = JSON.parse(readFileSync(f, 'utf8'));
  let cost = r.costUsd;
  let est = false;
  if (cost == null && existsSync(join(dir, t, 'events.jsonl'))) { cost = estimate(join(dir, t, 'events.jsonl')); est = true; }
  (groups[`${r.task}|${r.variant || 'none'}`] ??= []).push({ ...r, cost, est });
}
const fmt = (x, d = 2) => (x == null || !isFinite(x) ? '–' : x.toFixed(d));
console.log('| task | setup | runs | correct | cost / run | **cost / correct** | time / correct | turns (mean) | failures |');
console.log('|---|---|---|---|---|---|---|---|---|');
for (const [k, rs] of Object.entries(groups).sort()) {
  const [task, variant] = k.split('|');
  const ok = rs.filter((r) => r.ok).length;
  const cost = rs.reduce((s, r) => s + (r.cost || 0), 0);
  const sec = rs.reduce((s, r) => s + r.durationSec, 0);
  const turns = rs.filter((r) => r.turns != null);
  const fails = rs.filter((r) => !r.ok).map((r) => r.category);
  const anyEst = rs.some((r) => r.est);
  console.log(`| ${task} | ${variant} | ${rs.length} | ${ok}/${rs.length} | $${fmt(cost / rs.length)}${anyEst ? '*' : ''} | **${ok ? '$' + fmt(cost / ok) : '∞'}${anyEst ? '*' : ''}** | ${ok ? fmt(sec / ok, 0) + ' s' : '–'} | ${fmt(turns.reduce((s, r) => s + r.turns, 0) / (turns.length || 1), 1)} | ${fails.join(', ') || '–'} |`);
}
// Idea 1 pooled over the three breaking-change tasks.
console.log('\nIdea 1 pooled (ai-sdk + marked + msw):');
console.log('| setup | runs | correct | **cost / correct** | time / correct |');
console.log('|---|---|---|---|---|');
for (const v of ['none', 'oneshot-nonotes', 'oneshot']) {
  const rs = ['ai-sdk', 'marked', 'msw'].flatMap((t) => groups[`${t}|${v}`] || []);
  const ok = rs.filter((r) => r.ok).length;
  const cost = rs.reduce((s, r) => s + (r.cost || 0), 0);
  const sec = rs.reduce((s, r) => s + r.durationSec, 0);
  console.log(`| ${v} | ${rs.length} | ${ok}/${rs.length} | **$${fmt(cost / ok)}** | ${fmt(sec / ok, 0)} s |`);
}
console.log('\nPer-run cost ($) by group:');
for (const [k, rs] of Object.entries(groups).sort()) console.log(`- ${k}: ${rs.sort((a, b) => a.trial - b.trial).map((r) => `${fmt(r.cost)}${r.est ? '*' : ''}${r.ok ? '' : '✗'}`).join(', ')}`);
