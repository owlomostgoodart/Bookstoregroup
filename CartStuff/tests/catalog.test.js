import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { filterBooks, getOptions, findBook, formatPrice, stockLabel, readFilters, filterParams } from '../public/js/catalog.js';

const books = JSON.parse(await readFile(new URL('../public/data/books.json', import.meta.url)));

test('all books appear by default', () => assert.equal(filterBooks(books).length, 12));
test('search is case insensitive and trims spaces', () => assert.equal(filterBooks(books, { search: '  LANTERN  ' })[0].id, 'B001'));
test('search supports author and genre', () => {
  assert.equal(filterBooks(books, { search: 'Nora Reed' }).length, 2);
  assert.equal(filterBooks(books, { search: 'science fiction' }).length, 2);
});
test('author filter returns matching books', () => assert.equal(filterBooks(books, { author: 'Mara Ellis' }).length, 2));
test('genre filter returns matching books', () => assert.equal(filterBooks(books, { genre: 'Fantasy' }).length, 3));
test('search and both filters work together', () => assert.deepEqual(filterBooks(books, { search: 'paper', author: 'Mara Ellis', genre: 'Fantasy' }).map(b => b.id), ['B005']));
test('no matches returns an empty array', () => assert.deepEqual(filterBooks(books, { author: 'Mara Ellis', genre: 'Romance' }), []));
test('filter options are unique and sorted', () => assert.deepEqual(getOptions(books, 'genre'), ['Fantasy', 'Mystery', 'Nonfiction', 'Romance', 'Science Fiction']));
test('book details lookup supports known and unknown IDs', () => {
  assert.equal(findBook(books, 'B005').title, 'The Paper Kingdom');
  assert.equal(findBook(books, 'invalid'), undefined);
});
test('price and availability are formatted', () => {
  assert.equal(formatPrice(16.99), '$16.99');
  assert.equal(stockLabel(0), 'Out of stock');
  assert.equal(stockLabel(3), 'In stock');
});
test('filter URL round trip preserves the filter state', () => {
  const filters = { search: 'paper & ink', author: 'Mara Ellis', genre: 'Fantasy' };
  assert.deepEqual(readFilters(filterParams(filters)), filters);
  assert.equal(filterParams({ search: '', author: '', genre: '' }).toString(), '');
});
test('sample records have unique IDs and valid prices and stock', () => {
  assert.equal(new Set(books.map(b => b.id)).size, books.length);
  for (const book of books) {
    assert.ok(book.title && book.author && book.genre && book.description);
    assert.ok(Number.isFinite(book.price) && book.price >= 0);
    assert.ok(Number.isInteger(book.stock) && book.stock >= 0);
  }
});
