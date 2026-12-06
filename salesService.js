function runAsync(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) return reject(err);
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function getAsync(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

export async function processCheckout(db, { items, paymentMethod = 'Cash' }) {
  if (!Array.isArray(items) || items.length === 0) {
    const err = new Error('At least one item is required for checkout');
    err.statusCode = 400;
    throw err;
  }

  const normalizedItems = items.map((item) => {
    const bookId = Number.parseInt(item.bookId ?? item.book_id, 10);
    const quantity = Number.parseInt(item.quantity, 10);
    if (!Number.isInteger(bookId) || bookId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
      const err = new Error('Each item must include a positive integer bookId and quantity');
      err.statusCode = 400;
      throw err;
    }
    return { bookId, quantity };
  });

  await runAsync(db, 'BEGIN IMMEDIATE;');

  try {
    let totalAmount = 0;
    const pricedItems = [];

    for (const line of normalizedItems) {
      const book = await getAsync(
        db,
        'SELECT book_id, title, stock_quantity, price FROM books WHERE book_id = ?;',
        [line.bookId]
      );

      if (!book) {
        const err = new Error(`Book not found (book_id=${line.bookId})`);
        err.statusCode = 404;
        throw err;
      }

      const decrementResult = await runAsync(
        db,
        `UPDATE books
         SET stock_quantity = stock_quantity - ?
         WHERE book_id = ? AND stock_quantity >= ?;`,
        [line.quantity, line.bookId, line.quantity]
      );

      if (decrementResult.changes === 0) {
        const err = new Error(`Insufficient stock for "${book.title}"`);
        err.statusCode = 409;
        throw err;
      }

      const unitPrice = Number(book.price);
      const lineTotal = Number((unitPrice * line.quantity).toFixed(2));
      totalAmount = Number((totalAmount + lineTotal).toFixed(2));

      pricedItems.push({
        book_id: book.book_id,
        title: book.title,
        quantity: line.quantity,
        unit_price: unitPrice,
        line_total: lineTotal
      });
    }

    const saleResult = await runAsync(
      db,
      `INSERT INTO sales (total_amount, payment_method)
       VALUES (?, ?);`,
      [totalAmount, String(paymentMethod)]
    );

    const saleId = saleResult.lastID;

    for (const priced of pricedItems) {
      await runAsync(
        db,
        `INSERT INTO sale_items (sale_id, book_id, quantity, unit_price)
         VALUES (?, ?, ?, ?);`,
        [saleId, priced.book_id, priced.quantity, priced.unit_price]
      );
    }

    await runAsync(db, 'COMMIT;');

    return {
      sale_id: saleId,
      payment_method: String(paymentMethod),
      total_amount: totalAmount,
      items: pricedItems
    };
  } catch (err) {
    try {
      await runAsync(db, 'ROLLBACK;');
    } catch (_) {
      // Ignore rollback failure if no transaction is active
    }
    throw err;
  }
}