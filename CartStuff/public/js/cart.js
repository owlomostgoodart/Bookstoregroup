const KEY = 'bookstore-cart-v1';

// Store only book IDs and quantities in the browser, not customer information.
export function normalizeCart(value) {
  if (!Array.isArray(value)) return [];
  const result = new Map();
  for (const item of value) {
    if (typeof item?.bookId === 'string' && item.bookId.length <= 80 &&
        Number.isSafeInteger(item.quantity) && item.quantity > 0 && item.quantity <= 99 &&
        !result.has(item.bookId) && result.size < 50) {
      result.set(item.bookId, { bookId: item.bookId, quantity: item.quantity });
    }
  }
  return [...result.values()];
}

export function loadCart() {
  try { return normalizeCart(JSON.parse(sessionStorage.getItem(KEY) || '[]')); }
  catch { return []; }
}

export function saveCart(cart) {
  sessionStorage.setItem(KEY, JSON.stringify(normalizeCart(cart)));
  updateBadge();
}

export function setQuantity(cart, book, quantity) {
  if (!Number.isSafeInteger(quantity) || quantity < 0 ||
      (quantity > 0 && (quantity > book.stock || quantity > 99))) {
    throw new Error(`Only ${book.stock} copies of "${book.title}" are available.`);
  }
  const next = normalizeCart(cart).filter(item => item.bookId !== book.id);
  if (quantity > 0) {
    if (next.length >= 50) throw new Error('Your cart can hold up to 50 different books.');
    next.push({ bookId: book.id, quantity });
  }
  return next;
}

export function getCartSummary(cart, books) {
  const lines = normalizeCart(cart).map(item => {
    const book = books.find(entry => entry.id === item.bookId);
    const available = Boolean(book && item.quantity <= book.stock);
    const unitPriceCents = book ? Math.round(book.price * 100) : 0;
    return { ...item, book, available, unitPriceCents, lineTotalCents: unitPriceCents * item.quantity };
  });
  return { lines, itemCount: lines.reduce((n, line) => n + line.quantity, 0),
    totalCents: lines.reduce((n, line) => n + line.lineTotalCents, 0),
    canCheckout: lines.length > 0 && lines.every(line => line.available) };
}

export function updateBadge() {
  const count = loadCart().reduce((total, item) => total + item.quantity, 0);
  const badge = document.querySelector('#cart-count');
  if (badge) badge.textContent = String(count);
}

export function makeAddButton(book, message) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'primary add-button';
  button.disabled = book.stock === 0;
  button.textContent = book.stock > 0 ? 'Add to cart' : 'Out of stock';
  button.setAttribute('aria-label', book.stock > 0 ? `Add ${book.title} to cart` : `${book.title} is out of stock`);
  button.addEventListener('click', () => {
    try {
      const cart = loadCart();
      const current = cart.find(item => item.bookId === book.id)?.quantity || 0;
      saveCart(setQuantity(cart, book, current + 1));
      message.textContent = `Added "${book.title}" to your cart.`;
    } catch (error) {
      message.textContent = error.message;
    }
  });
  return button;
}
