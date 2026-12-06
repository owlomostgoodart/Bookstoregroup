PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS books (
    book_id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    isbn TEXT NOT NULL UNIQUE,
    stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    price REAL NOT NULL CHECK (price >= 0)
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

INSERT OR IGNORE INTO books (book_id, title, isbn, stock_quantity, price) VALUES
    (1, 'The Hobbit (1st Ed. Facsimile)', '978-0007525492', 5, 120.00),
    (2, 'Dune (Ace Paperback)', '978-0441172719', 10, 25.00),
    (3, 'Neuromancer (1984 Print)', '978-0441569595', 4, 60.00);