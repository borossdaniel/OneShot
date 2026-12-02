import { startMocking } from './solution.mjs';
const server = startMocking();
try {
  await fetch('https://api.shop.test/unknown-route');
} catch (e) {
  console.log('Caught error name/message:', e.name, '|', e.message);
} finally {
  server.close();
}
