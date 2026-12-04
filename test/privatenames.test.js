import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { privateNames } from '../src/privatenames.js';
import { checkProject, adviseOne } from '../src/advisor.js';

// A clean environment: no user .npmrc or pip.conf from the machine running the tests.
const home = mkdtempSync(join(tmpdir(), 'qurren-priv-home-'));
const ENV = { HOME: home, NPM_CONFIG_USERCONFIG: join(home, 'none.npmrc') };
const project = (files) => {
  const d = mkdtempSync(join(tmpdir(), 'qurren-priv-'));
  for (const [f, t] of Object.entries(files)) writeFileSync(join(d, f), t);
  return d;
};

test('public names pass when nothing private is configured', () => {
  const ok = privateNames(project({}), ENV);
  assert.equal(ok('npm', 'zod'), null);
  assert.equal(ok('npm', '@types/node'), null);
  assert.equal(ok('pypi', 'requests'), null);
});

test('a scope mapped to another registry in .npmrc stays local; other names still go to npm', () => {
  const ok = privateNames(project({ '.npmrc': '@acme:registry=https://npm.acme.internal/\n//npm.acme.internal/:_authToken=x\n' }), ENV);
  assert.match(ok('npm', '@acme/billing'), /@acme comes from a private registry \(npm\.acme\.internal\)/);
  assert.equal(ok('npm', 'zod'), null);
  assert.equal(ok('npm', '@types/node'), null);
});

test('the .npmrc of a parent folder counts (monorepo packages)', () => {
  const root = project({ '.npmrc': '@corp:registry=https://corp.jfrog.io/api/npm/npm/\n' });
  const sub = join(root, 'packages', 'app');
  mkdirSync(sub, { recursive: true });
  assert.ok(privateNames(sub, ENV)('npm', '@corp/ui'));
});

test('a scope pointing at the public registry is not private', () => {
  const ok = privateNames(project({ '.npmrc': '@oss:registry=https://registry.npmjs.org/\n' }), ENV);
  assert.equal(ok('npm', '@oss/lib'), null);
});

test('a private default registry keeps every npm name local, unless QURREN_REGISTRY points at it', () => {
  const dir = project({ '.npmrc': 'registry=https://artifactory.example.com/api/npm/npm/\n' });
  assert.match(privateNames(dir, ENV)('npm', 'left-pad'), /default npm registry is private/);
  assert.equal(privateNames(dir, { ...ENV, QURREN_REGISTRY: 'https://artifactory.example.com/api/npm/npm' })('npm', 'left-pad'), null);
});

test('.yarnrc.yml scopes and npm_config_ variables count', () => {
  const dir = project({ '.yarnrc.yml': 'nodeLinker: node-modules\nnpmScopes:\n  acme:\n    npmRegistryServer: "https://npm.acme.dev"\n' });
  assert.ok(privateNames(dir, ENV)('npm', '@acme/x'));
  assert.ok(privateNames(project({}), { ...ENV, 'npm_config_@team:registry': 'https://npm.team.dev/' })('npm', '@team/y'));
});

test('a private Python index keeps PyPI lookups local', () => {
  assert.match(privateNames(project({ 'requirements.txt': '--extra-index-url https://pypi.acme.dev/simple\nrequests>=2\n' }), ENV)('pypi', 'requests'), /private package index \(pypi\.acme\.dev\)/);
  assert.ok(privateNames(project({ 'pyproject.toml': '[[tool.uv.index]]\nname = "acme"\nurl = "https://pkgs.acme.dev/simple"\n' }), ENV)('pypi', 'acme-utils'));
  assert.ok(privateNames(project({}), { ...ENV, PIP_INDEX_URL: 'https://nexus.acme.dev/simple' })('pypi', 'x'));
  assert.equal(privateNames(project({ 'requirements.txt': '-i https://pypi.org/simple\nrequests\n' }), ENV)('pypi', 'requests'), null);
});

test('QURREN_PRIVATE lists names and scopes to never look up', () => {
  const ok = privateNames(project({}), { ...ENV, QURREN_PRIVATE: '@inhouse, secret-sdk, pypi:acme-core' });
  assert.ok(ok('npm', '@inhouse/a'));
  assert.ok(ok('npm', 'secret-sdk'));
  assert.ok(ok('pypi', 'acme-core'));
  assert.equal(ok('npm', 'zod'), null);
});

test('checkProject and check_package never send a private name (no network needed to pass)', async () => {
  const dir = project({ '.npmrc': '@acme:registry=https://npm.acme.internal/\n', 'package.json': JSON.stringify({ dependencies: { '@acme/billing': '^3.0.0' } }) });
  const saved = process.env.NPM_CONFIG_USERCONFIG;
  process.env.NPM_CONFIG_USERCONFIG = ENV.NPM_CONFIG_USERCONFIG;
  process.env.QURREN_REGISTRY = 'http://127.0.0.1:9'; // anything that reached the network would fail
  try {
    const rep = await checkProject(dir, { workflows: false });
    assert.equal(rep.checked.length, 0);
    assert.match(rep.skipped[0].reason, /not looked up: @acme comes from a private registry/);
    const one = await adviseOne('@acme/billing', 'npm', { dir });
    assert.equal(one.private, true);
    assert.match(one.advice, /was not looked up/);
  } finally {
    delete process.env.QURREN_REGISTRY;
    if (saved === undefined) delete process.env.NPM_CONFIG_USERCONFIG; else process.env.NPM_CONFIG_USERCONFIG = saved;
  }
});
