import { stockLabel } from './catalog.js';

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Text-only sample covers avoid external image dependencies.
export function makeCover(book) {
  const genres = { Fantasy: 'fantasy', 'Science Fiction': 'science', Mystery: 'mystery', Nonfiction: 'nonfiction', Romance: 'romance' };
  const cover = element('div', `book-cover ${genres[book.genre] || 'other'}`);
  cover.setAttribute('aria-hidden', 'true');
  cover.append(element('span', 'cover-genre', book.genre), element('span', 'cover-title', book.title), element('span', 'cover-author', book.author));
  return cover;
}

export function makeStock(book) {
  return element('span', `stock ${book.stock > 0 ? 'available' : 'unavailable'}`, stockLabel(book.stock));
}
