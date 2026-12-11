PRAGMA foreign_keys = ON;

-- Manufacturer information remains available for historical orders.
CREATE TABLE IF NOT EXISTS manufacturers (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(trim(name)) BETWEEN 1 AND 150),
    contact_name TEXT CHECK (length(contact_name) <= 120),
    email TEXT CHECK (length(email) <= 254),
    phone TEXT CHECK (length(phone) <= 40),
    address TEXT CHECK (length(address) <= 300),
    payment_terms TEXT CHECK (length(payment_terms) <= 120),
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

-- Purchase order header. User and book references are intentionally deferred.
CREATE TABLE IF NOT EXISTS wholesale_purchase_orders (
    id INTEGER PRIMARY KEY,
    order_number TEXT NOT NULL UNIQUE CHECK (length(trim(order_number)) > 0),
    manufacturer_id INTEGER NOT NULL REFERENCES manufacturers(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN
        ('DRAFT', 'SUBMITTED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED')),
    currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
    ordered_on TEXT,
    expected_on TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    CHECK (expected_on IS NULL OR ordered_on IS NULL OR expected_on >= ordered_on)
) STRICT;

-- ISBN and title snapshots keep this component independent from inventory.
CREATE TABLE IF NOT EXISTS wholesale_purchase_order_items (
    id INTEGER PRIMARY KEY,
    purchase_order_id INTEGER NOT NULL REFERENCES wholesale_purchase_orders(id) ON DELETE RESTRICT,
    isbn TEXT NOT NULL CHECK (length(trim(isbn)) BETWEEN 1 AND 20),
    book_title TEXT NOT NULL CHECK (length(trim(book_title)) BETWEEN 1 AND 250),
    quantity_ordered INTEGER NOT NULL CHECK (quantity_ordered BETWEEN 1 AND 1000000),
    quantity_received INTEGER NOT NULL DEFAULT 0 CHECK (quantity_received BETWEEN 0 AND quantity_ordered),
    unit_cost_cents INTEGER NOT NULL CHECK (unit_cost_cents BETWEEN 0 AND 100000000),
    UNIQUE (purchase_order_id, isbn)
) STRICT;

CREATE INDEX IF NOT EXISTS idx_wholesale_manufacturer ON wholesale_purchase_orders(manufacturer_id);
CREATE INDEX IF NOT EXISTS idx_wholesale_status ON wholesale_purchase_orders(status);

-- Subtotal excludes freight, taxes and discounts; cents avoid rounding errors.
CREATE VIEW IF NOT EXISTS wholesale_purchase_order_totals AS
SELECT po.id AS purchase_order_id, po.order_number,
       COALESCE(SUM(i.quantity_ordered * i.unit_cost_cents), 0) AS subtotal_cents
FROM wholesale_purchase_orders po
LEFT JOIN wholesale_purchase_order_items i ON i.purchase_order_id = po.id
GROUP BY po.id, po.order_number;
