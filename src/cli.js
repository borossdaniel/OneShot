import './env.js';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { preflight } from './agents.js';
import { adviseOne, checkProject, formatProjectReport, parseTarget } from './advisor.js';
import { init, stopHook } from './install.js';
import { startMcpServer } from './mcp.js';
import { currentFacts, formatFacts } from './livefacts.js';
import { writeReport } from './report.js';
import { AgentUnavailableError, loadTasks, runAll, runTrial, VERSION } from './runner.js';
import { hostedCheck, hostedFacts, hostedOr, hostedPackage, hostedRequest, setKey, teamOff, teamStatus } from './team.js';
import { config, detectAgent, flush, formatStats, installHash, pendingShared, record, recordCheck, saveConfig, shareState, stats } from './usage.js';

const HELP = `qurren ${VERSION}: your AI agent, current on the first try

Usage (for your project):
  qurren check [package...] [--pypi]                  Current version + known agent mistakes for packages
                                                      (npm by default; --pypi or pypi:<name> for Python);
                                                      with no names, check this project's package.json,
                                                      requirements.txt and pyproject.toml
  qurren setup [--yes] [--dry-run]                    Add Qurren to every agent found on this machine
                                                      (Claude Code, Codex, Cursor); shows the plan and
                                                      asks first; safe to run twice
  qurren setup --key <qk_live_…> [--yes]              Team mode: check and save your team's API key
                                                      (~/.qurren, only you can read it), then set up as
                                                      above; tools answer from the Qurren API so usage
                                                      shows in the team dashboard. QURREN_API_KEY also
                                                      works. --key - reads it from stdin; --key off removes it
  qurren team [status|off]                            Is team mode on (which key, first 13 characters)?
  qurren init [--local] [--rules]                     Add Qurren to this project (MCP tools, Claude Code
                                                      Stop hook, one line in CLAUDE.md)
  qurren init --codex                                 Only the instruction line in AGENTS.md (for Codex and
                                                      other agents that read it); creates the file if needed
  qurren check-request <file.json|->                  Check a Claude or OpenAI request body offline:
                                                      accepted, or the API's error, plus the cost
  qurren facts [models|github-actions|runtimes] [--full]
                                                      Today's AI model names, GitHub Actions versions,
                                                      Node/Python LTS and Docker images
  qurren doctor [--measure [--model=X]]               What your Claude Code setup loads into every session,
                                                      its token cost and what you never use (read-only)
  qurren stats [--days=30|--all] [--json]             What Qurren fixed on this machine (local log only)
  qurren share on|off|status|preview|ask              Opt in to share anonymous corrections with the public
                                                      dataset at qurren.com/data (off by default;
                                                      'ask' asks once, y/N, and keeps it off without a terminal)
  qurren mcp                                          Run the MCP server (stdio)
  qurren hook                                         Claude Code Stop hook (reads hook JSON on stdin)

Usage (benchmark):
  qurren run <task-or-tasks-dir> [options]            Run agents on tasks, save results
  qurren report <results-dir> [--out site]            Build the leaderboard page + badges
  qurren verify-tasks [tasks-dir] [ids...]            Prove each task's check accepts a known-good
                                                      solution and rejects known-bad ones (no AI used)

Run options:
  --agent <name>        claude | codex | gemini | fake        (default: claude)
  --model <name>        model passed to the agent, e.g. sonnet  (default: agent's default)
  --trials <n>          runs per task                           (default: 3)
  --out <dir>           where results go                        (default: results/<timestamp>)
  --max-budget-usd <n>  per-run spending cap (claude only)      (default: 2)
  --fixture <dir>       folder the fake agent copies in (tests only)
  --parallel <n>        trials to run at the same time         (default: 1)
  --with-qurren      install the Qurren add-on in each workspace first (A/B test)
  --with-oneline        control: only a one-line 'install the latest' instruction in CLAUDE.md
  --keep                keep the temporary workspaces
  --json                print results as JSON

Re-running the same command with the same --out skips trials already saved.
Exit code: 0 all passed, 1 some failed, 3 stopped because the agent was unavailable.
`;

export async function main(argv) {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === '-h' || cmd === '--help' || cmd === 'help') {
    process.stdout.write(HELP);
    return 0;
  }
  if (cmd === '--version' || cmd === '-v') {
    console.log(VERSION);
    return 0;
  }
  if (cmd === 'check') return cmdCheck(rest);
  if (cmd === 'check-request') {
    const { readFileSync } = await import('node:fs');
    const src = rest.find((a) => !a.startsWith('--')) || '-';
    let text = '';
    if (src === '-') {
      const chunks = [];
      for await (const c of process.stdin) chunks.push(c);
      text = Buffer.concat(chunks).toString('utf8');
    } else text = readFileSync(src, 'utf8');
    const { checkRequest } = await import('./requests.js');
    const provider = rest.find((a) => a.startsWith('--provider='))?.slice(11);
    const r = await hostedOr((key) => hostedRequest(key, text, { provider }), () => checkRequest(text, { provider }));
    console.log(rest.includes('--json') ? JSON.stringify(r, null, 2) : r.text);
    return r.accepted === false ? 1 : 0;
  }
  if (cmd === 'facts') {
    const topic = rest.find((a) => !a.startsWith('--')) || 'all';
    const f = await hostedOr((key) => hostedFacts(key, topic), () => currentFacts(topic));
    console.log(rest.includes('--json') ? JSON.stringify(f, null, 2) : formatFacts(f, { full: rest.includes('--full') }));
    return 0;
  }
  if (cmd === 'team') {
    const sub = rest[0] || 'status';
    if (sub === 'off') return teamOff();
    if (sub === 'status') {
      console.log(teamStatus().line);
      if (!teamStatus().on) console.log('Turn it on with your team\'s key: qurren setup --key qk_live_…  (or set QURREN_API_KEY)');
      return 0;
    }
    console.error('Use: qurren team [status|off]   (turn it on with: qurren setup --key qk_live_…)');
    return 2;
  }
  if (cmd === 'setup') {
    const ki = rest.findIndex((a) => a === '--key' || a.startsWith('--key='));
    if (ki >= 0) {
      const value = rest[ki].startsWith('--key=') ? rest[ki].slice(6) : rest[ki + 1];
      const code = await setKey(value?.startsWith('--') ? undefined : value);
      const off = /^(off|none|remove)$/i.test(value || '');
      if (code !== 0 || off) return code;
      rest.splice(ki, rest[ki].startsWith('--key=') ? 1 : 2);
      console.log('');
    }
    const { setup } = await import('./setup.js');
    const tty = Boolean(process.stdin.isTTY && process.stdout.isTTY);
    return setup(rest, { tty, afterApply: async () => { if (tty && shareState() === null) await askShare(); } });
  }
  if (cmd === 'init') {
    if (rest.includes('--rules')) {
      const { existsSync, writeFileSync } = await import('node:fs');
      const { RULES_TEMPLATE } = await import('./rules.js');
      if (existsSync('.qurren.json')) console.log('.qurren.json already exists; leaving it as is.');
      else {
        writeFileSync('.qurren.json', JSON.stringify(RULES_TEMPLATE, null, 2) + '\n');
        console.log('Created .qurren.json with example team rules. Edit it, commit it, and every agent and pull request will follow it.');
      }
      return 0;
    }
    if (rest.includes('--codex') || rest.includes('--agents')) {
      const { initAgents } = await import('./install.js');
      const done = initAgents(process.cwd());
      console.log(done.length ? `Qurren added:\n  - ${done[0]}\nNothing else was changed. Add the tools with: codex mcp add qurren -- npx -y qurren@0 mcp` : 'AGENTS.md already has the Qurren line; nothing changed.');
      return 0;
    }
    const done = init(process.cwd(), { local: rest.includes('--local') });
    console.log(`Qurren added:\n${done.map((d) => `  - ${d}`).join('\n')}\nRestart your agent so it picks up the new tools.`);
    if (shareState() === null && process.stdin.isTTY && process.stdout.isTTY && !rest.includes('--no-ask')) await askShare();
    return 0;
  }
  if (cmd === 'doctor') return (await import('./doctor.js')).doctor(rest);
  if (cmd === 'stats') {
    const all = rest.includes('--all');
    const d = Number(rest.find((a) => a.startsWith('--days='))?.slice(7)) || 7;
    const st = stats({ days: all ? 0 : d });
    console.log(rest.includes('--json') ? JSON.stringify(st, null, 2) : formatStats(st));
    return 0;
  }
  if (cmd === 'share') return cmdShare(rest[0] || 'status');
  if (cmd === 'mcp') {
    startMcpServer();
    return new Promise(() => {}); // keep running until stdin closes
  }
  if (cmd === 'hook') {
    const chunks = [];
    for await (const c of process.stdin) chunks.push(c);
    const r = await stopHook(Buffer.concat(chunks).toString('utf8'));
    if (r.message) process.stderr.write(r.message + '\n');
    if (r.stdout) process.stdout.write(r.stdout + '\n');
    return r.code;
  }
  if (cmd === 'run') return cmdRun(rest);
  if (cmd === 'report') return cmdReport(rest);
  if (cmd === 'verify-tasks') return cmdVerify(rest);
  console.error(`unknown command "${cmd}"\n`);
  process.stdout.write(HELP);
  return 2;
}

async function cmdCheck(args) {
  const json = args.includes('--json');
  const names = args.filter((a) => !a.startsWith('--'));
  if (!names.length) {
    const dir = args.find((a) => a.startsWith('--path='))?.slice(7) || process.cwd();
    const rep = await hostedOr((key) => hostedCheck(key, dir), () => checkProject(dir));
    const github = args.includes('--format=github');
    const { fixed } = recordCheck(dir, rep, { tool: github ? 'action' : 'cli', agent: detectAgent() });
    await flush({ timeoutMs: 2500 }).catch(() => {});
    const facts = rep.facts || [];
    const errors = facts.filter((f) => f.level === 'error').length;
    const warnings = facts.length - errors + rep.outdated.length;
    if (json) console.log(JSON.stringify(rep, null, 2));
    else if (args.includes('--format=github')) {
      // GitHub wants paths from the repository root, so prefix the scanned folder.
      const { existsSync, readFileSync } = await import('node:fs');
      const { join, relative, resolve } = await import('node:path');
      const base = relative(process.cwd(), resolve(dir)).split('\\').join('/');
      const at = (file) => (base && !base.startsWith('..') ? `${base}/${file}` : file);
      const lineOf = (file, needle) => {
        try {
          const i = readFileSync(join(dir, file), 'utf8').split('\n').findIndex((l) => l.includes(needle));
          return i >= 0 ? i + 1 : null;
        } catch {
          return null;
        }
      };
      const clean = (t) => String(t).replace(/\r?\n/g, ' ').replace(/%/g, '%25');
      for (const f of facts) console.log(`::${f.level === 'error' ? 'error' : 'warning'} file=${at(f.file)}${f.line ? `,line=${f.line}` : ''},title=Qurren::${clean(f.message || `${f.found} → ${f.fix}`)}`);
      for (const o of rep.outdated) {
        const file = o.system === 'pypi' ? (existsSync(join(dir, 'pyproject.toml')) && !existsSync(join(dir, 'requirements.txt')) ? 'pyproject.toml' : 'requirements.txt') : 'package.json';
        const line = lineOf(file, o.system === 'pypi' ? o.name : `"${o.name}"`);
        console.log(`::warning file=${at(file)}${line ? `,line=${line}` : ''},title=Qurren::${clean(`${o.name} "${o.range}" is ${o.behind} major${o.behind > 1 ? 's' : ''} behind (current ${o.latest})`)}`);
      }
      console.log(formatProjectReport(rep));
      if (process.env.GITHUB_STEP_SUMMARY) {
        const { appendFileSync } = await import('node:fs');
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Qurren\n\n\`\`\`\n${formatProjectReport(rep)}\n\`\`\`\n`);
      }
    } else {
      console.log(formatProjectReport(rep));
      if (rep.notSent?.length) console.log(`(${rep.notSent.length} file${rep.notSent.length === 1 ? ' was' : 's were'} not checked: over the Qurren API's size limits.)`);
      if (fixed.length) console.log(`\n${fixed.length} outdated value${fixed.length === 1 ? '' : 's'} from your last check ${fixed.length === 1 ? 'is' : 'are'} fixed now. See: qurren stats`);
      shareHint();
    }
    // Errors (retired or soon-retired models, end-of-life runtimes) fail the run; --strict also fails on warnings.
    return errors || (args.includes('--strict') && warnings) ? 1 : 0;
  }
  const system = args.includes('--pypi') || args.includes('--python') ? 'pypi' : 'npm';
  const out = await Promise.all(names.map((n) => {
    const [sys, pkg] = parseTarget(n, system);
    return hostedOr((key) => hostedPackage(key, pkg, sys), () => adviseOne(pkg, sys));
  }));
  for (const o of out) if (o.exists) record('lookup', { kind: 'package', system: o.system || 'npm', name: o.package, current: String(o.latestMajor ?? ''), tool: 'cli', agent: detectAgent() });
  if (json) console.log(JSON.stringify(out, null, 2));
  else console.log(out.map((o) => o.advice).join('\n\n'));
  return out.every((o) => o.exists) ? 0 : 1;
}

async function cmdRun(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      agent: { type: 'string', default: 'claude' },
      model: { type: 'string' },
      trials: { type: 'string', default: '3' },
      out: { type: 'string' },
      'max-budget-usd': { type: 'string', default: '2' },
      fixture: { type: 'string' },
      keep: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
      parallel: { type: 'string', default: '1' },
      'with-qurren': { type: 'boolean', default: false },
      'with-oneline': { type: 'boolean', default: false },
      'with-oneline-all': { type: 'boolean', default: false },
      variant: { type: 'string' },
    },
  });
  if (!positionals[0]) throw new Error('run: give a task folder or a folder of tasks');
  const tasks = loadTasks(positionals[0]);
  if (!tasks.length) throw new Error(`no tasks found in ${positionals[0]}`);
  const outDir = resolve(values.out || join('results', new Date().toISOString().replace(/[:.]/g, '-')));
  const log = values.json ? () => {} : (m) => console.log(m);
  const notReady = await preflight(values.agent);
  if (notReady) throw new Error(notReady);
  log(`Qurren ${VERSION}: ${tasks.length} task(s) × ${values.trials} trial(s) with ${values.agent}${values.model ? `/${values.model}` : ''} → ${outDir}`);
  let results;
  try {
    results = await runAll({
      tasks,
      agent: values.agent,
      model: values.model,
      trials: Number(values.trials),
      outDir,
      fixture: values.fixture && resolve(values.fixture),
      maxBudgetUsd: Number(values['max-budget-usd']) || undefined,
      keep: values.keep,
      log,
      parallel: Number(values.parallel) || 1,
      variant: values.variant || (values['with-qurren'] ? 'qurren' : values['with-oneline'] ? 'oneline' : values['with-oneline-all'] ? 'oneline-all' : null),
    });
  } catch (err) {
    if (!(err instanceof AgentUnavailableError)) throw err;
    console.error(`\nStopped: ${err.message}\n${err.results.length} trial(s) saved, ${err.remaining} not run. Run the same command again later to continue.`);
    return 3;
  }
  const passes = results.filter((r) => r.ok).length;
  if (values.json) console.log(JSON.stringify(results, null, 2));
  else console.log(`\n${passes}/${results.length} runs worked. Results in ${outDir}`);
  return passes === results.length ? 0 : 1;
}

async function cmdReport(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { out: { type: 'string', default: 'site' }, 'include-fake': { type: 'boolean', default: false } },
  });
  const resultsDir = positionals[0] || 'results';
  const outDir = resolve(values.out);
  const { rows, results } = writeReport({ resultsDir, outDir, excludeAgents: values['include-fake'] ? [] : ['fake'] });
  console.log(`Leaderboard: ${rows.length} row(s) from ${results.length} run(s) → ${join(outDir, 'index.html')}`);
  return 0;
}

/**
 * For each task with a reference/ folder: reference/good must pass, and every
 * reference/bad-<category> must fail with exactly <category>. Uses the fake agent.
 */
async function cmdVerify(args) {
  const tasksDir = args[0] || 'tasks';
  const only = args.slice(1);
  const tasks = loadTasks(tasksDir).filter((t) => !only.length || only.includes(t.id));
  const outDir = mkdtempSync(join(tmpdir(), 'qurren-verify-'));
  let bad = 0;
  let total = 0;
  for (const task of tasks) {
    const refDir = join(task.dir, 'reference');
    if (!existsSync(refDir)) {
      console.log(`- ${task.id}: no reference/ folder, skipped`);
      continue;
    }
    for (const name of readdirSync(refDir).sort()) {
      const want = name === 'good' ? 'pass' : name.replace(/^bad-/, '');
      const r = await runTrial({ task, agent: 'fake', trial: name, outDir, fixture: join(refDir, name) });
      total++;
      const okay = r.category === want;
      if (!okay) bad++;
      console.log(`${okay ? '✓' : '✗'} ${task.id}/${name}: expected ${want}, got ${r.category}${okay ? '' : ` — ${r.detail}`}`);
    }
  }
  rmSync(outDir, { recursive: true, force: true });
  console.log(`\n${total - bad}/${total} reference checks behaved as expected.`);
  return bad ? 1 : 0;
}

// ---------- sharing ----------

const SHARE_TEXT = `Share anonymous corrections to build the public data on which versions AI agents get wrong?
Sent: the package, model, GitHub Action or runtime, the version written, the current one, whether it
was fixed, which agent, Qurren's version and the day. Never code, file paths, repo or project names,
private packages or team rules. All shared data is public at qurren.com/data.`;

async function askShare() {
  const { createInterface } = await import('node:readline/promises');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    let a;
    try {
      a = (await rl.question(`\n${SHARE_TEXT}\nShare? [y/N] `)).trim().toLowerCase();
    } catch {
      console.log('\nSharing stays off. Turn it on any time: qurren share on'); // Ctrl+D or Ctrl+C: same as no
      return;
    }
    const on = a === 'y' || a === 'yes';
    saveConfig({ share: on, askedAt: new Date().toISOString() });
    console.log(on ? 'Thank you. Sharing is on. Turn it off any time: qurren share off' : 'Sharing stays off. Turn it on any time: qurren share on');
  } finally {
    rl.close();
  }
}

/** Once per machine, after a normal check in a terminal: say that sharing exists. */
function shareHint() {
  if (!process.stdout.isTTY || shareState() !== null || config().hintedAt) return;
  try {
    saveConfig({ hintedAt: new Date().toISOString() });
  } catch {
    return;
  }
  console.log('\nTip: qurren stats shows what Qurren fixed for you. To add anonymous corrections to the public data on what agents get wrong: qurren share on');
}

async function cmdShare(sub) {
  if (sub === 'on' || sub === 'off') {
    saveConfig({ share: sub === 'on', askedAt: new Date().toISOString() });
    if (sub === 'on') {
      console.log('Sharing is on. Thank you. Anonymous corrections are sent at most every 10 minutes, when Qurren runs.');
      const r = await flush({ force: true });
      if (r.sent) console.log(`Sent ${r.sent} from earlier checks.`);
    } else console.log('Sharing is off. Nothing more is sent. Your local log (qurren stats) keeps working.');
    if (process.env.QURREN_SHARE) console.log(`Note: QURREN_SHARE=${process.env.QURREN_SHARE} is set and overrides this.`);
    return 0;
  }
  if (sub === 'ask') {
    // Used at the end of the one-line install. Asks once; without a terminal it never waits and keeps sharing off.
    const s = shareState();
    if (s !== null) {
      console.log(`Qurren sharing is ${s ? 'on' : 'off'} (already chosen). Change it any time: qurren share ${s ? 'off' : 'on'}`);
      return 0;
    }
    if (process.stdin.isTTY && process.stdout.isTTY) {
      await askShare();
      return 0;
    }
    console.log('No terminal to ask in, so sharing stays off. To help the open data later: npx qurren share on');
    return 0;
  }
  if (sub === 'preview') {
    const { events } = pendingShared();
    console.log(JSON.stringify({ v: 1, install: installHash(), client: VERSION, events: events.slice(0, 200) }, null, 2));
    console.log(`\n${events.length} event${events.length === 1 ? '' : 's'} waiting. This is exactly what would be sent${shareState() === true ? '' : ' if you turn sharing on'}.`);
    return 0;
  }
  if (sub === 'status') {
    const s = shareState();
    console.log(`Sharing: ${s === true ? 'on' : 'off'}${s === null ? ' (never chosen)' : ''}${process.env.QURREN_SHARE ? ` (set by QURREN_SHARE=${process.env.QURREN_SHARE})` : ''}`);
    console.log(`Shared so far: ${config().sentTotal || 0}. Waiting: ${pendingShared().events.length}.`);
    console.log(SHARE_TEXT.split('\n').slice(1).join('\n'));
    console.log('Commands: qurren share on | off | preview');
    return 0;
  }
  console.error('Use: qurren share on | off | status | preview | ask');
  return 2;
}
