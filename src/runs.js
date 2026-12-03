// Run reports and the ROI holdout ("Measure my ROI" in the team dashboard), for Claude Code in team mode.
//
//   SessionStart  POST /v1/runs/start: the API says whether this session uses Qurren (a random 5% don't,
//                 when the organisation measures its ROI) and gives a run_id. Kept per session in
//                 ~/.qurren/sessions/<session_id>.json.
//   MCP server    in a holdout session it lists no tools and answers "not used in this session".
//   Stop          a holdout session is never blocked or checked. With a run_id, the session's numbers so far
//                 are read from the transcript (local only).
//   SessionEnd    POST /v1/runs with that run_id: model, tokens in/out, active time, outcome "unknown",
//                 used_qurren. Sessions whose end was missed are sent at the next session start or end.
//
// Numbers only: never prompts, code or content. Runs are reported only when the organisation turned on
// "Measure my ROI" (the API then issues a run_id). Every call has a 3 s limit and every error is swallowed:
// this must never break the agent's turn. Without a key nothing here runs.

import './env.js';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { apiCall, teamKey } from './team.js';
import { qurrenHome } from './usage.js';

const TIMEOUT = 3000;
const STALE_MS = 60 * 60 * 1000; // a session quiet for an hour whose end was missed: report it
const KEEP_MS = 7 * 864e5;
const SID = /^[A-Za-z0-9_-]{1,100}$/;
// Exactly what POST /v1/runs accepts (oneshot-api lib/runs.ts validateRun); it refuses any other field.
export const RUN_FIELDS = ['run_id', 'model', 'tokens_in', 'tokens_out', 'cost_usd', 'duration_ms', 'outcome', 'used_qurren', 'label'];
const MODEL = /^[A-Za-z0-9][\w.:/@-]{0,99}$/;

export const HOLDOUT_NOTE =
  "Qurren is paused for this session: it's one of the 5% of tasks your organisation keeps without Qurren to measure its ROI (dashboard → Value). Work as you would without it.";

const dir = () => join(qurrenHome(), 'sessions');
const fileOf = (sid) => join(dir(), `${sid}.json`);

export function readSession(sid) {
  if (!SID.test(String(sid || ''))) return null;
  try {
    return JSON.parse(readFileSync(fileOf(sid), 'utf8'));
  } catch {
    return null;
  }
}

function writeSession(sid, s) {
  const tmp = `${fileOf(sid)}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(s) + '\n', { mode: 0o600 });
  renameSync(tmp, fileOf(sid));
}

/** This session's arm, asking the API once per session (hook and MCP server share the answer). */
export async function ensureRun(sid, { pid = process.env.CLAUDE_PID } = {}) {
  if (!SID.test(String(sid || ''))) return null;
  const have = readSession(sid);
  if (have) return have;
  const t = teamKey();
  if (!t) return null;
  let r;
  try {
    r = await apiCall('POST', '/v1/runs/start', { key: t.key, timeoutMs: TIMEOUT });
  } catch {
    return null; // can't ask: Qurren stays on, nothing is reported
  }
  const s = { run_id: typeof r.run_id === 'string' ? r.run_id : null, use_qurren: r.use_qurren !== false, measuring: Boolean(r.measuring), pid: pid ? Number(pid) : null, started_at: new Date().toISOString() };
  try {
    mkdirSync(dir(), { recursive: true, mode: 0o700 });
    writeFileSync(fileOf(sid), JSON.stringify(s) + '\n', { flag: 'wx', mode: 0o600 }); // first writer wins
    return s;
  } catch {
    return readSession(sid) || s;
  }
}

/** Is this session one where Qurren stays out? Only in team mode; reads a local file. */
export function isHoldout(sid) {
  if (!teamKey()) return false;
  return readSession(sid)?.use_qurren === false;
}

// ---------- the MCP server's session ----------

/** Process IDs above this one (parent, grandparent…), to find the Claude Code process that started us. */
export function ancestors(pid = process.pid, max = 12) {
  if (process.platform === 'win32') return [];
  const out = [];
  let p = pid;
  for (let i = 0; i < max; i++) {
    let parent;
    try {
      parent = Number(execFileSync('ps', ['-o', 'ppid=', '-p', String(p)], { encoding: 'utf8', timeout: 1000 }).trim());
    } catch {
      break;
    }
    if (!parent || parent <= 1 || out.includes(parent)) break;
    out.push(parent);
    p = parent;
  }
  return out;
}

/**
 * The arm of the Claude Code session that started this MCP server. Claude Code may pass its session ID
 * (CLAUDE_CODE_SESSION_ID); otherwise the SessionStart hook's record carries Claude Code's PID, which is
 * one of this process's ancestors. Waits up to waitMs for the hook. null: unknown, so Qurren stays on.
 */
export async function mcpSession({ env = process.env, waitMs = TIMEOUT, parents } = {}) {
  if (!teamKey()) return null;
  const sid = env.CLAUDE_CODE_SESSION_ID;
  if (sid && SID.test(sid)) return ensureRun(sid);
  const pids = new Set(parents || ancestors());
  if (!pids.size) return null;
  const until = Date.now() + waitMs;
  for (;;) {
    let best = null;
    try {
      for (const f of readdirSync(dir())) {
        if (!f.endsWith('.json')) continue;
        const s = readSession(f.slice(0, -5));
        if (s?.pid && pids.has(s.pid) && (!best || s.started_at > best.started_at)) best = s;
      }
    } catch {
      /* no sessions yet */
    }
    if (best || Date.now() >= until) return best;
    await new Promise((r) => setTimeout(r, 200));
  }
}

// ---------- numbers from the transcript ----------

/**
 * Model, tokens and active time of a Claude Code session, from its transcript (JSONL). Each API message is
 * counted once (streamed messages repeat their usage). Time counts from each prompt to the last entry before
 * the next one, so idle time between prompts doesn't count.
 */
export function transcriptStats(path) {
  let text;
  try {
    if (!path || statSync(path).size > 200 * 1024 * 1024) return null;
    text = readFileSync(path, 'utf8');
  } catch {
    return null;
  }
  const msgs = new Map();
  let duration = 0;
  let start = null;
  let last = null;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let e;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    const ts = Date.parse(e.timestamp || '');
    const content = e.message?.content;
    const prompt = e.type === 'user' && !e.isSidechain && !e.isMeta && (typeof content === 'string' || (Array.isArray(content) && !content.some((c) => c?.type === 'tool_result')));
    if (prompt && Number.isFinite(ts)) {
      if (start != null && last != null) duration += Math.max(0, last - start);
      start = ts;
      last = ts;
    } else if (Number.isFinite(ts) && start != null && (e.type === 'user' || e.type === 'assistant')) last = Math.max(last, ts);
    if (e.type === 'assistant' && e.message?.usage) {
      const u = e.message.usage;
      const id = e.message.id || `${msgs.size}`;
      const tin = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
      const prev = msgs.get(id);
      msgs.set(id, { model: e.message.model, tin: Math.max(tin, prev?.tin || 0), tout: Math.max(u.output_tokens || 0, prev?.tout || 0) });
    }
  }
  if (start != null && last != null) duration += Math.max(0, last - start);
  if (!msgs.size) return null;
  const byModel = {};
  let tin = 0;
  let tout = 0;
  for (const m of msgs.values()) {
    tin += m.tin;
    tout += m.tout;
    if (m.model && m.model !== '<synthetic>') byModel[m.model] = (byModel[m.model] || 0) + m.tout + 1;
  }
  const model = Object.entries(byModel).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const int = (n, max) => Math.min(max, Math.max(0, Math.round(n)));
  return { model: model && MODEL.test(model) ? model : null, tokens_in: int(tin, 1e9), tokens_out: int(tout, 1e9), duration_ms: int(duration, 86_400_000) };
}

/** The run report, only the fields the API accepts. */
export function runReport(s) {
  const st = s.stats || {};
  const r = {
    run_id: s.run_id,
    ...(st.model && MODEL.test(st.model) ? { model: st.model } : {}),
    tokens_in: st.tokens_in || 0,
    tokens_out: st.tokens_out || 0,
    duration_ms: st.duration_ms || 0,
    outcome: 'unknown', // nothing in a Claude Code session says reliably whether the task worked
    used_qurren: s.use_qurren !== false,
  };
  for (const k of Object.keys(r)) if (!RUN_FIELDS.includes(k)) delete r[k];
  return r;
}

/** Stop: keep this session's numbers so far (local). Never throws. */
export function noteStop(input) {
  try {
    const sid = input?.session_id;
    const s = readSession(sid);
    if (!s?.run_id || s.reported_at) return;
    const stats = transcriptStats(input.transcript_path);
    writeSession(sid, { ...s, ...(stats ? { stats } : {}), last_at: new Date().toISOString() });
  } catch {
    /* fine */
  }
}

/** Send reports: this session (when it ended) and any earlier session whose end was missed. Never throws. */
export async function sendReports({ ended = null, now = Date.now() } = {}) {
  const t = teamKey();
  if (!t) return { sent: 0 };
  const due = [];
  try {
    for (const f of readdirSync(dir())) {
      if (!f.endsWith('.json')) continue;
      const sid = f.slice(0, -5);
      const s = readSession(sid);
      const age = now - Date.parse(s?.last_at || s?.started_at || 0);
      if (!s || age > KEEP_MS) {
        try {
          unlinkSync(fileOf(sid)); // old or unreadable: done with it
        } catch {
          /* fine */
        }
        continue;
      }
      if (!s.run_id || s.reported_at || !s.stats) continue;
      if (sid === ended || age > STALE_MS) due.push([sid, s]);
    }
  } catch {
    return { sent: 0 };
  }
  if (!due.length) return { sent: 0 };
  const batch = due.slice(0, 100);
  try {
    await apiCall('POST', '/v1/runs', { key: t.key, body: { runs: batch.map(([, s]) => runReport(s)) }, timeoutMs: TIMEOUT });
  } catch (err) {
    // A report the API refuses (bad_run) would be refused again: stop retrying it.
    if (err?.status === 400) for (const [sid, s] of batch) safeWrite(sid, { ...s, reported_at: new Date().toISOString(), refused: err.code });
    return { sent: 0, error: err?.message };
  }
  for (const [sid, s] of batch) safeWrite(sid, { ...s, reported_at: new Date().toISOString() });
  return { sent: batch.length };
}

function safeWrite(sid, s) {
  try {
    writeSession(sid, s);
  } catch {
    /* fine */
  }
}

/** SessionEnd: final numbers, then the report. Never throws. */
export async function endSession(input) {
  try {
    const sid = input?.session_id;
    const s = readSession(sid);
    if (s?.run_id && !s.reported_at) {
      const stats = transcriptStats(input.transcript_path);
      writeSession(sid, { ...s, ...(stats ? { stats } : {}), last_at: new Date().toISOString() });
    }
    return await sendReports({ ended: sid });
  } catch {
    return { sent: 0 };
  }
}
