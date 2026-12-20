PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS roles (
    role_id INTEGER PRIMARY KEY,
    role_name TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS permissions (
    permission_id INTEGER PRIMARY KEY,
    permission_name TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS role_permissions (
    role_id INTEGER NOT NULL REFERENCES roles(role_id),
    permission_id INTEGER NOT NULL REFERENCES permissions(permission_id),
    PRIMARY KEY (role_id, permission_id)
);
CREATE TABLE IF NOT EXISTS users (
    user_id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_hash TEXT NOT NULL,
    role_id INTEGER NOT NULL REFERENCES roles(role_id),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS audit_log (
    audit_id INTEGER PRIMARY KEY,
    actor_id INTEGER REFERENCES users(user_id),
    event TEXT NOT NULL,
    target_id INTEGER REFERENCES users(user_id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO roles(role_name) VALUES ('Admin'), ('Manager'), ('Staff'), ('Customer');
INSERT OR IGNORE INTO permissions(permission_name) VALUES
 ('view_catalog'), ('manage_own_profile'), ('place_orders'),
 ('process_sales'), ('update_inventory'), ('fulfill_orders'),
 ('manage_supplier_orders'), ('view_financial_reports'),
 ('manage_users'), ('assign_roles'), ('manage_settings'), ('review_audit_logs');
-- Initial permission matrix. To change existing grants, use a reviewed migration.
INSERT OR IGNORE INTO role_permissions(role_id, permission_id)
SELECT r.role_id, p.permission_id FROM roles r CROSS JOIN permissions p
WHERE r.role_name = 'Admin'
 OR p.permission_name IN ('view_catalog','manage_own_profile','place_orders')
 OR (r.role_name IN ('Manager','Staff') AND p.permission_name IN
     ('process_sales','update_inventory','fulfill_orders'))
 OR (r.role_name = 'Manager' AND p.permission_name IN
     ('manage_supplier_orders','view_financial_reports'));
