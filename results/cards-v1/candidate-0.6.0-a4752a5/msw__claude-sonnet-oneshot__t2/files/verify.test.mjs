import { test } from 'node:test'
import assert from 'node:assert/strict'
import { startMocking } from './solution.mjs'

test('mocked shop API', async (t) => {
  const server = startMocking()
  t.after(() => server.close())

  await t.test('GET /products/:id returns product', async () => {
    const res = await fetch('https://api.shop.test/products/42')
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { id: '42', name: 'Product 42' })
  })

  await t.test('GET /products/0 returns 404', async () => {
    const res = await fetch('https://api.shop.test/products/0')
    assert.equal(res.status, 404)
    assert.deepEqual(await res.json(), { error: 'not found' })
  })

  await t.test('GET /search returns query and empty results', async () => {
    const res = await fetch('https://api.shop.test/search?q=shoes')
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { query: 'shoes', results: [] })
  })

  await t.test('POST /orders creates an order, incrementing id', async () => {
    const res1 = await fetch('https://api.shop.test/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'abc', quantity: 2 }),
    })
    assert.equal(res1.status, 201)
    assert.deepEqual(await res1.json(), { orderId: 'ord_1', productId: 'abc', quantity: 2 })

    const res2 = await fetch('https://api.shop.test/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'xyz', quantity: 1 }),
    })
    assert.equal(res2.status, 201)
    assert.deepEqual(await res2.json(), { orderId: 'ord_2', productId: 'xyz', quantity: 1 })
  })

  await t.test('POST /orders rejects invalid quantity', async () => {
    const res = await fetch('https://api.shop.test/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'abc', quantity: 0 }),
    })
    assert.equal(res.status, 400)
    assert.deepEqual(await res.json(), { error: 'invalid quantity' })

    const res2 = await fetch('https://api.shop.test/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'abc', quantity: 1.5 }),
    })
    assert.equal(res2.status, 400)
  })

  await t.test('GET /health fails with a network error', async () => {
    await assert.rejects(() => fetch('https://api.shop.test/health'))
  })

  await t.test('unmatched request fails and never hits the real network', async () => {
    await assert.rejects(() => fetch('https://api.shop.test/unknown-endpoint'))
    await assert.rejects(() => fetch('https://example.com'))
  })
})
