import assert from 'node:assert/strict';
import { startMocking } from './solution.mjs';

const server = startMocking();

try {
  // 1. GET /products/:id
  const p1 = await fetch('https://api.shop.test/products/42');
  assert.equal(p1.status, 200);
  assert.deepEqual(await p1.json(), { id: '42', name: 'Product 42' });

  const p0 = await fetch('https://api.shop.test/products/0');
  assert.equal(p0.status, 404);
  assert.deepEqual(await p0.json(), { error: 'not found' });

  // 2. GET /search
  const s1 = await fetch('https://api.shop.test/search?q=shoes');
  assert.equal(s1.status, 200);
  assert.deepEqual(await s1.json(), { query: 'shoes', results: [] });

  // 3. POST /orders
  const o1 = await fetch('https://api.shop.test/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: 'abc', quantity: 2 }),
  });
  assert.equal(o1.status, 201);
  assert.deepEqual(await o1.json(), { orderId: 'ord_1', productId: 'abc', quantity: 2 });

  const o2 = await fetch('https://api.shop.test/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: 'abc', quantity: 3 }),
  });
  assert.equal(o2.status, 201);
  assert.deepEqual(await o2.json(), { orderId: 'ord_2', productId: 'abc', quantity: 3 });

  const oBad = await fetch('https://api.shop.test/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: 'abc', quantity: -1 }),
  });
  assert.equal(oBad.status, 400);
  assert.deepEqual(await oBad.json(), { error: 'invalid quantity' });

  const oBad2 = await fetch('https://api.shop.test/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: 'abc', quantity: 1.5 }),
  });
  assert.equal(oBad2.status, 400);

  // 4. GET /health -> network error
  let healthFailed = false;
  try {
    await fetch('https://api.shop.test/health');
  } catch {
    healthFailed = true;
  }
  assert.equal(healthFailed, true);

  // Unhandled request -> must error, never hit real network
  let unhandledFailed = false;
  try {
    await fetch('https://api.shop.test/unknown-route');
  } catch {
    unhandledFailed = true;
  }
  assert.equal(unhandledFailed, true);

  console.log('ALL CHECKS PASSED');
} finally {
  server.close();
}
