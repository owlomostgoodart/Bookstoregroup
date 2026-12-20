CREATE TABLE IF NOT EXISTS customers (
    customer_id SERIAL PRIMARY KEY,
    -- Plaintext non-sensitive metadata
    first_name VARCHAR(100) NOT NULL,
    -- AES-256-GCM encrypted fields
    last_name_enc TEXT NOT NULL,
    email_enc TEXT NOT NULL,
    phone_enc TEXT,
    shipping_address_enc TEXT,
    -- Blind index (HMAC-SHA256) for exact-match lookups & uniqueness
    email_blind_idx CHAR(64) NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS customer_payment_methods (
    payment_id SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers(customer_id) ON DELETE CASCADE,
    -- Masked display metadata (safe for UI)
    card_brand VARCHAR(30) NOT NULL,         -- e.g., VISA, MASTERCARD
    last_four CHAR(4) NOT NULL,              -- e.g., 4242
    -- AES-256-GCM encrypted payment details
    cardholder_name_enc TEXT NOT NULL,
    pan_or_token_enc TEXT NOT NULL,          -- Encrypted card number or processor vault token
    expiry_date_enc TEXT NOT NULL,           -- Encrypted MM/YY
    billing_zip_enc TEXT NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_customers_email_blind ON customers(email_blind_idx);
CREATE INDEX IF NOT EXISTS idx_payments_customer ON customer_payment_methods(customer_id);
