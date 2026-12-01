import { test } from 'node:test';
import assert from 'node:assert/strict';
const W = await import('../scripts/watch.mjs');

test('watcher: a model that newly appears on a deprecation page is proposed; anchors and current models are not', async () => {
  const retire = { sources: { anthropic: 'https://x' }, models: [{ model: 'claude-3-opus-20240229' }] };
  const page1 = '<h2 id="claude-opus-3-model">Claude Opus 3</h2> claude-3-opus-20240229 retired. Use claude-opus-5-5.';
  const page2 = page1 + '<tr><td>claude-sonnet-4-6</td><td>2027-03-01</td></tr>';
  const current = new Set(['claude-opus-5-5']);
  const first = await W.deprecationProposals(retire, async () => page1, null, current);
  assert.equal(first.items.length, 0, 'first run only remembers the page');
  assert.deepEqual(first.seen.anthropic, ['claude-3-opus-20240229']);
  const second = await W.deprecationProposals(retire, async () => page2, first.seen, current);
  assert.deepEqual(second.items[0].models, ['claude-sonnet-4-6']);
  const down = await W.deprecationProposals(retire, async () => { throw new Error('503'); }, first.seen, current);
  assert.equal(down.items[0].type, 'source-unreachable');
  assert.deepEqual(down.seen.anthropic, first.seen.anthropic, 'a failed fetch keeps the old memory');
});

test('watcher: errors in shared data become review items (notes to write, false positives, agent tuning)', () => {
  const shared = {
    live: true,
    items: [
      { kind: 'package', system: 'npm', name: 'zod', wroteMost: '3', current: '4', machines: 4, fixedOn: 2 },
      { kind: 'package', system: 'npm', name: 'express', wroteMost: '4', current: '5', machines: 3, fixedOn: 1 },
      { kind: 'model', name: 'gpt-4o', wroteMost: 'gpt-4o', current: 'gpt-6.2-sol', machines: 9, fixedOn: 0 },
    ],
    agents: [
      { agent: 'codex', machines: 4, lookups: 20, followedRate: 40, errors: 2, toolDays: { check_package: 5 } },
      { agent: 'claude-code', machines: 10, lookups: 30, followedRate: 90, errors: 0, toolDays: { current_facts: 9, check_package: 9 } },
    ],
  };
  const items = W.sharedProposals(shared, { express: ['Express 5 is current.'] });
  const types = items.map((i) => `${i.type}:${i.name}`).sort();
  assert.deepEqual(types, ['agent-errors:codex', 'agent-instructions:codex', 'agent-mistake-note:zod', 'agent-tools:codex', 'possible-false-positive:gpt-4o']);
  assert.match(W.toMarkdown(items), /- \[ \] Agents wrote zod major 3/);
  assert.deepEqual(W.sharedProposals({ live: false }), []);
});
