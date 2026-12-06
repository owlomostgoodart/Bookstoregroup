PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS books (
    book_id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    isbn TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS sales (
    sale_id INTEGER PRIMARY KEY,
    sale_timestamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    total_amount REAL NOT NULL CHECK (total_amount >= 0),
    payment_method TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sale_items (
    item_id INTEGER PRIMARY KEY,
    sale_id INTEGER NOT NULL REFERENCES sales(sale_id) ON DELETE CASCADE,
    book_id INTEGER NOT NULL REFERENCES books(book_id),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price REAL NOT NULL CHECK (unit_price >= 0)
);

CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON sale_items(sale_id);

-- Seed mock data for debugging
INSERT OR IGNORE INTO books (book_id, title, isbn) VALUES
    (1, 'The Hobbit (1st Ed. Facsimile)', '978-0007525492'),
    (2, 'Dune (Ace Paperback)', '978-0441172719'),
    (3, 'Neuromancer (1984 Print)', '978-0441569595');

INSERT OR IGNORE INTO sales (sale_id, sale_timestamp, total_amount, payment_method) VALUES
    (1, '2026-11-18 10:15:00', 145.00, 'Card'),
    (2, '2026-11-18 14:40:00', 60.00, 'Cash'),
    (3, '2026-12-02 11:05:00', 210.00, 'Card'),
    (4, '2026-12-05 09:30:00', 85.00, 'Card');

INSERT OR IGNORE INTO sale_items (item_id, sale_id, book_id, quantity, unit_price) VALUES
    (1, 1, 1, 1, 120.00),
    (2, 1, 2, 1, 25.00),
    (3, 2, 3, 1, 60.00),
    (4, 3, 1, 1, 120.00),
    (5, 3, 3, 1, 90.00),
    (6, 4, 2, 2, 25.00),
    (7, 4, 3, 1, 35.00);