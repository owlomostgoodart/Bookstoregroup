# Bookstore – Task 4: Wholesale orders and manufacturer profiles

## Scope
Design the wholesale purchase order schema and implement manufacturer profile management endpoints. The manufacturer may also be called a supplier in the project design. This is a standalone component; it does not need Task 2 or modify the existing Task 1/3 files. Node.js 22.13+ (CommonJS), built-in SQLite, HTML/CSS/JavaScript. No third-party npm dependencies or separate SQLite installation are required.

## Database design

```mermaid
erDiagram
    MANUFACTURERS ||--o{ WHOLESALE_PURCHASE_ORDERS : receives
    WHOLESALE_PURCHASE_ORDERS ||--o{ WHOLESALE_PURCHASE_ORDER_ITEMS : contains
    MANUFACTURERS {
        int id PK
        string name UK
        string contact_name
        string email
        string phone
        string address
        string payment_terms
        boolean active
    }
    WHOLESALE_PURCHASE_ORDERS {
        int id PK
        string order_number UK
        int manufacturer_id FK
        string status
        string currency
        date ordered_on
        date expected_on
        string notes
    }
    WHOLESALE_PURCHASE_ORDER_ITEMS {
        int id PK
        int purchase_order_id FK
        string isbn
        string book_title
        int quantity_ordered
        int quantity_received
        int unit_cost_cents
    }
```

- `manufacturers`: contact, address, payment terms, active status and timestamps. Names are unique (SQLite NOCASE is ASCII case-insensitive).
- `wholesale_purchase_orders`: one manufacturer per purchase order, unique order number, status, dates, notes and USD currency.
- `wholesale_purchase_order_items`: one row per ISBN per order; quantity ordered, quantity received and wholesale unit cost. ISBN and title are snapshots, not foreign keys to a missing inventory table.
- `wholesale_purchase_order_totals`: calculated subtotal, in cents, excluding taxes, freight and discounts. For example, ten books at $12.50 total $125.00.
- Foreign keys preserve order history; quantities, prices, statuses and date ordering have checks. SQLite date values are text and must be validated as ISO dates by a future purchase order service.
- Order states: DRAFT, SUBMITTED, PARTIALLY_RECEIVED, RECEIVED, CANCELLED. The schema restricts status values, not transitions. Future order service must enforce transitions, nonempty submitted orders, active suppliers for new orders, ISO dates and received-quantity consistency, using transactions. Order lifecycle, inventory updates, manufacturer order submission and order APIs are outside this task.

## Manufacturer API

| Method | Path | Success | Function |
|---|---|---|---|
| GET | `/api/manufacturers` | 200 | List active profiles |
| GET | `/api/manufacturers?includeInactive=true` | 200 | List all profiles |
| GET | `/api/manufacturers/:id` | 200 | Read one profile, including inactive |
| POST | `/api/manufacturers` | 201 | Create profile |
| PATCH | `/api/manufacturers/:id` | 200 | Update supplied fields or reactivate |
| DELETE | `/api/manufacturers/:id` | 200 | Deactivate, not physically delete |

Example POST JSON:

```json
{
  "name": "Example Book Distribution",
  "contact_name": "Sample Contact",
  "email": "orders@example.test",
  "phone": "555-0100",
  "address": "100 Sample Street",
  "payment_terms": "Net 30"
}
```

Only name is required. Other fields are optional; null clears a contact field. `active` is an optional Boolean. PATCH rejects empty or unknown fields. PATCH with `{"active":true}` reactivates a profile. The response contains the saved profile, including ID and timestamps. Errors: 400 invalid input, 401 unauthenticated, 403 forbidden, 404 missing, 409 duplicate name, 405 unsupported method, 415 unsupported request content type (demo), 413 oversized request (demo), 500 unexpected failure.

## Role permissions (proposed for team approval)

| Role | Read | Create / update / deactivate |
|---|---|---|
| Admin | Yes | Yes |
| Manager | Yes | Yes |
| Staff | Yes | No |
| Customer | No | No |

The endpoint module receives the role from trusted authentication, not from user-submitted JSON. SQL values are parameterized, profile fields are allowlisted, and deactivation protects history. Production integration must preserve Task 1 session verification, CSRF protections for session-cookie writes, request-size limits, HTTPS and logging. This module does not implement production authentication, logging/auditing or session management itself.

## Run in VS Code (Windows)

1. Extract the ZIP. In VS Code choose **File > Open Folder** and select `bookstore-wholesale` (the folder containing `package.json`).
2. Open **Terminal > New Terminal**. Check `node -v` (22.13.0 or newer). No npm packages need to be downloaded.
3. Run `npm test` to execute the automated HTTP and SQLite tests. The expected summary is 7 passing tests and 0 failures.
4. Run `npm start`. A local SQLite database named `wholesale.db` is created automatically. The server listens only on `127.0.0.1:3001`, separate from the previous component.
5. Open `http://127.0.0.1:3001` in a browser. Copy only the value after `Admin:` from the terminal and paste it into the masked Test token field. Click **Load manufacturers**. Use the form to add a fictional supplier. Edit its payment terms; deactivate it; select Include inactive profiles and reactivate it.
6. To test permissions, paste the Staff token, load manufacturers and attempt to save a profile. Expect HTTP 403. The Customer token cannot read profiles. With no token, expect HTTP 401.
7. Stop the server with Ctrl+C. Restarting creates new temporary role tokens; data remains in the local DB. Do not share the tokens or the DB.

For submission screenshots: capture the `npm test` summary in VS Code, the browser after creating a profile (HTTP 201), and the browser with the Staff permission denial (HTTP 403). Use sample information only and avoid showing temporary tokens. Screenshots are not included; capture your own run.

## Integrate with Task 1 later

Keep this directory separate in GitHub until the team merges it. The local demo uses random temporary bearer tokens solely for local testing. Do not deploy the demo server or treat these tokens as the existing login system. The middleware adapter can be mounted in the existing Express application; for example, after verified authentication/session parsing and JSON parsing, before the catch-all route:

```js
const { initializeWholesale } = require('./bookstore-wholesale/database');
const { createManufacturerService } = require('./bookstore-wholesale/manufacturer-service');
const { createManufacturerMiddleware } = require('./bookstore-wholesale/manufacturer-endpoints');

// db is the existing SQLite DatabaseSync connection.
initializeWholesale(db);
const manufacturerService = createManufacturerService(db);
// resolveVerifiedRole is supplied by Task 1 integration. It must return the
// exact role name of the authenticated user, or undefined if not logged in.
app.use(createManufacturerMiddleware(manufacturerService, resolveVerifiedRole));
```

Adjust require paths to the actual repository layout. The existing connection must have foreign keys enabled; initialize outside an open transaction. Confirm that no existing tables or views use these names with conflicting definitions. This is an integration example, not a tested patch to Task 1. Connect to verified roles via Task 1's actual middleware and permission rules, not a role field or an arbitrary header. Existing task files are not needed to run this package. The production browser interface must use Task 1 authentication instead of the demo token field.

## PostgreSQL option

`schema.postgresql.sql` is an alternative DDL design for a future PostgreSQL database. It has the same table relationships and a subtotal view, with PostgreSQL types. It is not needed for the local demo. The JS repository uses SQLite and would need a PostgreSQL driver and query adaptation before switching databases. PostgreSQL execution and live Task 1 integration have not been tested.

## GitHub submission

Upload this entire `bookstore-wholesale` source folder: SQL schemas, JS modules, `public/`, `test/`, `package.json`, `package-lock.json`, `.gitignore`, `README.md`, and `TESTING.md`. Do not upload `wholesale.db`, other database files, tokens, `.env`, or `node_modules`. Do not replace Task 1 or Task 3 files.
