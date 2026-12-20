import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizeCart, setQuantity, getCartSummary } from '../public/js/cart.js';

const books = JSON.parse(await readFile(new URL('../public/data/books.json', import.meta.url)));
const lantern = books.find(book => book.id === 'B001');
const paper = books.find(book => book.id === 'B005');

test('cart adds a book and updates the existing quantity', () => {
  const cart = setQuantity([], lantern, 1);
  assert.deepEqual(setQuantity(cart, lantern, 2), [{ bookId: lantern.id, quantity: 2 }]);
});
test('setting quantity to zero removes the book', () => {
  assert.deepEqual(setQuantity(setQuantity([], lantern, 2), lantern, 0), []);
});
test('cart prevents out-of-stock and excessive quantities', () => {
  assert.throws(() => setQuantity([], paper, 1), /Only 0/);
  assert.throws(() => setQuantity([], lantern, 13), /Only 12/);
});
test('cart rejects fractional and negative quantities', () => {
  assert.throws(() => setQuantity([], lantern, 1.5));
  assert.throws(() => setQuantity([], lantern, -1));
});
test('cart normalizes invalid and duplicate stored records', () => {
  assert.deepEqual(normalizeCart([null, { bookId: 'B001', quantity: 2 },
    { bookId: 'B001', quantity: 3 }, { bookId: 'B002', quantity: -1 }]),
  [{ bookId: 'B001', quantity: 2 }]);
});
test('cart totals use integer cents and live catalog prices', () => {
  const summary = getCartSummary([{ bookId: 'B001', quantity: 2 }, { bookId: 'B007', quantity: 1 }], books);
  assert.equal(summary.totalCents, 4948);
  assert.equal(summary.itemCount, 3);
  assert.equal(summary.canCheckout, true);
});
test('cart detects unavailable books and prevents checkout', () => {
  assert.equal(getCartSummary([{ bookId: 'B005', quantity: 1 }], books).canCheckout, false);
  assert.equal(getCartSummary([{ bookId: 'INVALID', quantity: 1 }], books).canCheckout, false);
  assert.equal(getCartSummary([], books).canCheckout, false);
});
