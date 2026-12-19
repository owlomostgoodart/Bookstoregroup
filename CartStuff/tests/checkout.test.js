import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { createServer } from '../server.js';

const customer = {
  name: 'Sample Customer', email: 'sample@example.com', address: '123 Demo Street',
  city: 'Rapid City', state: 'SD', zip: '57701'
};
function payload(overrides = {}) {
  return {
    requestId: randomUUID(), items: [{ bookId: 'B001', quantity: 2 }],
    customer, paymentMethod: 'pay-on-delivery', ...overrides
  };
}
async function withServer(run) {
  const server = createServer();
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const post = (body, headers = {}) => fetch(base + '/api/checkout', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body)
    });
    const stock = async id => (await (await fetch(base + '/api/books')).json())
      .find(book => book.id === id).stock;
    await run({ base, post, stock });
  } finally {
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
  }
}

test('checkout creates a demo order with server-calculated total and updates live stock', () => withServer(async ({ post, stock }) => {
  const response = await post(payload({ items: [{ bookId: 'B001', quantity: 2 }, { bookId: 'B007', quantity: 1 }] }));
  assert.equal(response.status, 201);
  const order = await response.json();
  assert.match(order.orderId, /^[a-f0-9-]{36}$/);
  assert.equal(order.totalCents, 4948);
  assert.equal(order.status, 'DEMO_ORDER_CREATED');
  assert.equal(order.paymentProcessed, false);
  assert.equal(order.customer, undefined);
  assert.equal(await stock('B001'), 10);
  assert.equal(await stock('B007'), 7);
}));

test('checkout rejects an empty cart', () => withServer(async ({ post }) => {
  assert.equal((await post(payload({ items: [] }))).status, 400);
}));

test('checkout rejects invalid book IDs and quantities', () => withServer(async ({ post }) => {
  for (const items of [[{ bookId: 'unknown', quantity: 1 }], [{ bookId: 'B001', quantity: 0 }],
    [{ bookId: 'B001', quantity: -1 }], [{ bookId: 'B001', quantity: 1.5 }],
    [{ bookId: 'B001', quantity: '2' }]]) {
    assert.equal((await post(payload({ items }))).status, 400);
  }
}));

test('checkout rejects unavailable stock without changing any items', () => withServer(async ({ post, stock }) => {
  const response = await post(payload({ items: [{ bookId: 'B001', quantity: 2 }, { bookId: 'B005', quantity: 1 }] }));
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /Only 0/);
  assert.equal(await stock('B001'), 12);
}));

test('checkout rejects quantity exceeding remaining stock', () => withServer(async ({ post, stock }) => {
  assert.equal((await post(payload({ items: [{ bookId: 'B001', quantity: 13 }] }))).status, 409);
  assert.equal(await stock('B001'), 12);
}));

test('checkout rejects malformed or missing customer fields', () => withServer(async ({ post }) => {
  for (const invalid of [{ ...customer, email: 'invalid' }, { ...customer, address: '' },
    { ...customer, state: 'South Dakota' }, { ...customer, zip: 'abc' }, null]) {
    assert.equal((await post(payload({ customer: invalid }))).status, 400);
  }
}));

test('checkout rejects unsupported payment choices', () => withServer(async ({ post }) => {
  assert.equal((await post(payload({ paymentMethod: 'real-credit-card' }))).status, 400);
}));

test('checkout rejects client-supplied prices and card data', () => withServer(async ({ post, stock }) => {
  assert.equal((await post(payload({ items: [{ bookId: 'B001', quantity: 2, price: 0.01 }] }))).status, 400);
  assert.equal((await post(payload({ cardNumber: 'not-accepted' }))).status, 400);
  assert.equal(await stock('B001'), 12);
}));

test('checkout rejects duplicate book IDs', () => withServer(async ({ post }) => {
  assert.equal((await post(payload({ items: [{ bookId: 'B001', quantity: 1 }, { bookId: 'B001', quantity: 1 }] }))).status, 400);
}));

test('checkout repeats the original receipt for an identical request ID', () => withServer(async ({ post, stock }) => {
  const order = payload();
  const first = await post(order);
  const retry = await post(order);
  assert.equal(first.status, 201);
  assert.equal(retry.status, 200);
  assert.equal((await first.json()).orderId, (await retry.json()).orderId);
  assert.equal(await stock('B001'), 10);
}));

test('checkout rejects reusing a request ID with different contents', () => withServer(async ({ post, stock }) => {
  const order = payload();
  assert.equal((await post(order)).status, 201);
  assert.equal((await post({ ...order, items: [{ bookId: 'B001', quantity: 3 }] })).status, 409);
  assert.equal(await stock('B001'), 10);
}));

test('checkout prevents overselling when multiple orders arrive together', () => withServer(async ({ post, stock }) => {
  const items = [{ bookId: 'B008', quantity: 3 }];
  const responses = await Promise.all([post(payload({ items })), post(payload({ items }))]);
  assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
  assert.equal(await stock('B008'), 1);
}));

test('checkout validates JSON, content type and request size', () => withServer(async ({ post }) => {
  assert.equal((await post('{broken')).status, 400);
  assert.equal((await post(payload(), { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await post('x'.repeat(17000))).status, 413);
}));

test('API rejects cross-origin checkout and unsupported methods', () => withServer(async ({ base, post }) => {
  assert.equal((await post(payload(), { Origin: 'https://not-the-bookstore.example' })).status, 403);
  assert.equal((await fetch(base + '/api/checkout')).status, 405);
  assert.equal((await fetch(base + '/api/books', { method: 'POST' })).status, 405);
}));

test('simulated card choice never processes a real payment', () => withServer(async ({ post }) => {
  const response = await post(payload({ paymentMethod: 'demo-card' }));
  assert.equal(response.status, 201);
  assert.equal((await response.json()).paymentProcessed, false);
}));

test('storefront, detail, cart and frontend scripts are served successfully', () => withServer(async ({ base }) => {
  for (const [path, expected] of [
    ['/', 'Browse the catalog'], ['/detail.html?id=B001', 'Book details'],
    ['/cart.html', 'Place demo order'], ['/js/storefront.js', 'makeAddButton'],
    ['/js/cart-page.js', '/api/checkout'], ['/css/style.css', '.cart-layout']
  ]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    assert.ok((await response.text()).includes(expected));
  }
}));

test('server refuses non-local Host headers and nonexistent API endpoints', () => withServer(async ({ base }) => {
  const status = await new Promise((resolve, reject) => {
    http.get(base + '/api/books', { headers: { Host: 'example.com' } }, response => {
      response.resume();
      resolve(response.statusCode);
    }).on('error', reject);
  });
  assert.equal(status, 403);
  assert.equal((await fetch(base + '/api/missing')).status, 404);
}));
