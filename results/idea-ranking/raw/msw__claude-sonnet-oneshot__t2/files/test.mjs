import assert from 'node:assert/strict';
import { startMocking } from './solution.mjs';

const server = startMocking();

async function main() {
  // 1. GET /products/:id
  {
    const res = await fetch('https://api.shop.test/products/42');
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { id: '42', name: 'Product 42' });
  }
  {
    const res = await fetch('https://api.shop.test/products/0');
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: 'not found' });
  }

  // 2. GET /search
  {
    const res = await fetch('https://api.shop.test/search?q=shoes');
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { query: 'shoes', results: [] });
  }

  // 3. POST /orders
  {
    const res = await fetch('https://api.shop.test/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'abc', quantity: 2 }),
    });
    assert.equal(res.status, 201);
    assert.deepEqual(await res.json(), { orderId: 'ord_1', productId: 'abc', quantity: 2 });
  }
  {
    const res = await fetch('https://api.shop.test/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'abc', quantity: 3 }),
    });
    assert.equal(res.status, 201);
    assert.deepEqual(await res.json(), { orderId: 'ord_2', productId: 'abc', quantity: 3 });
  }
  {
    const res = await fetch('https://api.shop.test/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'abc', quantity: 0 }),
    });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'invalid quantity' });
  }
  {
    const res = await fetch('https://api.shop.test/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'abc', quantity: 1.5 }),
    });
    assert.equal(res.status, 400);
  }
  {
    const res = await fetch('https://api.shop.test/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'abc', quantity: -1 }),
    });
    assert.equal(res.status, 400);
  }

  // 4. GET /health -> network error
  {
    await assert.rejects(() => fetch('https://api.shop.test/health'));
  }

  // 5. Unmatched route must error, never hit real network
  {
    await assert.rejects(() => fetch('https://api.shop.test/unmatched-route'));
  }
  {
    await assert.rejects(() => fetch('https://example.com/'));
  }

  console.log('All tests passed.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => {
    server.close();
  });
