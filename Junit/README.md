# Bookstore System – Unit Testing (Option 2)

CS492 – Bookstore Group Project

For this part of the project, I focused on testing the authentication, role-based access control (RBAC), and inventory portions of the bookstore system. Since the previous code was written using JavaScript and Node.js, I went with the Node.js Test Runner rather than JUnit 5. This allows us to test the code we already have without having to rewrite the other portions of the project.

Node.js has its own version of exception testing. `assert.throws()` is used when a function throws an error, while `assert.rejects()` is used when an asynchronous operation is rejected. These serve a similar purpose to JUnit's `assertThrows()`, though they are not JUnit 5. If JUnit 5 is a required part of the assignment, this change will need to be approved.

## Where the files go

Once the ZIP file is extracted, add the following files to the `test` folders of the projects we already have.

| File | Where to place it |
| --- | --- |
| `authService.test.js` | `bookstore-rbac/test/` |
| `rbacPermission.test.js` | `bookstore-rbac/test/` |
| `inventoryService.test.js` | `bookstore-inventory/test/` |

There is no need to remove the tests that are already there or replace either `package.json` file. The inventory ZIP extracts directly into the folder selected, so the name of that folder may be different. What matters is that the `test` folder is next to `package.json` and `src`. For the authentication project, the `test` folder should be next to `package.json`, `server.js`, `database.js`, and `passwords.js`. The two projects use different JavaScript module formats, so keep their package files separate for now.

## Running the tests in VS Code

Node.js 22.13 or newer is needed. There is no need to install Java, Maven, or JUnit for this portion.

1. Open the existing authentication folder in VS Code by going to File > Open Folder.
2. Open the terminal by going to Terminal > New Terminal.
3. Run the following commands:

   ```powershell
   node -v
   npm install
   npm test
   ```

4. Repeat these steps for the inventory folder.

If PowerShell gives an error about running npm scripts, use `npm.cmd install` and `npm.cmd test` instead. Both projects already have `node --test` set up under `npm test`.

If we only want to run the new tests, use the following commands from the appropriate project folder:

Authentication:

```powershell
node --test test/authService.test.js test/rbacPermission.test.js
```

Inventory:

```powershell
node --test test/inventoryService.test.js
```

The nice thing about these tests is that we do not need to have the website or PostgreSQL running. The tests use temporary data, in-memory SQLite databases, a mock inventory repository, and temporary local HTTP servers. There is no need to create an admin account or set up a `.env` file for these tests. A warning about SQLite being experimental may appear; this does not necessarily mean a test failed.

## What is being tested?

- `authService.test.js` – Four tests covering BCrypt password hashing and verification, invalid input, email normalization, and login/profile requests. Our authentication code does not have a separate AuthService class, so the tests use the existing `passwords.js` and `server.js` files.
- `rbacPermission.test.js` – Three tests covering the permissions of Admin, Manager, Staff, and Customer, invalid roles using `assert.throws()`, and the actual permission endpoint. The endpoint should return 200 for allowed access, 403 for denied access, 401 when not logged in, and 404 for an unknown permission. A test-only helper turns unsuccessful HTTP responses into rejected promises so `assert.rejects()` can check them; the server itself returns HTTP errors rather than throwing them.
- `inventoryService.test.js` – Six tests covering adding, viewing, updating, and deleting books, as well as zero stock, invalid input, duplicate ISBNs, and missing books. Three additional TODO cases are left for testing RBAC once it has been connected to the inventory routes.

## Testing results and what still needs to be done

The initial test run against the original December 5 code using Node.js 22.16.0 had eight passing tests (six inventory tests and two database permission tests). Four authentication tests and one HTTP permission test still need to be run locally because Express and bcryptjs were unavailable in the test environment. The three TODO cases are not counted as passing tests. No original production code was changed.

Something we still need to consider is how the two portions of the project work together. The authentication portion has a demonstration permission check at `/api/access/update_inventory`, but the inventory service and routes do not yet use that check. Before making the inventory routes available to users, we need to enforce authentication and inventory permissions on the server for any changes to inventory. We should not rely on a role passed in from the browser. Once that is in place, the three TODO cases can be replaced with actual tests to make sure unauthorized users cannot add, update, or delete books.

These tests are a starting point. They do not confirm that the live PostgreSQL connection or the website works as expected. Those will need to be tested separately.

## Uploading to GitHub

Add the three new test files and this README (save it as `TESTING.md` if there is already a README in the project). Keep the existing code and tests. Do not upload `node_modules`, `.env`, database passwords, or any private database files.
