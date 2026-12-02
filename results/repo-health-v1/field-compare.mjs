// 0.8.0 repo-health, measured as a field check (no agent runs): run the candidate's `check --json` on shallow
// sparse clones of the public repos from the 2 Dec field scan, and compare its findings with the independent
// ground truth in results/idea-ranking/raw/field-checks.json (GitHub API workflow states and run counts).
// Usage: GITHUB_TOKEN=... node results/repo-health-v1/field-compare.mjs <addon checkout> <clone dir> > out.json
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const [addon, cloneDir] = process.argv.slice(2);
const truth = JSON.parse(readFileSync('results/idea-ranking/raw/field-checks.json', 'utf8'));
const withSchedule = truth.results.filter((r) => r.scheduled.length);
const withManifest = truth.results.filter((r) => r.drift && Object.keys(r.drift.manifests).length);
const repos = [...new Set([...withSchedule, ...withManifest].map((r) => r.repo))];
mkdirSync(cloneDir, { recursive: true });
const env = { ...process.env, ONESHOT_SHARE: 'off', ONESHOT_LOG: 'off', ONESHOT_HOME: join(tmpdir(), 'oneshot-bench-home'), NO_COLOR: '1' };
const out = [];
for (const repo of repos) {
  const dir = join(cloneDir, repo.replace('/', '__'));
  if (!existsSync(dir)) {
    try {
      execFileSync('git', ['clone', '-q', '--depth', '1', '--filter=blob:none', '--sparse', `https://github.com/${repo}.git`, dir], { stdio: 'ignore', timeout: 120_000 });
      execFileSync('git', ['-C', dir, 'sparse-checkout', 'set', '--no-cone', '/.github/', '/package.json', '/server.json', '/.claude-plugin/', '/package-lock.json'], { stdio: 'ignore', timeout: 120_000 });
    } catch {
      out.push({ repo, error: 'clone failed' });
      continue;
    }
  }
  const r = spawnSync(process.execPath, [join(addon, 'bin', 'oneshot.js'), 'check', '--json', `--path=${dir}`], { env, encoding: 'utf8', timeout: 180_000 });
  let rep = null;
  try {
    rep = JSON.parse(r.stdout);
  } catch {
    out.push({ repo, error: `no JSON: ${(r.stderr || r.stdout).slice(0, 200)}` });
    continue;
  }
  const facts = rep.facts || [];
  const t = truth.results.find((x) => x.repo === repo);
  out.push({
    repo,
    truthStopped: t.scheduled.filter((s) => s.state !== 'active' || s.scheduleRuns === 0).map((s) => `${s.path.split('/').pop()}:${s.state}${s.state === 'active' ? ' (never ran)' : ''}`),
    truthManifestDrift: t.drift && Object.values(t.drift.manifests).some((v) => v !== t.drift.version) ? t.drift : null,
    found: facts.filter((f) => /workflow|schedul|release|version.*(server|plugin|lock)|drift/i.test(`${f.kind} ${f.message || ''}`)).map((f) => ({ kind: f.kind, file: f.file, message: (f.message || '').slice(0, 220) })),
    notes: (rep.notes || []).slice(0, 3),
  });
}
const sched = out.filter((o) => !o.error && withSchedule.some((w) => w.repo === o.repo));
const tp = sched.filter((o) => o.truthStopped.length && o.found.some((f) => /workflow|schedul/i.test(`${f.kind} ${f.message}`)));
const fn = sched.filter((o) => o.truthStopped.length && !o.found.some((f) => /workflow|schedul/i.test(`${f.kind} ${f.message}`)));
const fp = sched.filter((o) => !o.truthStopped.length && o.found.some((f) => /workflow|schedul/i.test(`${f.kind} ${f.message}`)));
const rel = out.filter((o) => !o.error && withManifest.some((w) => w.repo === o.repo));
const relHit = rel.filter((o) => o.found.some((f) => /release|server\.json|plugin\.json|lock/i.test(`${f.kind} ${f.file} ${f.message}`)));
console.log(JSON.stringify({
  summary: {
    reposChecked: out.filter((o) => !o.error).length, errors: out.filter((o) => o.error).length,
    scheduled: { repos: sched.length, truthReposWithStopped: sched.filter((o) => o.truthStopped.length).length, flaggedCorrectly: tp.length, missed: fn.map((o) => o.repo), falseAlarms: fp.map((o) => `${o.repo}: ${o.found.map((f) => f.message).join(' | ').slice(0, 160)}`) },
    release: { reposWithManifests: rel.length, truthMismatch: rel.filter((o) => o.truthManifestDrift).map((o) => o.repo), flagged: relHit.map((o) => o.repo) },
  },
  repos: out,
}, null, 2));
