import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.ONESHOT_FACTS_URL = 'off';
process.env.ONESHOT_LOG = 'off';

// The hosted API imports these by package name; they must stay in package.json "exports".
test('public module exports resolve by package name', async () => {
  const advisor = await import('oneshot-agent/advisor');
  for (const f of ['adviseOne', 'checkProject', 'parseTarget']) assert.equal(typeof advisor[f], 'function', f);
  const livefacts = await import('oneshot-agent/livefacts');
  for (const f of ['loadHosted', 'models', 'runtimes', 'actions', 'retirements', 'currentFacts']) assert.equal(typeof livefacts[f], 'function', f);
  const cards = await import('oneshot-agent/cards');
  assert.ok(cards.cardOf('msw')?.lines.length);
  const requests = await import('oneshot-agent/requests');
  assert.equal(typeof requests.checkRequest, 'function');
  assert.equal(typeof (await import('oneshot-agent/repohealth')).releaseVersionFacts, 'function');
  const pkg = (await import('oneshot-agent/package.json', { with: { type: 'json' } })).default;
  assert.equal(pkg.name, 'oneshot-agent');
});
