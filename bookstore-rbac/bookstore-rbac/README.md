# Bookstore user accounts and RBAC

Local development module for the bookstore group project. HTML/CSS/JavaScript front end, Node.js + Express backend, SQLite database, BCrypt via bcryptjs. The database is created automatically. This is a proposed stack; agree with the group before merging.

## Run in VS Code (Windows)

1. Install Node.js 22.13 or newer (a supported LTS release recommended). Restart VS Code after installing Node.
2. Extract this folder. In VS Code choose File > Open Folder and select `bookstore-rbac`.
3. Choose Terminal > New Terminal. Run `node -v`, then `npm install`.
4. Run `npm run create-admin`. Enter your own name, email and a unique password of at least 12 characters (max 72 UTF-8 bytes). The first admin is created locally, not through public registration. There are no default credentials.
5. Run `npm start`. Open **http://localhost:3000** in a browser. Do not open index.html directly or use Live Server.
6. Register a customer, log in as that customer, then log out. Log in as admin and change the customer's role to Staff or Manager. Log out and log back in as the changed user to verify its permissions.
7. Run `npm test` in a second terminal to execute automated tests. Stop the server with Ctrl+C.

If PowerShell blocks npm.ps1, select Command Prompt using the VS Code terminal dropdown, or use `npm.cmd install`, `npm.cmd run create-admin`, `npm.cmd start`, and `npm.cmd test`.

## Files

- `schema.sql`: tables and initial permission grants; one role per account, many permissions per role.
- `database.js`: SQLite setup and permission/audit functions.
- `passwords.js`: BCrypt hashing and checking, cost 12, random salt, password/email validation.
- `server.js`: registration, login, logout, persistent expiring sessions, permission middleware, role assignment, audit API.
- `create-admin.js`: interactive first-admin setup.
- `public/`: HTML page, CSS, and client JavaScript. No sensitive authorization decisions rely on the browser.
- `test/`: schema and API/password tests.
- `bookstore.db`: generated locally, not supplied or committed. Contains private account data; do not share with the group or commit it.

## Initial permission proposal

Customer: catalog, own profile, customer orders. Staff: customer permissions + sales, inventory updates, fulfillment. Manager: staff permissions + supplier orders and financial reports. Admin: all permissions, including user management, assigning roles, settings, and audit review. Confirm the Manager/Staff supplier-order boundary with your group.

Public registration always creates a Customer regardless of request data. Admin can promote other accounts. Session tokens are randomly generated, hashed at rest, and transported in HttpOnly/SameSite cookies; role changes revoke the target's sessions. Parameterized SQL avoids injecting user-supplied values into queries. The server rejects cross-origin mutation requests. Basic per-IP login/registration rate limiting is included for local development.

## Integration

Business feature endpoints are not implemented; `/api/access/:permission` only demonstrates checks. In `server.js`, add actual protected routes inside `createApp` before the fallback/error handlers, using `requireAuth` and `requirePermission('permission_name')`. For example, a future inventory route must enforce `requirePermission('update_inventory')` server-side. For own profile and orders, also constrain database queries to `req.user.user_id`; permission alone is not an ownership check. Do not trust user IDs, roles or permissions submitted by the client. Keep the same user IDs as foreign keys when integrating orders and other tables. If the group chooses another backend or database, adapt this schema and authentication logic rather than running a competing account database.

## Scope and limitations

This is a local development module, not a production-ready identity service. Staff/admin MFA, persistent account-based lockout/rate limits, email verification, password reset, account deactivation UI, session cleanup jobs, deployment configuration, and actual inventory/sales/accounting/orders are separate work. Before deployment, configure HTTPS and a matching `APP_ORIGIN`, review proxy and cookie settings, add durable rate limiting, and review audit retention and access. SQLite schema is initialized only on a fresh database; changes require explicit migrations. The supplied automated tests use in-memory databases and synthetic test accounts. Do not use the test passwords for real accounts.
