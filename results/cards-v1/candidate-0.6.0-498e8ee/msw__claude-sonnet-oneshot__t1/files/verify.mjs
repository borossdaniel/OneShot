import assert from 'node:assert/strict'
import { startMocking } from './solution.mjs'

const server = startMocking()

try {
  // GET /products/:id
  {
    const res = await fetch('https://api.shop.test/products/42')
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { id: '42', name: 'Product 42' })
  }

  // GET /products/0 -> 404
  {
    const res = await fetch('https://api.shop.test/products/0')
    assert.equal(res.status, 404)
    assert.deepEqual(await res.json(), { error: 'not found' })
  }

  // GET /search?q=term
  {
    const res = await fetch('https://api.shop.test/search?q=shoes')
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { query: 'shoes', results: [] })
  }

  // POST /orders -> 201, counts up from 1
  {
    const res1 = await fetch('https://api.shop.test/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'abc', quantity: 3 }),
    })
    assert.equal(res1.status, 201)
    assert.deepEqual(await res1.json(), { orderId: 'ord_1', productId: 'abc', quantity: 3 })

    const res2 = await fetch('https://api.shop.test/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: 'xyz', quantity: 1 }),
    })
    assert.equal(res2.status, 201)
    assert.deepEqual(await res2.json(), { orderId: 'ord_2', productId: 'xyz', quantity: 1 })
  }

  // POST /orders invalid quantity -> 400
  {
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
  }

  // GET /health -> network error
  {
    await assert.rejects(() => fetch('https://api.shop.test/health'))
  }

  // Unmatched request -> must error, never hit real network
  {
    await assert.rejects(() => fetch('https://api.shop.test/unmatched-route'))
  }

  console.log('ALL CHECKS PASSED')
} finally {
  server.close()
}
