// Qurren as an MCP server over stdio (newline-delimited JSON-RPC), no dependencies.
// Tools: current_facts, check_package, check_project, check_request.

import './env.js';
import { createInterface } from 'node:readline';
import { adviseOne, checkProject, formatProjectReport, parseTarget } from './advisor.js';
import { currentFacts, formatFacts } from './livefacts.js';
import { checkRequest } from './requests.js';
import { VERSION } from './runner.js';
import { hostedCheck, hostedFacts, hostedOr, hostedPackage, hostedRequest, teamKey } from './team.js';
import { detectAgent, flush, record, recordCheck } from './usage.js';

let AGENT = null; // set from the MCP client's name at initialize
// Team mode in Claude Code: this session may be one of the ROI holdout's sessions (src/runs.js).
let HOLDOUT = false;
const CHECK_REQUEST = () => !/^(off|0|false|no)$/i.test(process.env.QURREN_CHECK_REQUEST || '');

const INSTRUCTIONS =
  'Before adding or upgrading a dependency (npm or Python), call check_package with its name and install the version it reports ' +
  '(npm install <name>@latest). Never write a dependency version from memory: agents often install majors that are years old. ' +
  'Before writing AI model names, GitHub Actions versions, Node/Python versions or Docker base images, call current_facts and use exactly what it returns. ' +
  'Before saying you are done, call check_project to catch anything outdated.' +
  (CHECK_REQUEST() ? ' Before running code that calls an LLM API, pass its request body to check_request.' : '');

const CHECK_REQUEST_TOOL = {
  name: 'check_request',
  description: 'Check a Claude or OpenAI API request body offline (no key): accepted, or the exact error the API would return, plus cost.',
  inputSchema: { type: 'object', properties: { body: { type: 'object' }, provider: { type: 'string', enum: ['anthropic', 'openai'] } }, required: ['body'] },
};

const TOOLS = [
  {
    name: 'current_facts',
    description: 'Today\'s values that agents usually get wrong from memory: the newest AI model names, current GitHub Actions versions, Node.js/Python LTS versions and matching Docker images. Call before writing any of these.',
    inputSchema: { type: 'object', properties: { topic: { type: 'string', enum: ['all', 'models', 'github-actions', 'runtimes'], description: 'Default all' }, detail: { type: 'string', enum: ['short', 'full'], description: 'Default short: only the AI providers and actions this project uses. full: every provider, action and retirement.' } } },
  },
  {
    name: 'check_package',
    description: 'Get the current version of an npm or Python package, the exact install command, and the mistakes coding agents commonly make with it. Call before adding or upgrading any dependency.',
    inputSchema: { type: 'object', properties: { name: { type: 'string', description: 'Package name, e.g. "zod", "@supabase/supabase-js", or "pypi:pydantic"' }, ecosystem: { type: 'string', enum: ['npm', 'pypi'], description: 'Default npm' } }, required: ['name'] },
  },
  {
    name: 'check_project',
    description: "Check a project's package.json, requirements.txt and pyproject.toml for dependencies on an outdated major version. Call before finishing a task that touched dependencies.",
    inputSchema: { type: 'object', properties: { path: { type: 'string', description: 'Project folder (default: the current folder)' } } },
  },
];

const notSentNote = (rep) => (rep?.notSent?.length ? `\n(${rep.notSent.length} file${rep.notSent.length === 1 ? ' was' : 's were'} not checked: over the Qurren API's size limits.)` : '');

async function callTool(name, args = {}) {
  if (name === 'check_package') {
    const names = String(args.name || '').split(/[\s,]+/).filter(Boolean);
    if (!names.length) return { isError: true, text: 'Give a package name.' };
    const one = (n) => {
      const [system, pkg] = parseTarget(n, args.ecosystem === 'pypi' ? 'pypi' : 'npm');
      return hostedOr((key) => hostedPackage(key, pkg, system), () => adviseOne(pkg, system));
    };
    const out = await Promise.all(names.map(one));
    for (const o of out) if (o.exists) record('lookup', { kind: 'package', system: o.system || 'npm', name: o.package, current: String(o.latestMajor ?? ''), tool: 'mcp', agent: AGENT || detectAgent() });
    flush().catch(() => {});
    return { text: out.map((o) => o.advice).join('\n\n') };
  }
  if (name === 'current_facts') {
    record('facts', { topic: args.topic || 'all', tool: 'mcp', agent: AGENT || detectAgent() });
    const topic = args.topic || 'all';
    const f = await hostedOr((key) => hostedFacts(key, topic), () => currentFacts(topic));
    return { text: formatFacts(f, { full: args.detail === 'full' }) };
  }
  if (name === 'check_project') {
    const dir = args.path || process.cwd();
    const rep = await hostedOr((key) => hostedCheck(key, dir), () => checkProject(dir));
    const { fixed } = recordCheck(dir, rep, { tool: 'mcp', agent: AGENT || detectAgent() });
    flush().catch(() => {});
    const thanks = fixed.length ? `\n\n(${fixed.length} outdated value${fixed.length === 1 ? '' : 's'} from the last check ${fixed.length === 1 ? 'is' : 'are'} fixed now.)` : '';
    return { text: formatProjectReport(rep) + notSentNote(rep) + thanks, isError: false };
  }
  if (name === 'check_request' && CHECK_REQUEST()) {
    const r = await hostedOr((key) => hostedRequest(key, args.body, { provider: args.provider }), () => checkRequest(args.body, { provider: args.provider }));
    record('call', { kind: 'request', name: r.model || '', accepted: r.accepted, tool: 'mcp', agent: AGENT || detectAgent() });
    return { text: r.text };
  }
  return { isError: true, text: `Unknown tool ${name}` };
}

/** session: options for finding the Claude Code session in team mode (tests pass env and parents). */
export function startMcpServer({ input = process.stdin, output = process.stdout, session = {} } = {}) {
  HOLDOUT = false;
  const send = (msg) => output.write(JSON.stringify(msg) + '\n');
  const rl = createInterface({ input });
  rl.on('line', async (line) => {
    if (!line.trim()) return;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    }
    const { id, method, params } = msg;
    if (id === undefined) return; // notification
    try {
      if (method === 'initialize') {
        AGENT = detectAgent(params?.clientInfo?.name);
        // Team mode in Claude Code: is this session in the ROI holdout? Asked once; unknown means Qurren stays on.
        if (AGENT === 'claude-code' && teamKey()) {
          try {
            HOLDOUT = (await (await import('./runs.js')).mcpSession(session))?.use_qurren === false;
          } catch {
            HOLDOUT = false;
          }
        }
        return send({ jsonrpc: '2.0', id, result: {
          protocolVersion: params?.protocolVersion || '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'qurren', version: VERSION },
          instructions: HOLDOUT ? (await import('./runs.js')).HOLDOUT_NOTE : INSTRUCTIONS,
        } });
      }
      if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
      if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: HOLDOUT ? [] : CHECK_REQUEST() ? [...TOOLS, CHECK_REQUEST_TOOL] : TOOLS } });
      if (method === 'tools/call' && HOLDOUT) {
        return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: (await import('./runs.js')).HOLDOUT_NOTE }], isError: true } });
      }
      if (method === 'tools/call') {
        let r;
        const agent = AGENT || detectAgent();
        record('call', { kind: 'tool', name: params?.name, tool: 'mcp', agent });
        try {
          r = await callTool(params?.name, params?.arguments);
        } catch (err) {
          record('error', { kind: 'tool', name: params?.name, tool: 'mcp', agent });
          r = { isError: true, text: `Qurren could not check this right now: ${err.message}` };
        }
        return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: r.text }], isError: !!r.isError } });
      }
      send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
    } catch (err) {
      send({ jsonrpc: '2.0', id, error: { code: -32603, message: err.message } });
    }
  });
  return rl;
}
