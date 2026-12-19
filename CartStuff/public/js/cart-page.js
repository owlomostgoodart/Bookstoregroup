import { loadBooks, formatPrice } from './catalog.js';
import { element } from './ui.js';
import { loadCart, saveCart, setQuantity, getCartSummary, updateBadge } from './cart.js';

const status = document.querySelector('#status');
const layout = document.querySelector('#cart-layout');
const items = document.querySelector('#cart-items');
const empty = document.querySelector('#empty-cart');
const form = document.querySelector('#checkout-form');
const submit = document.querySelector('#checkout-button');
const error = document.querySelector('#checkout-error');
const clear = document.querySelector('#clear-cart');
let books = [];
let pending = false;
let attempt = null;

function render() {
  const summary = getCartSummary(loadCart(), books);
  updateBadge();
  layout.hidden = summary.lines.length === 0;
  empty.hidden = summary.lines.length !== 0;
  status.textContent = `${summary.itemCount} item(s) in your cart`;
  items.replaceChildren();
  for (const line of summary.lines) {
    const row = element('article', 'cart-item');
    const title = element('div', 'cart-book');
    title.append(element('h3', '', line.book?.title || 'Unavailable book'),
      element('p', '', line.book ? `${formatPrice(line.unitPriceCents / 100)} each` : 'No longer in catalog'));
    if (!line.available) title.append(element('p', 'error-message', `Only ${line.book?.stock || 0} copies available. Update or remove this item.`));
    const quantity = element('input', 'cart-quantity');
    quantity.type = 'number';
    quantity.min = '1';
    quantity.max = String(Math.min(line.book?.stock || 0, 99));
    quantity.value = String(line.quantity);
    quantity.disabled = pending || !line.book?.stock;
    quantity.setAttribute('aria-label', `Quantity for ${line.book?.title || line.bookId}`);
    quantity.addEventListener('change', () => {
      try {
        if (!quantity.value || Number(quantity.value) < 1) throw new Error('Enter a quantity of at least 1, or use Remove.');
        saveCart(setQuantity(loadCart(), line.book, Number(quantity.value)));
        attempt = null;
        error.textContent = '';
      } catch (err) {
        error.textContent = err.message;
      }
      render();
    });
    const remove = element('button', 'secondary remove-button', 'Remove');
    remove.type = 'button';
    remove.disabled = pending;
    remove.setAttribute('aria-label', `Remove ${line.book?.title || line.bookId}`);
    remove.addEventListener('click', () => {
      saveCart(loadCart().filter(item => item.bookId !== line.bookId));
      attempt = null;
      error.textContent = '';
      render();
    });
    const controls = element('div', 'cart-controls');
    const label = element('label', 'quantity-label', 'Qty');
    label.append(quantity);
    controls.append(label, element('strong', 'line-total', formatPrice(line.lineTotalCents / 100)), remove);
    row.append(title, controls);
    items.append(row);
  }
  document.querySelector('#total').textContent = formatPrice(summary.totalCents / 100);
  submit.disabled = pending || !summary.canCheckout;
  clear.disabled = pending;
  for (const field of form.querySelectorAll('input, select')) field.disabled = pending;
}

clear.addEventListener('click', () => {
  saveCart([]);
  attempt = null;
  error.textContent = '';
  render();
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (pending || !getCartSummary(loadCart(), books).canCheckout) return;
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const customer = Object.fromEntries(['name', 'email', 'address', 'city', 'state', 'zip'].map(key => [key, data.get(key)]));
  const payload = { items: loadCart(), customer, paymentMethod: data.get('paymentMethod') };
  const signature = JSON.stringify(payload);
  // Reuse the same ID when retrying an unchanged submission on this page.
  if (!attempt || attempt.signature !== signature) attempt = { signature, requestId: crypto.randomUUID() };
  pending = true;
  error.textContent = '';
  render();
  submit.textContent = 'Placing order…';
  let succeeded = false;
  try {
    const response = await fetch('/api/checkout', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, requestId: attempt.requestId })
    });
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 409) {
        try { books = await loadBooks(); } catch { /* Keep the last known catalog. */ }
      }
      throw new Error(result.error || 'Unable to place order.');
    }
    saveCart([]);
    form.reset();
    attempt = null;
    succeeded = true;
    layout.hidden = true;
    empty.hidden = true;
    status.textContent = 'Demo checkout completed.';
    document.querySelector('#order-id').textContent = result.orderId;
    document.querySelector('#order-total').textContent = formatPrice(result.totalCents / 100);
    document.querySelector('#order-count').textContent = result.items.reduce((n, line) => n + line.quantity, 0);
    const confirmation = document.querySelector('#confirmation');
    confirmation.hidden = false;
    confirmation.focus();
  } catch (err) {
    error.textContent = err.message === 'Failed to fetch' ?
      'Could not reach the server. Keep this page open and retry the same checkout.' : err.message;
  } finally {
    pending = false;
    submit.textContent = 'Place demo order';
    if (!succeeded) render();
  }
});

try {
  books = await loadBooks();
  render();
} catch {
  status.textContent = 'Unable to load your cart. Refresh the page to try again.';
}
