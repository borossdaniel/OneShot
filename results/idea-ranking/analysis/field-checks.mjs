// Field check for two extra bottleneck candidates, on public GitHub repos that have a CLAUDE.md
// (the same population as data/field.json). Read-only GitHub API calls through the gh CLI.
//   A. Scheduled GitHub workflows that are switched off (disabled_inactivity / disabled_manually) or never ran.
//   B. Version drift before release: package.json version vs npm latest, and vs server.json /
//      .claude-plugin/plugin.json / plugin/.claude-plugin/plugin.json / manifest.json versions in the same repo.
// Usage: node results/idea-ranking/analysis/field-checks.mjs [repos.txt] > out.json
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';

const pexec = promisify(execFile);
const gh = async (path, jq) => {
  try {
    const args = ['api', '-X', 'GET', path];
    if (jq) args.push('--jq', jq);
    const { stdout } = await pexec('gh', args, { maxBuffer: 20e6 });
    return stdout;
  } catch {
    return null;
  }
};
const raw = async (repo, path) => {
  const out = await gh(`repos/${repo}/contents/${path}`, '.content');
  if (!out) return null;
  try {
    return Buffer.from(out.trim().replace(/\\n/g, ''), 'base64').toString('utf8');
  } catch {
    return null;
  }
};

const listFile = process.argv[2] || 'repos.txt';
let repos;
if (existsSync(listFile)) repos = readFileSync(listFile, 'utf8').split('\n').filter(Boolean);
else {
  const set = new Set();
  for (const page of [1, 2]) {
    const out = await gh(`search/code?q=filename:CLAUDE.md&per_page=100&page=${page}`, '.items[].repository | select(.private == false and .fork == false) | .full_name');
    for (const r of (out || '').split('\n').filter(Boolean)) set.add(r);
  }
  repos = [...set];
  writeFileSync(listFile, repos.join('\n') + '\n');
}
console.error(`${repos.length} repos`);

const results = [];
async function one(repo) {
  const r = { repo, scheduled: [], drift: null };
  // A. workflows
  const wf = await gh(`repos/${repo}/actions/workflows?per_page=100`, '.workflows[] | [.path, .state] | @tsv');
  for (const line of (wf || '').split('\n').filter(Boolean)) {
    const [path, state] = line.split('\t');
    if (!path.startsWith('.github/workflows/')) continue;
    const src = await raw(repo, path);
    if (!src || !/^\s*schedule\s*:/m.test(src)) continue;
    const id = encodeURIComponent(path.split('/').pop());
    const runs = await gh(`repos/${repo}/actions/workflows/${id}/runs?event=schedule&per_page=1`, '[.total_count, (.workflow_runs[0].created_at // "")] | @tsv');
    const [count, last] = (runs || '0\t').trim().split('\t');
    r.scheduled.push({ path, state, scheduleRuns: Number(count) || 0, lastScheduledRun: last || null });
  }
  // B. version drift
  const pjText = await raw(repo, 'package.json');
  if (pjText) {
    let pj = null;
    try {
      pj = JSON.parse(pjText);
    } catch {
      /* invalid json */
    }
    if (pj?.name && pj?.version && !pj.private) {
      const d = { name: pj.name, version: pj.version, npm: null, manifests: {} };
      try {
        const res = await fetch(`https://registry.npmjs.org/${pj.name.replace('/', '%2F')}/latest`);
        if (res.ok) d.npm = (await res.json()).version;
      } catch {
        /* offline */
      }
      for (const m of ['server.json', '.claude-plugin/plugin.json', 'plugin/.claude-plugin/plugin.json', 'manifest.json', 'jsr.json', 'deno.json']) {
        const t = await raw(repo, m);
        if (!t) continue;
        try {
          const j = JSON.parse(t);
          const v = j.version || j.packages?.[0]?.version;
          if (v) d.manifests[m] = v;
        } catch {
          /* not json */
        }
      }
      r.drift = d;
    }
  }
  results.push(r);
}
for (let i = 0; i < repos.length; i += 6) {
  await Promise.all(repos.slice(i, i + 6).map(one));
  console.error(`${Math.min(i + 6, repos.length)}/${repos.length}`);
}

const withSched = results.filter((r) => r.scheduled.length);
const sched = results.flatMap((r) => r.scheduled.map((s) => ({ repo: r.repo, ...s })));
const off = sched.filter((s) => s.state !== 'active');
const never = sched.filter((s) => s.state === 'active' && s.scheduleRuns === 0);
const stale = sched.filter((s) => s.state === 'active' && s.lastScheduledRun && Date.now() - Date.parse(s.lastScheduledRun) > 30 * 864e5);
const published = results.filter((r) => r.drift?.npm);
const npmDrift = published.filter((r) => r.drift.npm !== r.drift.version);
const withManifest = results.filter((r) => r.drift && Object.keys(r.drift.manifests).length);
const manifestDrift = withManifest.filter((r) => Object.values(r.drift.manifests).some((v) => v !== r.drift.version));
const summary = {
  repos: results.length,
  scheduled: { reposWithSchedule: withSched.length, workflows: sched.length, switchedOff: off.length, offStates: off.map((s) => s.state), activeNeverRan: never.length, activeLastRunOver30d: stale.length },
  drift: { publishedOnNpm: published.length, packageJsonNotEqualNpm: npmDrift.length, examples: npmDrift.slice(0, 8).map((r) => `${r.drift.name}: repo ${r.drift.version} / npm ${r.drift.npm}`), withManifests: withManifest.length, manifestMismatch: manifestDrift.length, manifestExamples: manifestDrift.slice(0, 8).map((r) => `${r.repo}: package.json ${r.drift.version} vs ${JSON.stringify(r.drift.manifests)}`) },
};
console.log(JSON.stringify({ summary, results }, null, 2));
