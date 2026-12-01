#!/usr/bin/env node
// Field study: what do public repos that use coding agents actually contain? Finds public GitHub
// repos with an agent instruction file (CLAUDE.md, AGENTS.md, .cursorrules), shallow-clones each,
// runs OneShot's project scan, deletes the clone, and keeps only the findings. The published
// file (data/field.json) has counts only, no repo names.
//
//   node scripts/field-scan.mjs search CLAUDE.md 200 > repos.txt     (needs the gh CLI, logged in)
//   node scripts/field-scan.mjs scan repos.txt results.jsonl          (resumable)
//   node scripts/field-scan.mjs aggregate results.jsonl "CLAUDE.md" > data/field.json

import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [mode, a, b, c] = process.argv.slice(2);

if (mode === 'search') {
  const want = Number(b) || 200;
  const seen = new Set();
  for (let page = 1; seen.size < want && page <= 10; page++) {
    const out = execFileSync('gh', ['api', '-X', 'GET', 'search/code', '-f', `q=filename:${a || 'CLAUDE.md'}`, '-f', 'per_page=100', '-f', `page=${page}`, '--jq', '.items[].repository | select(.private == false and .fork == false) | .full_name'], { encoding: 'utf8' });
    for (const r of out.split('\n').filter(Boolean)) if (seen.size < want) seen.add(r);
  }
  console.log([...seen].join('\n'));
} else if (mode === 'scan') {
  const { scanProjectFacts } = await import('../src/livefacts.js');
  const repos = readFileSync(a, 'utf8').split('\n').filter(Boolean);
  const done = new Set(existsSync(b) ? readFileSync(b, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).repo) : []);
  for (const repo of repos) {
    if (done.has(repo)) continue;
    const dir = mkdtempSync(join(tmpdir(), 'field-'));
    const rec = { repo };
    try {
      execFileSync('git', ['clone', '-q', '--depth', '1', '--single-branch', '--filter=blob:limit=1m', `https://github.com/${repo}.git`, dir], { timeout: 90_000, stdio: 'ignore', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
      // Conservative: skip build output, test fixtures and data dumps (chat histories, exports), which
      // mention old versions without running them.
      const SKIP = /(^|\/)(node_modules|vendor|dist|build|\.next|fixtures?|__fixtures__|testdata|snapshots?|__snapshots__)\/|(history|transcript|conversation|export|dump)[^/]*\.jsonl?$/i;
      const probs = (await scanProjectFacts(dir)).filter((p) => !SKIP.test(p.file));
      rec.problems = probs.map((p) => ({ kind: p.kind, level: p.level, found: p.found, fix: p.fix }));
    } catch (e) {
      rec.error = String(e.message || e).slice(0, 120);
    }
    rmSync(dir, { recursive: true, force: true });
    appendFileSync(b, JSON.stringify(rec) + '\n');
  }
} else if (mode === 'aggregate') {
  const rows = readFileSync(a, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((r) => !r.error);
  const repos = rows.length;
  const kindOf = (k) => (k === 'github-action' ? 'action' : /^model/.test(k) ? 'model' : k === 'runtime' ? 'runtime' : null);
  const reposWith = (pred) => rows.filter((r) => (r.problems || []).some(pred)).length;
  const values = new Map();
  for (const r of rows) {
    const seen = new Set();
    for (const p of r.problems || []) {
      const kind = kindOf(p.kind);
      if (!kind) continue;
      const key = `${kind}|${p.found}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const v = values.get(key) || { kind, found: p.found, current: p.fix, retired: p.kind === 'model-retired', retiring: p.kind === 'model-retiring', repos: 0 };
      v.repos += 1;
      values.set(key, v);
    }
  }
  const pct = (n) => Math.round((1000 * n) / repos) / 10;
  const field = {
    source: `Public GitHub repos with a ${b || 'CLAUDE.md'} file (agent instructions), scanned with OneShot's project check`,
    scannedAt: c || new Date().toISOString().slice(0, 10),
    repos,
    note: 'Counts only. Repos were shallow-cloned, scanned and deleted. A repo counts once per value.',
    withAnything: { repos: reposWith((p) => !!kindOf(p.kind)), pct: pct(reposWith((p) => !!kindOf(p.kind))) },
    retiredModel: { repos: reposWith((p) => p.kind === 'model-retired'), pct: pct(reposWith((p) => p.kind === 'model-retired')) },
    retiringModel: { repos: reposWith((p) => p.kind === 'model-retiring'), pct: pct(reposWith((p) => p.kind === 'model-retiring')) },
    oldAction: { repos: reposWith((p) => p.kind === 'github-action'), pct: pct(reposWith((p) => p.kind === 'github-action')) },
    oldRuntime: { repos: reposWith((p) => p.kind === 'runtime'), pct: pct(reposWith((p) => p.kind === 'runtime')) },
    top: [...values.values()].sort((x, y) => y.repos - x.repos).slice(0, 40).map((v) => ({ ...v, pct: pct(v.repos), retired: v.retired || undefined, retiring: v.retiring || undefined })),
  };
  console.log(JSON.stringify(field, null, 2));
} else {
  console.error('use: search | scan | aggregate (see the top of this file)');
  process.exit(2);
}
