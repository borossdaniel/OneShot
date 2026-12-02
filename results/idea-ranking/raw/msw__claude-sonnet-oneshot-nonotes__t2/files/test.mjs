import assert from 'node:assert/strict';
import { startMocking } from './solution.mjs';

const server = startMocking();

try {
  // 1. GET /products/:id
  let res = await fetch('https://api.shop.test/products/42');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { id: '42', name: 'Product 42' });

  res = await fetch('https://api.shop.test/products/0');
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'not found' });

  // 2. GET /search
  res = await fetch('https://api.shop.test/search?q=shoes');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { query: 'shoes', results: [] });

  // 3. POST /orders
  res = await fetch('https://api.shop.test/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: 'abc', quantity: 2 }),
  });
  assert.equal(res.status, 201);
  assert.deepEqual(await res.json(), { orderId: 'ord_1', productId: 'abc', quantity: 2 });

  res = await fetch('https://api.shop.test/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: 'abc', quantity: 1 }),
  });
  assert.equal(res.status, 201);
  assert.deepEqual(await res.json(), { orderId: 'ord_2', productId: 'abc', quantity: 1 });

  res = await fetch('https://api.shop.test/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: 'abc', quantity: 0 }),
  });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'invalid quantity' });

  res = await fetch('https://api.shop.test/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: 'abc', quantity: 1.5 }),
  });
  assert.equal(res.status, 400);

  // 4. GET /health -> network error
  let threw = false;
  try {
    await fetch('https://api.shop.test/health');
  } catch (err) {
    threw = true;
  }
  assert.equal(threw, true, 'expected /health to throw a network error');

  // Unmatched route on mocked host must error, not hit network
  threw = false;
  try {
    await fetch('https://api.shop.test/unknown-route');
  } catch (err) {
    threw = true;
  }
  assert.equal(threw, true, 'expected unmatched route to throw');

  // Unmatched external host must error, not hit real network
  threw = false;
  try {
    await fetch('https://example.com/totally-unrelated');
  } catch (err) {
    threw = true;
  }
  assert.equal(threw, true, 'expected unmocked external host to throw, not hit network');

  console.log('ALL TESTS PASSED');
} finally {
  server.close();
}
