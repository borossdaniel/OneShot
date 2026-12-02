import { startMocking } from './solution.mjs';

function assert(cond, msg) {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  console.log(`OK: ${msg}`);
}

const server = startMocking();

try {
  // 1. GET /products/:id
  const p1 = await fetch('https://api.shop.test/products/42');
  assert(p1.status === 200, 'product 42 status 200');
  const p1Body = await p1.json();
  assert(p1Body.id === '42' && p1Body.name === 'Product 42', 'product 42 body');

  const p0 = await fetch('https://api.shop.test/products/0');
  assert(p0.status === 404, 'product 0 status 404');
  const p0Body = await p0.json();
  assert(p0Body.error === 'not found', 'product 0 body');

  // 2. GET /search
  const s1 = await fetch('https://api.shop.test/search?q=shoes');
  assert(s1.status === 200, 'search status 200');
  const s1Body = await s1.json();
  assert(s1Body.query === 'shoes' && Array.isArray(s1Body.results) && s1Body.results.length === 0, 'search body');

  // 3. POST /orders - valid
  const o1 = await fetch('https://api.shop.test/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: '42', quantity: 3 }),
  });
  assert(o1.status === 201, 'order 1 status 201');
  const o1Body = await o1.json();
  assert(o1Body.orderId === 'ord_1' && o1Body.productId === '42' && o1Body.quantity === 3, 'order 1 body');

  const o2 = await fetch('https://api.shop.test/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: '7', quantity: 1 }),
  });
  const o2Body = await o2.json();
  assert(o2Body.orderId === 'ord_2', 'order counter increments');

  // 3b. POST /orders - invalid quantity
  const o3 = await fetch('https://api.shop.test/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: '7', quantity: 0 }),
  });
  assert(o3.status === 400, 'invalid quantity status 400');
  const o3Body = await o3.json();
  assert(o3Body.error === 'invalid quantity', 'invalid quantity body');

  const o4 = await fetch('https://api.shop.test/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: '7', quantity: -5 }),
  });
  assert(o4.status === 400, 'negative quantity status 400');

  const o5 = await fetch('https://api.shop.test/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: '7', quantity: 1.5 }),
  });
  assert(o5.status === 400, 'non-integer quantity status 400');

  // 4. GET /health - network error
  let healthFailed = false;
  try {
    await fetch('https://api.shop.test/health');
  } catch {
    healthFailed = true;
  }
  assert(healthFailed, 'health request throws network error');

  // 5. Unhandled route must fail, never hit real network
  let unhandledFailed = false;
  try {
    await fetch('https://api.shop.test/unmocked-route');
  } catch {
    unhandledFailed = true;
  }
  assert(unhandledFailed, 'unhandled route throws error');

  console.log('\nAll checks passed.');
} finally {
  server.close();
}
