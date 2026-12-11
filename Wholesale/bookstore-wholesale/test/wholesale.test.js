const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { openDatabase } = require('../database');
const { createDemoServer } = require('../demo-server');
const db = openDatabase();
const tokens = { Admin: 'test-admin', Manager: 'test-manager', Staff: 'test-staff', Customer: 'test-customer' };
const server = createDemoServer(db, tokens);
let base;
before(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}/api/manufacturers`;
});
after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); });
async function api(role, method = 'GET', path = '', data) {
  const headers = role ? { Authorization: `Bearer ${tokens[role]}` } : {};
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + path, { method, headers, body: data === undefined ? undefined : JSON.stringify(data) });
  return { status: res.status, body: await res.json(), location: res.headers.get('location') };
}
test('Anonymous requests return 401 and Customer requests return 403', async () => {
  assert.equal((await api(null)).status, 401);
  assert.equal((await api('Customer')).status, 403);
});
test('Admin creates a profile and Staff reads it', async () => {
  const created = await api('Admin', 'POST', '', { name: 'Example Books', email: 'orders@example.test' });
  assert.equal(created.status, 201);
  assert.equal(created.location, `/api/manufacturers/${created.body.id}`);
  assert.equal((await api('Staff', 'GET', `/${created.body.id}`)).body.name, 'Example Books');
});
test('Manager edits and Staff cannot write', async () => {
  const { body } = await api('Manager', 'POST', '', { name: 'Manager Books' });
  const path = `/${body.id}`;
  assert.equal((await api('Manager', 'PATCH', path, { payment_terms: 'Net 30' })).body.payment_terms, 'Net 30');
  assert.equal((await api('Staff', 'POST', '', { name: 'Denied' })).status, 403);
  assert.equal((await api('Staff', 'PATCH', path, { name: 'Denied' })).status, 403);
  assert.equal((await api('Staff', 'DELETE', path)).status, 403);
});
test('Invalid input and duplicate names are rejected', async () => {
  assert.equal((await api('Admin', 'POST', '', { name: ' ' })).status, 400);
  assert.equal((await api('Admin', 'POST', '', { name: 'Bad email', email: 'bad' })).status, 400);
  assert.equal((await api('Admin', 'POST', '', { name: 'Bad role', role: 'Admin' })).status, 400);
  await api('Admin', 'POST', '', { name: 'Duplicate Books' });
  assert.equal((await api('Admin', 'POST', '', { name: 'duplicate books' })).status, 409);
  assert.equal((await api('Admin', 'GET', '/999999')).status, 404);
});
test('Deactivation preserves order history and supports reactivation', async () => {
  const { body } = await api('Admin', 'POST', '', { name: 'Historic Books' });
  db.prepare('INSERT INTO wholesale_purchase_orders (order_number, manufacturer_id) VALUES (?, ?)').run('PO-HISTORY', body.id);
  assert.equal((await api('Admin', 'DELETE', `/${body.id}`)).body.active, false);
  assert.equal((await api('Staff')).body.some(x => x.id === body.id), false);
  assert.equal((await api('Staff', 'GET', '?includeInactive=true')).body.some(x => x.id === body.id), true);
  assert.equal(db.prepare('SELECT manufacturer_id FROM wholesale_purchase_orders WHERE order_number = ?').get('PO-HISTORY').manufacturer_id, body.id);
  assert.throws(() => db.prepare('DELETE FROM manufacturers WHERE id = ?').run(body.id));
  assert.equal((await api('Manager', 'PATCH', `/${body.id}`, { active: true })).body.active, true);
});
test('Purchase order subtotal and quantity constraints work', () => {
  const id = db.prepare('INSERT INTO manufacturers(name) VALUES (?)').run('Schema Books').lastInsertRowid;
  const order = db.prepare('INSERT INTO wholesale_purchase_orders(order_number, manufacturer_id) VALUES (?, ?)').run('PO-1001', id).lastInsertRowid;
  const insert = db.prepare('INSERT INTO wholesale_purchase_order_items(purchase_order_id, isbn, book_title, quantity_ordered, quantity_received, unit_cost_cents) VALUES (?, ?, ?, ?, ?, ?)');
  insert.run(order, '9780000000001', 'Sample Book', 10, 3, 1250);
  insert.run(order, '9780000000002', 'Second Book', 2, 0, 500);
  assert.equal(db.prepare('SELECT subtotal_cents FROM wholesale_purchase_order_totals WHERE purchase_order_id = ?').get(order).subtotal_cents, 13500);
  assert.throws(() => insert.run(order, 'bad-quantity', 'Test', 3, 4, 100));
  assert.throws(() => insert.run(order, 'bad-price', 'Test', 1, 0, -1));
  assert.throws(() => insert.run(order, '9780000000001', 'Duplicate', 1, 0, 100));
  assert.throws(() => db.prepare('INSERT INTO wholesale_purchase_orders(order_number, manufacturer_id) VALUES (?, ?)').run('PO-ORPHAN', 999999));
  assert.throws(() => db.prepare('UPDATE wholesale_purchase_orders SET status = ? WHERE id = ?').run('INVALID', order));
});
test('Malformed JSON is rejected', async () => {
  const response = await fetch(base, { method: 'POST', headers: { Authorization: `Bearer ${tokens.Admin}`, 'Content-Type': 'application/json' }, body: '{' });
  assert.equal(response.status, 400);
});
