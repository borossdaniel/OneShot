import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';

const BASE_URL = 'https://api.shop.test';

function createHandlers() {
  let orderCount = 0;

  return [
    http.get(`${BASE_URL}/products/:id`, ({ params }) => {
      const { id } = params;

      if (id === '0') {
        return HttpResponse.json({ error: 'not found' }, { status: 404 });
      }

      return HttpResponse.json({ id, name: `Product ${id}` });
    }),

    http.get(`${BASE_URL}/search`, ({ request }) => {
      const url = new URL(request.url);
      const query = url.searchParams.get('q');

      return HttpResponse.json({ query, results: [] });
    }),

    http.post(`${BASE_URL}/orders`, async ({ request }) => {
      const { productId, quantity } = await request.json();

      if (!Number.isInteger(quantity) || quantity <= 0) {
        return HttpResponse.json({ error: 'invalid quantity' }, { status: 400 });
      }

      orderCount += 1;

      return HttpResponse.json(
        { orderId: `ord_${orderCount}`, productId, quantity },
        { status: 201 },
      );
    }),

    http.get(`${BASE_URL}/health`, () => {
      return HttpResponse.error();
    }),
  ];
}

export function startMocking() {
  const server = setupServer(...createHandlers());

  server.listen({ onUnhandledFrame: 'error' });

  return server;
}
