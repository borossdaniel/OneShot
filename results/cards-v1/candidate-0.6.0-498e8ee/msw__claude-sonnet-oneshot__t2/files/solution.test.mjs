import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startMocking } from './solution.mjs';

let server;

test.before(() => {
  server = startMocking();
});

test.after(() => {
  server.close();
});

test('GET /products/:id returns the product', async () => {
  const res = await fetch('https://api.shop.test/products/42');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { id: '42', name: 'Product 42' });
});

test('GET /products/0 returns 404', async () => {
  const res = await fetch('https://api.shop.test/products/0');
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'not found' });
});

test('GET /search returns empty results', async () => {
  const res = await fetch('https://api.shop.test/search?q=shoes');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { query: 'shoes', results: [] });
});

test('POST /orders creates an order and increments the order id', async () => {
  const res1 = await fetch('https://api.shop.test/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: '7', quantity: 2 }),
  });
  assert.equal(res1.status, 201);
  assert.deepEqual(await res1.json(), { orderId: 'ord_1', productId: '7', quantity: 2 });

  const res2 = await fetch('https://api.shop.test/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: '8', quantity: 1 }),
  });
  assert.equal(res2.status, 201);
  assert.deepEqual(await res2.json(), { orderId: 'ord_2', productId: '8', quantity: 1 });
});

test('POST /orders rejects a non-positive-integer quantity', async () => {
  const res = await fetch('https://api.shop.test/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: '7', quantity: 0 }),
  });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'invalid quantity' });
});

test('GET /health fails with a network error', async () => {
  await assert.rejects(fetch('https://api.shop.test/health'));
});

test('an unhandled route fails instead of hitting the real network', async () => {
  await assert.rejects(fetch('https://api.shop.test/unknown-route'));
});
