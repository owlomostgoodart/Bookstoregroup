# CS492 Bookstore Project - TASK-205

## Project overview

For this part of the bookstore project, my task was to implement the shopping cart and online customer order checkout REST API. I used the storefront from TASK-204 instead of starting over. Customers can still search for books, filter by author or genre, and view book details. They now have the option to add books to a cart and place a demo order.

The project uses HTML, CSS, JavaScript, and Node.js. It still uses the same 12 sample books from the storefront. The cart keeps track of book IDs and quantities while the customer navigates within the same browser tab or refreshes the page. The checkout information is sent to the server when the order is placed.

## What is included

- Add books to the cart from the catalog or from an individual book page.
- Change quantities, remove books, clear the cart, and view the order total.
- Prevent adding out-of-stock books and quantities above the available stock.
- Enter sample customer information, a delivery address, and a demo payment choice.
- Send the checkout request to the REST API for validation.
- Recalculate the price using the server's catalog instead of trusting the browser's price.
- Create a demo order and reduce the sample stock only after the entire order passes validation.
- Display a confirmation and order ID and clear the cart after a successful checkout.
- Keep the cart if the order fails so the customer can make changes and try again.

## Running the project in VS Code

Node.js version 18 or later is needed. No additional packages need to be installed.

1. Extract the ZIP file and open the folder containing `package.json` in VS Code. For my testing, I renamed the extracted folder to `CartStuff`.
2. Go to Terminal > New Terminal. Make sure the terminal is in the folder that contains `package.json`.
3. If the TASK-204 server is still running, stop it with Ctrl+C first.
4. Run the following command in the VS Code PowerShell terminal:

   ```powershell
   npm.cmd start
   ```

5. Open http://localhost:3000 in a web browser. Keep the terminal running while using the site.
6. To run the automated tests, open a second terminal in the same folder and use:

   ```powershell
   npm.cmd test
   ```

The server can be stopped by pressing Ctrl+C. Restarting it will reset the sample inventory and previous demo orders. If port 3000 is already being used, the following also works:

```powershell
$env:PORT=3001; npm.cmd start
```

Open http://localhost:3001 instead. Use the same address when switching between the catalog, book details and shopping cart.

## Files included

| File | What it is used for |
| --- | --- |
| public/index.html | Customer storefront with search, filters, and Add to cart buttons. |
| public/detail.html | Information for an individual book with an Add to cart button. |
| public/cart.html | Shopping cart, checkout form, and order confirmation. |
| public/css/style.css | Styling for the storefront, cart, and checkout. |
| public/data/books.json | The same sample inventory from TASK-204. |
| public/js/catalog.js | Loads the catalog from the REST API and handles searching, filtering, and book lookup. |
| public/js/storefront.js | Displays the storefront and provides the Add to cart buttons. |
| public/js/detail.js | Displays the book details and Add to cart button. |
| public/js/ui.js | Shared storefront display functions. |
| public/js/cart.js | Handles cart state, quantities, totals, and cart buttons. |
| public/js/cart-page.js | Displays the cart and sends checkout information to the REST API. |
| services/checkout.js | Validates orders, calculates totals, records orders, and updates the sample stock on the server. |
| server.js | Runs the local website and handles REST API requests. |
| tests/catalog.test.js | The original TASK-204 catalog tests. |
| tests/cart.test.js | Tests cart state, quantity changes, and order totals. |
| tests/checkout.test.js | Tests the checkout service through actual HTTP requests to the local server. |
| package.json | Contains the commands needed to run the site and tests. |
| .gitignore | Keeps unnecessary local files out of GitHub. |
| README.md | Project information, testing steps, and setup. |

## REST API

| Request | Purpose |
| --- | --- |
| GET /api/books | Returns the catalog with the current sample stock. |
| POST /api/checkout | Validates the customer and cart, creates an order, and returns a confirmation. |

The checkout request includes a unique request ID, a list of book IDs and quantities, the customer's fictional delivery information, and the selected demo payment method. Prices are not sent by the customer. The server looks up the books and calculates the actual total in cents to avoid rounding issues.

The API returns 201 when an order is created. A repeated identical request ID returns the original receipt with a 200 response instead of placing the order twice. An invalid request returns 400, and an inventory conflict returns 409. It also rejects unsupported request methods, oversized requests, invalid JSON, and cross-origin submissions.

The confirmation returns an order ID, item details, the order total, and a demo order status. No customer address or card information is included in that response.

## Automated testing - December 19, 2026

I ran the automated tests on my computer through the VS Code terminal using `npm.cmd test`. All 36 tests passed, with 0 failed, 0 skipped, and 0 cancelled. The original TASK-204 tests were kept in place to make sure the changes made for the shopping cart did not interfere with the catalog.

| Test area | Passed | Failed |
| --- | ---: | ---: |
| TASK-204 catalog | 12 | 0 |
| Cart state and totals | 7 | 0 |
| REST API, checkout, and HTTP serving | 17 | 0 |
| Total | 36 | 0 |

The automated tests covered cart quantities, order totals, successful checkout, insufficient stock, empty carts, invalid customer details and payment options, client-supplied prices or card information, duplicate checkout requests, competing orders, and API error responses. The tests use separate local server instances so they do not change the inventory used for browser testing.

## Browser testing - December 19, 2026

For the browser testing I used The Clockmaker's Clue and Orbit of Glass. I wanted to make sure that adding books, changing the quantity, removing a book, and placing an order all worked correctly. I also tried increasing the quantity above the available stock to see if the cart would allow it.

| Test | Actual result | Status |
| --- | --- | --- |
| Add books to the cart | The Clockmaker's Clue and Orbit of Glass were added. The cart showed 2 items and a total of $37.98. | Passed |
| Change book quantity | The quantity of The Clockmaker's Clue was increased to 2. The cart showed 3 items and a total of $52.97. | Passed |
| Validate inventory availability | The Clockmaker's Clue could not be increased beyond 5 copies, which was the available stock. With Orbit of Glass still in the cart, the total was $97.94 for 6 books. | Passed |
| Remove a book | Orbit of Glass was removed. Five copies of The Clockmaker's Clue remained in the cart, with a total of $74.95. | Passed |
| Complete checkout | The demo order was placed successfully. The confirmation displayed a unique order ID, 5 books ordered, and a total of $74.95. | Passed |
| Reset cart after checkout | The cart count changed to 0 once the order was completed. | Passed |

Screenshots were taken of the shopping cart, changes to the quantities and order total, the inventory limit, the removal of a book, the successful order confirmation, and the VS Code test results. The inventory limit worked as expected even though the quantity control prevented me from increasing the number past 5 rather than allowing the higher number and displaying an error.

The checkout was completed using the demo checkout form. The screenshots confirm the successful order, but do not separately show the completed delivery form, the cart after refreshing the page, or the stock count after the purchase. Server-side stock updates and invalid customer information are covered by the automated tests.

If additional testing is needed, restart the server to reset the sample inventory and clear the browser cart separately. Use fictional customer details only.

## Security and connecting to the group project

This part of the project is still a standalone demo. The cart only stores book IDs and quantities in browser session storage. Customer information is validated on the server and kept with the demo order in memory until the server is restarted. The server does not accept actual card data or process payments. The sample payment choices are for testing only.

The server is limited to the local computer. It rejects cross-origin checkout requests and validates order quantities, customer fields, book IDs, payment choices, and the available stock before creating an order. The server also rejects client-supplied prices and uses the catalog to calculate order totals.

The remaining work is to integrate the checkout API with the group's inventory, sales, customer authentication, and database services. A shared database transaction must be used to create an order and update inventory together in the integrated system. The team's TLS, authorization, field-level encryption, payment processor, and notification functionality are separate components that need to be connected and tested. The standalone demo does not calculate shipping or taxes, retain orders across server restarts, or send real emails. Repeat-request protection lasts for the running server; retrying the same submission from the same checkout page reuses its request ID.

## Uploading to GitHub

Upload the entire extracted project folder (named `CartStuff` on my computer) to the location or branch agreed on by the group. It contains the updated storefront and all files needed to run and test TASK-205. Keep the TASK-204 submission as a separate copy if it is needed for grading. Do not overwrite the group's integrated project without coordinating the merge.

There is no need to upload `node_modules` or personal information. For the school portal, the project ZIP should include the code, updated README, sample data, server, and automated tests. The testing screenshots can be included separately as evidence of the testing completed.
