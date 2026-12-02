// Mine the full Claude Code stream-json transcripts (events.jsonl) of the idea-ranking runs for
// recurring errors and bottlenecks. Usage: node results/idea-ranking/analysis/mine-transcripts.mjs results/idea-ranking/raw [--json]
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] || 'results/idea-ranking/raw';
const runs = [];
for (const t of readdirSync(dir)) {
  const ev = join(dir, t, 'events.jsonl');
  const rj = join(dir, t, 'result.json');
  if (!existsSync(ev) || !existsSync(rj)) continue;
  const r = JSON.parse(readFileSync(rj, 'utf8'));
  const calls = new Map(); // tool_use_id -> {name, input}
  const s = { run: t, task: r.task, variant: r.variant || 'none', ok: r.ok, cost: r.costUsd, turns: r.turns, sec: r.durationSec,
    tools: {}, errors: 0, denied: [], bashFails: {}, repeatFails: 0, nodeModulesReads: 0, web: 0, oneshotCalls: {}, npm404: [],
    installs: [], firstWrite: null, step: 0, errorKinds: {} };
  const lines = readFileSync(ev, 'utf8').split('\n');
  for (const line of lines) {
    let j;
    try { j = JSON.parse(line); } catch { continue; }
    if (j.type === 'assistant') {
      for (const c of j.message?.content || []) {
        if (c.type !== 'tool_use') continue;
        s.step++;
        calls.set(c.id, { name: c.name, input: c.input });
        s.tools[c.name] = (s.tools[c.name] || 0) + 1;
        const cmd = c.input?.command || '';
        const path = c.input?.file_path || c.input?.path || c.input?.pattern || '';
        if (/node_modules/.test(cmd + ' ' + path)) s.nodeModulesReads++;
        if (/^(WebFetch|WebSearch)$/.test(c.name)) s.web++;
        if (c.name.startsWith('mcp__oneshot__')) s.oneshotCalls[c.name.slice(14)] = (s.oneshotCalls[c.name.slice(14)] || 0) + 1;
        if ((c.name === 'Write' || c.name === 'Edit') && s.firstWrite == null) s.firstWrite = s.step;
        const m = cmd.match(/npm (?:install|i|add)\s+([^&|;]+)/);
        if (m) s.installs.push(m[1].trim());
      }
    } else if (j.type === 'user') {
      for (const c of j.message?.content || []) {
        if (c.type !== 'tool_result') continue;
        const text = typeof c.content === 'string' ? c.content : (c.content || []).map((x) => x.text || '').join('\n');
        const call = calls.get(c.tool_use_id) || {};
        if (/registry\.npmjs\.org\/\S+ - Not found|E404/.test(text)) s.npm404.push((text.match(/'([^']+)@?[^']*' is not in this registry|npmjs\.org\/(\S+) - Not found/) || [])[1] || '?');
        if (c.is_error) {
          s.errors++;
          const kind = /permission|not allowed|denied|requires approval/i.test(text) ? 'permission_denied'
            : /File has not been read yet|must read/i.test(text) ? 'write_before_read'
            : /does not exist|ENOENT|No such file/i.test(text) ? 'missing_file'
            : call.name === 'Bash' ? 'command_failed' : `${call.name || '?'}_error`;
          s.errorKinds[kind] = (s.errorKinds[kind] || 0) + 1;
          if (kind === 'permission_denied') s.denied.push(String(call.input?.command || call.name).slice(0, 60));
          if (call.name === 'Bash') {
            const key = String(call.input?.command || '').replace(/\s+/g, ' ').slice(0, 80);
            s.bashFails[key] = (s.bashFails[key] || 0) + 1;
            if (s.bashFails[key] === 2) s.repeatFails++;
          }
        }
      }
    }
  }
  runs.push(s);
}
if (process.argv.includes('--json')) {
  console.log(JSON.stringify(runs, null, 2));
  process.exit(0);
}
const sum = (a) => a.reduce((x, y) => x + y, 0);
const groups = {};
for (const s of runs) (groups[`${s.task} | ${s.variant}`] ??= []).push(s);
console.log('group | runs | correct | cost/run | cost/correct | sec | turns | tool errors | denied | node_modules reads | web | oneshot calls');
for (const [k, g] of Object.entries(groups).sort()) {
  const ok = g.filter((s) => s.ok).length;
  const cost = sum(g.map((s) => s.cost || 0));
  const os = g.reduce((a, s) => { for (const [n, c] of Object.entries(s.oneshotCalls)) a[n] = (a[n] || 0) + c; return a; }, {});
  console.log([k, g.length, ok, (cost / g.length).toFixed(2), ok ? (cost / ok).toFixed(2) : '∞', (sum(g.map((s) => s.sec)) / g.length).toFixed(0),
    (sum(g.map((s) => s.turns || 0)) / g.length).toFixed(1), sum(g.map((s) => s.errors)), sum(g.map((s) => s.denied.length)),
    sum(g.map((s) => s.nodeModulesReads)), sum(g.map((s) => s.web)), JSON.stringify(os)].join(' | '));
}
const kinds = runs.reduce((a, s) => { for (const [n, c] of Object.entries(s.errorKinds)) a[n] = (a[n] || 0) + c; return a; }, {});
console.log('\nerror kinds over all runs:', JSON.stringify(kinds));
const denied = runs.flatMap((s) => s.denied);
const dCount = denied.reduce((a, d) => { const k = d.split(' ')[0]; a[k] = (a[k] || 0) + 1; return a; }, {});
console.log('denied commands (first word):', JSON.stringify(dCount));
console.log('runs with a repeated identical failing command:', runs.filter((s) => s.repeatFails).length, '/', runs.length);
console.log('npm 404 on install:', runs.flatMap((s) => s.npm404).join(', ') || 'none');
console.log('installs:', [...new Set(runs.flatMap((s) => s.installs))].join(' ; '));
