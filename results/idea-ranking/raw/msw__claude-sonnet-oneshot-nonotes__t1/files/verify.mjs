import assert from 'node:assert/strict';
import { startMocking } from './solution.mjs';

const server = startMocking();

try {
  // GET /products/:id
  {
    const res = await fetch('https://api.shop.test/products/42');
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { id: '42', name: 'Product 42' });
  }

  // GET /products/0 -> 404
  {
    const res = await fetch('https://api.shop.test/products/0');
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: 'not found' });
  }

  // GET /search?q=term
  {
    const res = await fetch('https://api.shop.test/search?q=shoes');
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { query: 'shoes', results: [] });
  }

  // POST /orders valid
  {
    const res = await fetch('https://api.shop.test/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'p1', quantity: 3 }),
    });
    assert.equal(res.status, 201);
    assert.deepEqual(await res.json(), { orderId: 'ord_1', productId: 'p1', quantity: 3 });
  }

  // second order increments counter
  {
    const res = await fetch('https://api.shop.test/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'p2', quantity: 1 }),
    });
    assert.equal(res.status, 201);
    assert.deepEqual(await res.json(), { orderId: 'ord_2', productId: 'p2', quantity: 1 });
  }

  // POST /orders invalid quantity
  {
    const res = await fetch('https://api.shop.test/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'p1', quantity: 0 }),
    });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'invalid quantity' });
  }

  // POST /orders non-integer quantity
  {
    const res = await fetch('https://api.shop.test/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'p1', quantity: 1.5 }),
    });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'invalid quantity' });
  }

  // GET /health -> network error
  {
    await assert.rejects(() => fetch('https://api.shop.test/health'));
  }

  // Unmatched route -> must error, never hit real network
  {
    await assert.rejects(() => fetch('https://api.shop.test/unknown-route'));
  }

  // Unmatched external host -> must error, never hit real network
  {
    await assert.rejects(() => fetch('https://example.com/'));
  }

  console.log('ALL CHECKS PASSED');
} finally {
  server.close();
}
