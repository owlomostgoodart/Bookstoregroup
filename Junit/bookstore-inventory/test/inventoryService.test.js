import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InventoryService, InventoryError } from '../src/services/InventoryService.js';

const example = { isbn: '978-0-14-143951-8', title: 'Pride and Prejudice',
    author: 'Jane Austen', genre: 'Classic', price: '12.99', quantity: 10 };

// In-memory repository with recorded calls; no PostgreSQL connection needed.
function setup() {
    const books = new Map();
    const calls = [];
    let nextId = 1;
    const duplicate = (book, id) => {
        if ([...books.values()].some(b => b.isbn === book.isbn && b.bookId !== id)) {
            throw Object.assign(new Error('duplicate'), { code: '23505' });
        }
    };
    const repository = {
        async create(book) {
            calls.push('create'); duplicate(book);
            const row = { ...book, bookId: nextId++ };
            books.set(row.bookId, row); return row;
        },
        async findAll() { calls.push('findAll'); return [...books.values()]; },
        async findById(id) { calls.push('findById'); return books.get(id) ?? null; },
        async update(id, book) {
            calls.push('update');
            if (!books.has(id)) return null;
            duplicate(book, id);
            const row = { ...book, bookId: id };
            books.set(id, row); return row;
        },
        async delete(id) { calls.push('delete'); return books.delete(id); }
    };
    return { service: new InventoryService(repository), calls };
}
const statusIs = status => error => error instanceof InventoryError && error.status === status;

test('Create normalizes ISBN and accepts zero stock', async () => {
    const { service } = setup();
    const book = await service.createBook({ ...example, quantity: 0 });
    assert.equal(book.bookId, 1);
    assert.equal(book.isbn, '9780141439518');
    assert.equal(book.quantity, 0);
});

test('Read returns all books and the requested book', async () => {
    const { service } = setup();
    assert.deepEqual(await service.getAllBooks(), []);
    const book = await service.createBook(example);
    assert.deepEqual(await service.getAllBooks(), [book]);
    assert.deepEqual(await service.getBookById('1'), book);
});

test('Update saves price and quantity with the original ID', async () => {
    const { service } = setup();
    const book = await service.createBook(example);
    const updated = await service.updateBook(book.bookId, { ...example, price: '15.99', quantity: 7 });
    assert.equal(updated.bookId, book.bookId);
    assert.equal(updated.price, '15.99');
    assert.equal(updated.quantity, 7);
    assert.deepEqual(await service.getBookById(book.bookId), updated);
});

test('Delete removes the book and missing reads or writes return 404', async () => {
    const { service } = setup();
    await service.createBook(example);
    await service.deleteBook(1);
    assert.deepEqual(await service.getAllBooks(), []);
    await assert.rejects(() => service.getBookById(1), statusIs(404));
    await assert.rejects(() => service.updateBook(1, example), statusIs(404));
    await assert.rejects(() => service.deleteBook(1), statusIs(404));
});

test('Invalid inputs are rejected before reaching the repository', async () => {
    const { service, calls } = setup();
    for (const change of [{ quantity: -1 }, { quantity: 1.5 }, { price: '1.999' },
        { price: '-1' }, { title: '' }, { isbn: 'ABC' }]) {
        await assert.rejects(() => service.createBook({ ...example, ...change }), statusIs(400));
        await assert.rejects(() => service.updateBook(1, { ...example, ...change }), statusIs(400));
    }
    for (const id of [0, -1, '1 OR 1=1']) {
        await assert.rejects(() => service.getBookById(id), statusIs(400));
        await assert.rejects(() => service.deleteBook(id), statusIs(400));
    }
    assert.deepEqual(calls, []);
});

test('Duplicate ISBN returns conflict on create and update', async () => {
    const { service } = setup();
    await service.createBook(example);
    await assert.rejects(() => service.createBook(example), statusIs(409));
    const second = await service.createBook({ ...example, isbn: '9780141439600' });
    await assert.rejects(() => service.updateBook(second.bookId, example), statusIs(409));
    assert.equal((await service.getBookById(second.bookId)).isbn, second.isbn);
});

// The original inventory service has no identity/permission parameter.
// These tests are intentionally pending until the real routes enforce RBAC.
test.todo('Integrated inventory POST rejects Customer with 403');
test.todo('Integrated inventory PUT rejects Customer with 403');
test.todo('Integrated inventory DELETE rejects Customer with 403');
