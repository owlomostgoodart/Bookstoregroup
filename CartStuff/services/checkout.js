import { randomUUID } from 'node:crypto';

export class CheckoutError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const fail = (status, message) => { throw new CheckoutError(status, message); };
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const hasOnly = (value, keys) => isObject(value) && Object.keys(value).every(key => keys.includes(key));

function field(value, label, max = 100) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max ||
      /[\u0000-\u001f\u007f]/.test(value)) fail(400, `Enter a valid ${label}.`);
  return value.trim();
}

function customerFields(customer) {
  if (!hasOnly(customer, ['name', 'email', 'address', 'city', 'state', 'zip'])) {
    fail(400, 'Enter valid customer and delivery information.');
  }
  const name = field(customer.name, 'name');
  const email = field(customer.email, 'email address', 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email address.');
  const address = field(customer.address, 'street address', 160);
  const city = field(customer.city, 'city');
  const state = field(customer.state, 'state', 2).toUpperCase();
  if (!/^[A-Z]{2}$/.test(state)) fail(400, 'Enter a two-letter state code.');
  const zip = field(customer.zip, 'ZIP code', 10);
  if (!/^\d{5}(-\d{4})?$/.test(zip)) fail(400, 'Enter a valid ZIP code.');
  return { name, email, address, city, state, zip };
}

// Sample stock and orders are held in memory for standalone testing.
export function createCheckoutService(seedBooks) {
  const books = structuredClone(seedBooks);
  const orders = new Map();

  function catalog() {
    return structuredClone(books);
  }

  function checkout(input) {
    if (!hasOnly(input, ['requestId', 'items', 'customer', 'paymentMethod'])) {
      fail(400, 'Invalid checkout request.');
    }
    const { requestId, items, paymentMethod } = input;
    if (typeof requestId !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
      fail(400, 'A valid checkout request ID is required.');
    }
    if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
      fail(400, 'Your cart must contain at least one book and no more than 50 different books.');
    }
    const customer = customerFields(input.customer);
    if (!['pay-on-delivery', 'demo-card'].includes(paymentMethod)) {
      fail(400, 'Select a valid demo payment method.');
    }

    const quantities = new Map();
    for (const item of items) {
      if (!hasOnly(item, ['bookId', 'quantity']) || typeof item.bookId !== 'string' ||
          !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
        fail(400, 'Each cart item needs a valid book ID and quantity from 1 to 99.');
      }
      if (quantities.has(item.bookId)) fail(400, 'Duplicate books are not allowed in a checkout request.');
      quantities.set(item.bookId, item.quantity);
    }

    // A repeated request with the same contents returns the original receipt.
    const fingerprint = JSON.stringify({
      items: [...quantities].sort(([a], [b]) => a.localeCompare(b)), customer, paymentMethod
    });
    const existing = orders.get(requestId);
    if (existing) {
      if (existing.fingerprint !== fingerprint) fail(409, 'This checkout request ID has already been used.');
      return { receipt: structuredClone(existing.receipt), replayed: true };
    }

    const lines = [];
    for (const [bookId, quantity] of quantities) {
      const book = books.find(entry => entry.id === bookId);
      if (!book) fail(400, 'A book in your cart is not in the catalog.');
      if (quantity > book.stock) fail(409, `Only ${book.stock} copies of "${book.title}" are available.`);
      const unitPriceCents = Math.round(book.price * 100);
      lines.push({ bookId, title: book.title, quantity, unitPriceCents,
        lineTotalCents: unitPriceCents * quantity });
    }
    const totalCents = lines.reduce((total, line) => total + line.lineTotalCents, 0);
    const receipt = {
      orderId: randomUUID(), status: 'DEMO_ORDER_CREATED', items: lines,
      totalCents, currency: 'USD', paymentMethod, paymentProcessed: false
    };
    // Validate the complete order before changing stock. No asynchronous work
    // occurs between the stock check and update in this local process.
    for (const line of lines) {
      books.find(book => book.id === line.bookId).stock -= line.quantity;
    }
    orders.set(requestId, { fingerprint, customer, receipt });
    return { receipt: structuredClone(receipt), replayed: false };
  }

  return { catalog, checkout };
}
