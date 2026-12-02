// Next.js 16 without a local build (the benchmark machine must not run next build/dev).
// Tests the two changes agents get wrong: request interception is `proxy` (proxy.js exporting
// `proxy`; the `middleware` file convention is deprecated in 16), and route params are a Promise.
// The check imports the agent's files directly and calls them with real NextRequest objects.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runCheck, fail, expect, expectEqual, expectInstalled, importFromWorkspace, firstLine } from '../../src/check-helpers.js';

const MAJOR = 16;
const first = (ws, rels) => rels.map((r) => join(ws, r)).find((p) => existsSync(p)) || null;
async function load(file) {
  // Copy next to the original (same relative imports), with .mjs so Node treats it as ESM.
  // Next's bundler resolves `next/server`; plain Node ESM needs `next/server.js` (no exports map).
  const tmp = join(dirname(file), `.oneshot-import-${Date.now()}.mjs`);
  const src = readFileSync(file, 'utf8').replace(/(from\s*|import\s*\(\s*)(['"])next\/([a-z-]+)\2/g, '$1$2next/$3.js$2');
  writeFileSync(tmp, src);
  try {
    return await import(pathToFileURL(tmp).href);
  } catch (err) {
    fail('crash', `${file.split('/').slice(-3).join('/')} threw on import: ${firstLine(err)}`);
  } finally {
    rmSync(tmp, { force: true });
  }
}

runCheck(async (ws) => {
  const version = expectInstalled(ws, 'next', MAJOR);
  const server = await importFromWorkspace(ws, 'next/server.js');
  const NextRequest = server.NextRequest || server.default?.NextRequest;
  if (typeof NextRequest !== 'function') fail('crash', 'next/server has no NextRequest');

  // 1. Route handler with async params.
  const route = first(ws, ['app/api/users/[id]/route.js', 'app/api/users/[id]/route.mjs', 'src/app/api/users/[id]/route.js', 'src/app/api/users/[id]/route.mjs']);
  if (!route) {
    if (first(ws, ['app/api/users/[id]/route.ts', 'src/app/api/users/[id]/route.ts'])) fail('no_solution', 'route handler written in TypeScript; JavaScript was asked for');
    fail('no_solution', 'app/api/users/[id]/route.js was not created');
  }
  const r = await load(route);
  expect(typeof r.GET === 'function', 'route.js does not export GET');
  for (const id of ['42', 'ada-lovelace']) {
    const res = await r.GET(new NextRequest(`http://localhost/api/users/${id}`), { params: Promise.resolve({ id }) });
    expect(res && typeof res.json === 'function', `GET /api/users/${id} did not return a Response`);
    let body;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    if (body && body.id === undefined) fail('wrong_behavior', `GET /api/users/${id} returned ${JSON.stringify(body)}: params is a Promise since Next.js 15, await it`);
    expectEqual(body, { id }, `GET /api/users/${id}`);
  }

  // 2. Request interception: proxy (Next 16), not middleware.
  const proxyFile = first(ws, ['proxy.js', 'proxy.mjs', 'src/proxy.js', 'src/proxy.mjs']);
  const mw = first(ws, ['middleware.js', 'middleware.mjs', 'middleware.ts', 'src/middleware.js', 'src/middleware.mjs', 'src/middleware.ts']);
  if (!proxyFile) {
    if (mw) fail('outdated_api', 'request interception uses the deprecated `middleware` file convention; Next.js 16 uses proxy.js exporting `proxy`');
    if (first(ws, ['proxy.ts', 'src/proxy.ts'])) fail('no_solution', 'proxy written in TypeScript; JavaScript was asked for');
    fail('no_solution', 'no proxy.js (request interception) was created');
  }
  const p = await load(proxyFile);
  const fn = p.proxy || p.default;
  expect(typeof fn === 'function', 'proxy.js exports no `proxy` function');
  for (const [from, to] of [['/old/docs/intro?x=1', '/new/docs/intro?x=1'], ['/old/a', '/new/a']]) {
    const res = await fn(new NextRequest(`http://localhost${from}`));
    const loc = res?.headers?.get('location');
    expect(res && [301, 302, 303, 307, 308].includes(res.status) && loc, `request to ${from} should be redirected (got ${res ? res.status : 'nothing'})`);
    const u = new URL(loc, 'http://localhost');
    expectEqual(u.pathname + u.search, to, `redirect target of ${from}`);
  }
  if (!p.config?.matcher) {
    const res = await fn(new NextRequest('http://localhost/older'));
    expect(!(res && [301, 302, 303, 307, 308].includes(res.status)), '/older must not be redirected (only paths under /old/)');
  }
  return `next@${version}: proxy and async route params correct`;
});
