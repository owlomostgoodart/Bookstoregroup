import { loadBooks, filterBooks, getOptions, formatPrice, readFilters, filterParams } from './catalog.js';
import { element, makeCover, makeStock } from './ui.js';
import { makeAddButton, updateBadge } from './cart.js';

updateBadge();
const cartMessage = document.getElementById('cart-message');

const form = document.getElementById('filters');
const search = document.getElementById('search');
const author = document.getElementById('author');
const genre = document.getElementById('genre');
const grid = document.getElementById('books');
const status = document.getElementById('status');
const empty = document.getElementById('empty');
let books = [];
let ready = false;

function populate(select, field) {
  for (const value of getOptions(books, field)) select.add(new Option(value, value));
}

function restoreFilters() {
  const values = readFilters(new URLSearchParams(location.search));
  search.value = values.search;
  author.value = values.author;
  genre.value = values.genre;
  if (author.selectedIndex === -1) author.value = '';
  if (genre.selectedIndex === -1) genre.value = '';
}

function render() {
  if (!ready) return;
  const filters = { search: search.value.trim(), author: author.value, genre: genre.value };
  const matches = filterBooks(books, filters);
  const params = filterParams(filters);
  const query = params.toString();
  history.replaceState(null, '', location.pathname + (query ? `?${query}` : ''));
  status.textContent = `${matches.length} of ${books.length} books shown`;
  grid.replaceChildren();
  empty.hidden = matches.length !== 0;

  for (const book of matches) {
    const card = element('article', 'book-card');
    const link = element('a', 'book-link');
    const detailParams = filterParams(filters);
    detailParams.set('id', book.id);
    link.href = `/detail.html?${detailParams}`;
    const cover = makeCover(book);
    const content = element('div', 'book-content');
    const title = element('h3', '', book.title);
    content.append(element('p', 'genre', book.genre), title, element('p', 'author', book.author));
    const meta = element('div', 'book-meta');
    meta.append(element('strong', 'price', formatPrice(book.price)), makeStock(book));
    content.append(meta, element('span', 'details-label', 'View details →'));
    link.append(cover, content);
    card.append(link, makeAddButton(book, cartMessage));
    grid.append(card);
  }
}

function clearFilters() {
  form.reset();
  render();
  search.focus();
}

form.addEventListener('submit', event => { event.preventDefault(); render(); });
search.addEventListener('input', render);
author.addEventListener('change', render);
genre.addEventListener('change', render);
document.getElementById('clear').addEventListener('click', clearFilters);
document.getElementById('empty-clear').addEventListener('click', clearFilters);

try {
  books = await loadBooks();
  populate(author, 'author');
  populate(genre, 'genre');
  restoreFilters();
  ready = true;
  render();
} catch (error) {
  status.textContent = 'The catalog could not be loaded. Refresh the page to try again.';
  console.error(error);
}
