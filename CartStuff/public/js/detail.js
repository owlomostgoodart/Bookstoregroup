import { loadBooks, findBook, formatPrice, readFilters, filterParams } from './catalog.js';
import { element, makeCover, makeStock } from './ui.js';
import { makeAddButton, updateBadge } from './cart.js';

updateBadge();

const params = new URLSearchParams(location.search);
const filters = filterParams(readFilters(params)).toString();
document.getElementById('back').href = filters ? `/?${filters}` : '/';
const status = document.getElementById('status');
const detail = document.getElementById('detail');
const missing = document.getElementById('missing');

function showBook(book) {
  document.title = `${book.title} | Bookstore`;
  const info = element('div', 'detail-info');
  info.append(element('p', 'eyebrow', book.genre), element('h1', '', book.title), element('p', 'detail-author', `By ${book.author}`));
  const pricing = element('div', 'detail-price');
  pricing.append(element('strong', 'price', formatPrice(book.price)), makeStock(book));
  info.append(pricing, element('h2', '', 'About this book'), element('p', 'description', book.description));
  const specs = element('dl', 'specs');
  for (const [name, value] of [['Book ID', book.id], ['Author', book.author], ['Genre', book.genre], ['Format', book.format], ['Pages', book.pages]]) {
    specs.append(element('dt', '', name), element('dd', '', value));
  }
  info.append(specs, makeAddButton(book, document.getElementById('cart-message')),
    element('p', 'detail-note', 'Sample inventory and demo checkout. No real payments are processed.'));
  detail.append(makeCover(book), info);
  detail.hidden = false;
}

try {
  const book = findBook(await loadBooks(), params.get('id'));
  if (book) showBook(book);
  else missing.hidden = false;
  status.hidden = true;
} catch (error) {
  status.hidden = true;
  document.getElementById('missing-title').textContent = 'Unable to load book';
  document.getElementById('missing-message').textContent = 'Refresh the page to try again.';
  missing.hidden = false;
  console.error(error);
}
