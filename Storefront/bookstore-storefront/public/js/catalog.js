// Keep catalog operations separate from the page so they can be tested independently.
export async function loadBooks() {
  const response = await fetch('/data/books.json');
  if (!response.ok) throw new Error('Unable to load catalog.');
  const books = await response.json();
  if (!Array.isArray(books)) throw new Error('Invalid catalog response.');
  return books;
}

const normalize = value => String(value ?? '').trim().toLowerCase();

export function filterBooks(books, { search = '', author = '', genre = '' } = {}) {
  const terms = normalize(search).split(/\s+/).filter(Boolean);
  return books.filter(book => {
    const searchable = normalize(`${book.title} ${book.author} ${book.genre}`);
    return terms.every(term => searchable.includes(term)) &&
      (!author || normalize(book.author) === normalize(author)) &&
      (!genre || normalize(book.genre) === normalize(genre));
  });
}

export function getOptions(books, field) {
  return [...new Set(books.map(book => book[field]))].sort((a, b) => a.localeCompare(b));
}

export function findBook(books, id) {
  return books.find(book => book.id === id);
}

export function formatPrice(price) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(price);
}

export function stockLabel(stock) {
  return stock > 0 ? 'In stock' : 'Out of stock';
}

export function readFilters(params) {
  return { search: params.get('search') || '', author: params.get('author') || '', genre: params.get('genre') || '' };
}

export function filterParams(filters) {
  const params = new URLSearchParams();
  for (const key of ['search', 'author', 'genre']) {
    if (filters[key]) params.set(key, filters[key]);
  }
  return params;
}
