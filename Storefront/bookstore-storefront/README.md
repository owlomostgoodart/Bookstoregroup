# Bookstore Project - Customer Storefront

## Project overview

For this part of the CS492 bookstore project, my task was to build the customer-facing side of the bookstore system. The idea is to give customers a way to browse the books available, search for a specific book, filter by author or genre, and view more information about a book before deciding whether they are interested in it.

I used HTML, CSS, and JavaScript for the storefront and Node.js to run it locally. For now, the catalog contains 12 fictional books with different authors, genres, prices, and stock amounts. I used sample data so that this part of the project could be built and tested on its own without needing the group's inventory database to be connected.

## What the storefront can do

- Display the books in the catalog, along with their prices and stock availability.
- Search for books by title, author, or genre without having to worry about capitalization.
- Filter by author, genre, or both, while also using the search field if needed.
- Open an individual book page to view its description, price, availability, format, and number of pages.
- Return to the catalog without losing the search or filters that were previously selected.
- Clear the filters to bring back the full catalog and display a message when no books match the search.

## Running the project in VS Code

Node.js version 18 or later is needed to run this project. No additional packages need to be installed.

1. Extract the ZIP file and open the `bookstore-storefront` folder in VS Code.
2. Open the terminal by going to Terminal > New Terminal. Make sure the terminal is in the folder containing `package.json`.
3. Run the following command in PowerShell:

   ```powershell
   npm.cmd start
   ```

4. Open http://localhost:3000 in a web browser. The terminal needs to remain running while using the storefront. Press Ctrl+C when finished to stop the server.
5. To run the automated tests, open a second terminal in the same folder and enter:

   ```powershell
   npm.cmd test
   ```

I used `npm.cmd` instead of `npm` in PowerShell to avoid running into issues with the Windows script execution policy. In Command Prompt, `npm start` and `npm test` can also be used. To check the installed version of Node.js, run `node --version`.

If port 3000 is already being used by another part of the bookstore project, the storefront can be started on a different port:

```powershell
$env:PORT=3001; npm.cmd start
```

Then open http://localhost:3001 instead.

## Files included

| File | What it is used for |
| --- | --- |
| `public/index.html` | Main storefront, including the search and filter options. |
| `public/detail.html` | Individual book detail page. |
| `public/css/style.css` | Layout, colors, and styling for different screen sizes. |
| `public/data/books.json` | Sample book inventory used for testing. |
| `public/js/catalog.js` | Loads the books and handles searching, filtering, book lookup, pricing, and stock labels. |
| `public/js/storefront.js` | Displays the catalog and handles search and filter changes. |
| `public/js/detail.js` | Displays the selected book and handles returning to the catalog. |
| `public/js/ui.js` | Shared functions used to display information on the pages. |
| `server.js` | Runs the storefront locally using Node.js. |
| `tests/catalog.test.js` | Automated tests for the catalog functionality. |
| `package.json` | Contains the commands used to start and test the project. |
| `.gitignore` | Keeps unnecessary local files out of GitHub. |
| `README.md` | Information on the project and how to run it. |

## Testing - December 12, 2026

I tested the storefront in my browser and ran the automated tests through the VS Code terminal. I wanted to make sure that the search and filters worked on their own as well as together. I also tested a combination of filters that I knew would not return any books to see how the storefront would handle it.

| Test | Actual result | Status |
| --- | --- | --- |
| Open the storefront | All 12 books were displayed. | Passed |
| Search for Lantern | The Lantern Archive was the only result. | Passed |
| Filter by Mara Ellis | Two books were displayed. | Passed |
| Filter by Mystery | Two books were displayed. | Passed |
| Filter by Nora Reed and Mystery | Two matching books were displayed. | Passed |
| Filter by Lena Brooks and Mystery | Zero books were displayed. | Passed |
| Check the empty results message | No books found was displayed. | Passed |
| Open The Midnight Platform | Correct book information, price of $15.50, and in-stock status were displayed. | Passed |
| Return to the catalog | Nora Reed and Mystery remained selected. | Passed |
| Clear filters | Both filters reset and all 12 books were displayed again. | Passed |

The automated test results from my VS Code terminal were 12 passed, 0 failed, and 0 skipped. Screenshots were taken of the browser tests and the terminal results.

The automated tests also cover case-insensitive searching, searching by author and genre, combining search with both filters, unknown book IDs, and keeping filter selections. Additional browser checks can be done by opening `/detail.html?id=invalid`, testing the Show all books button, trying a search with both filters active, and viewing the storefront on a smaller screen. These specific browser checks have not been confirmed by the screenshots from this test session.

## Security and connecting to the group project

Security still needs to be considered even though this part of the project is mostly what the customer sees. The storefront displays book information as text rather than inserting catalog values as HTML. The local server also uses basic security headers and only accepts GET and HEAD requests. Form labels, keyboard focus styles, and messages for loading, empty results, and missing books are included to make the storefront easier to use.

Once the group's inventory service is ready, the sample data request in the `loadBooks()` function within `public/js/catalog.js` can be replaced with the approved read-only catalog API. Both the storefront and book detail page use this function, so the same inventory information can be used by both pages.

The current catalog expects each book to have an `id` (string), `title`, `author`, `genre`, `price` (number in USD), `stock` (nonnegative integer), `format`, `pages`, and `description`. The field names and ID types may need to be adjusted depending on how the group sets up the inventory service.

Only information that customers need to see should be returned by the API. Database credentials, private inventory information, and permission checks should remain on the backend. The local server is meant for development and testing, not for use as a production server.

Shopping cart, checkout, payments, customer login, and inventory updates were not included as they are outside the scope of this particular task.

## Uploading to GitHub

The entire `bookstore-storefront` folder can be uploaded to the location or branch agreed on by the group. This includes the `public` and `tests` folders, `server.js`, `package.json`, `.gitignore`, and this README file. There is no need to upload a `node_modules` folder, credentials, or other local files. The storefront should be kept separate from the other completed components until the group is ready to bring them together.

At this point, the storefront is complete as a standalone component. The remaining work is to connect it to the group's inventory service and test it as part of the full bookstore system.
