# Automated test results

Executed with Node.js v22.16.0 using `npm test` against an in-memory SQLite database and a real local HTTP test server. No existing bookstore component or external database was required.

| Test | Result |
|---|---|
| Anonymous 401 and Customer 403 | Pass |
| Admin creates and Staff reads | Pass |
| Manager edits and Staff write attempts are denied | Pass |
| Input validation and duplicate name rejection | Pass |
| Deactivation, retained purchase history and reactivation | Pass |
| Order subtotal, foreign keys, status and quantity constraints | Pass |
| Malformed JSON rejected | Pass |

**Total: 7 passed, 0 failed.**

Node may display an experimental SQLite warning; it did not prevent the tests from passing. The automated tests cover the local HTTP API and SQLite schema, not visual browser behavior, PostgreSQL, or integrated Task 1 sessions. Run the manual steps in README.md for your own screenshots.
