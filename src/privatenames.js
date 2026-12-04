// Which dependency names may be looked up on public registries (npm, PyPI, deps.dev, npm download counts).
// A name is kept on your machine when it comes from a registry other than the one Qurren asks:
//   npm   a scope mapped to another registry in .npmrc (project, user, or npm_config_* variables) or .yarnrc.yml;
//         with a non-public default registry, every npm name is kept local (it may be an internal package)
//   PyPI  a private index in requirements*.txt (-i / --index-url / --extra-index-url), pyproject.toml
//         ([[tool.poetry.source]], [[tool.uv.index]], [[tool.pdm.source]]), pip.conf or PIP_/UV_ index variables
//   both  QURREN_PRIVATE: a comma list of names, @scopes or pypi:names to never look up
// Point QURREN_REGISTRY (npm) or QURREN_PYPI at your own registry and lookups go there instead; names from that
// registry are then checked normally.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const PUBLIC_NPM = ['registry.npmjs.org', 'registry.yarnpkg.com'];
const PUBLIC_PYPI = ['pypi.org', 'pypi.python.org', 'files.pythonhosted.org'];

const hostOf = (u) => {
  try {
    return new URL(String(u).trim().replace(/^["']|["']$/g, '')).host.toLowerCase();
  } catch {
    return '';
  }
};
const read = (p) => {
  try {
    return readFileSync(p, 'utf8');
  } catch {
    return '';
  }
};

/** Nearest folder at or above dir that has the file, or null. */
function findUp(dir, file) {
  let d = dir;
  for (let i = 0; i < 40; i++) {
    if (existsSync(join(d, file))) return join(d, file);
    const up = dirname(d);
    if (up === d) return null;
    d = up;
  }
  return null;
}

/** { default: host|null, scopes: { '@scope': host } } from .npmrc text, .yarnrc.yml text and npm_config_* variables. */
function npmRegistries(dir, env) {
  const out = { default: null, scopes: {} };
  const home = env.HOME || homedir();
  const files = [env.NPM_CONFIG_USERCONFIG || env.npm_config_userconfig || join(home, '.npmrc'), findUp(dir, '.npmrc')].filter(Boolean);
  for (const f of files) {
    for (const raw of read(f).split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#') || line.startsWith(';')) continue;
      const m = line.match(/^(@[^:\s]+:)?registry\s*=\s*(.+)$/i);
      if (!m) continue;
      if (m[1]) out.scopes[m[1].slice(0, -1).toLowerCase()] = hostOf(m[2]);
      else out.default = hostOf(m[2]);
    }
  }
  const yarn = read(findUp(dir, '.yarnrc.yml') || '');
  if (yarn) {
    const def = yarn.match(/^npmRegistryServer:\s*(.+)$/m);
    if (def) out.default = hostOf(def[1]);
    const block = yarn.match(/^npmScopes:\s*\n((?:[ \t]+.*\n?)*)/m)?.[1] || '';
    let scope = null;
    for (const l of block.split('\n')) {
      const s = l.match(/^[ \t]{2}["']?([\w.-]+)["']?:\s*$/);
      if (s) scope = '@' + s[1].toLowerCase();
      const r = l.match(/npmRegistryServer:\s*(.+)$/);
      if (r && scope) out.scopes[scope] = hostOf(r[1]);
    }
  }
  for (const [k, v] of Object.entries(env)) {
    const m = k.match(/^npm_config_(@[^:]+):registry$/i);
    if (m) out.scopes[m[1].toLowerCase()] = hostOf(v);
    if (/^npm_config_registry$/i.test(k)) out.default = hostOf(v);
  }
  return out;
}

/** Hosts of every Python package index the project or user config names (empty: PyPI only). */
function pythonIndexes(dir, env) {
  const hosts = new Set();
  for (const k of ['PIP_INDEX_URL', 'PIP_EXTRA_INDEX_URL', 'UV_INDEX_URL', 'UV_EXTRA_INDEX_URL', 'UV_DEFAULT_INDEX', 'UV_INDEX']) {
    for (const u of String(env[k] || '').split(/[\s,]+/).filter(Boolean)) hosts.add(hostOf(u.replace(/^[\w-]+=/, '')));
  }
  let reqs = [];
  try {
    reqs = readdirSync(dir).filter((f) => /^requirements.*\.(txt|in)$/i.test(f));
  } catch {}
  for (const f of reqs) {
    for (const m of read(join(dir, f)).matchAll(/^\s*(?:-i|--index-url|--extra-index-url)[=\s]+(\S+)/gm)) hosts.add(hostOf(m[1]));
  }
  const py = read(join(dir, 'pyproject.toml'));
  for (const m of py.matchAll(/\[\[?tool\.(?:poetry\.source|uv\.index|pdm\.source)\]?\][^[]*?url\s*=\s*["']([^"']+)["']/g)) hosts.add(hostOf(m[1]));
  const home = env.HOME || homedir();
  for (const f of [join(home, '.config', 'pip', 'pip.conf'), join(home, '.pip', 'pip.conf'), env.PIP_CONFIG_FILE].filter(Boolean)) {
    for (const m of read(f).matchAll(/^\s*(?:extra-)?index-url\s*=\s*(\S+)/gm)) hosts.add(hostOf(m[1]));
  }
  hosts.delete('');
  return hosts;
}

/**
 * A function (system, name) → null when the name may be looked up publicly, or a short reason it stays local.
 * Read once per project; cheap to call for every dependency.
 */
export function privateNames(dir = process.cwd(), env = process.env) {
  const listed = new Set(String(env.QURREN_PRIVATE || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
  const npmHost = hostOf(env.QURREN_REGISTRY || 'https://registry.npmjs.org');
  const pypiHost = hostOf(env.QURREN_PYPI || 'https://pypi.org');
  const reg = npmRegistries(dir, env);
  const elsewhere = (h, lookup, pub) => h && h !== lookup && !pub.includes(h);
  const pyPrivate = [...pythonIndexes(dir, env)].filter((h) => elsewhere(h, pypiHost, PUBLIC_PYPI));
  return (system, name) => {
    const n = String(name).toLowerCase();
    if (system === 'pypi') {
      if (listed.has(`pypi:${n}`)) return 'listed in QURREN_PRIVATE';
      if (pyPrivate.length) return `the project uses a private package index (${pyPrivate[0]})`;
      return null;
    }
    const scope = n.startsWith('@') ? n.split('/')[0] : null;
    if (listed.has(n) || (scope && listed.has(scope))) return 'listed in QURREN_PRIVATE';
    if (scope && reg.scopes[scope] !== undefined) return elsewhere(reg.scopes[scope], npmHost, PUBLIC_NPM) ? `${scope} comes from a private registry (${reg.scopes[scope]})` : null;
    if (elsewhere(reg.default, npmHost, PUBLIC_NPM)) return `the default npm registry is private (${reg.default})`;
    return null;
  };
}
