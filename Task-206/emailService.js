/**
 * Basic email format check for notification routing.
 */
function isValidEmail(email) {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Formats an itemized summary string for plain-text emails.
 */
function formatItemsText(items = []) {
  return items
    .map((item) => {
      const title = item.title ?? item.bookId ?? item.itemId ?? "Book Item";
      const qty = Number(item.quantity ?? 1);
      const price = item.price !== undefined ? ` ($${Number(item.price).toFixed(2)})` : "";
      return `- ${title} x${qty}${price}`;
    })
    .join("\n");
}

/**
 * Builds both the customer confirmation email and the store management alert email
 * from a validated order payload.
 *
 * @param {object} order
 * @param {object} config - { storeEmail, fromEmail }
 * @returns {{ customerMessage: object, storeMessage: object }}
 */
export function buildOrderEmails(order, config = {}) {
  if (!order || typeof order !== "object") {
    throw new Error("A valid order object is required.");
  }

  const orderId = order.orderId ?? order.id ?? null;
  if (!orderId || String(orderId).trim() === "") {
    throw new Error("Order must include a valid orderId.");
  }

  const customerEmail = order.customerEmail?.trim();
  if (!isValidEmail(customerEmail)) {
    throw new Error("A valid customerEmail is required.");
  }

  const storeEmail = (config.storeEmail ?? process.env.STORE_NOTIFICATION_EMAIL ?? "").trim();
  if (!isValidEmail(storeEmail)) {
    throw new Error("A valid storeEmail is required to notify store management.");
  }

  const fromEmail = (
    config.fromEmail ??
    process.env.EMAIL_FROM ??
    "orders@bookstore.local"
  ).trim();

  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length === 0) {
    throw new Error("Order must include at least one item.");
  }

  const customerName = order.customerName?.trim() || "Customer";
  const totalAmount = Number(order.totalAmount ?? 0).toFixed(2);
  const shippingAddress = order.shippingAddress?.trim() || "Not provided";
  const itemsText = formatItemsText(items);

  const customerMessage = {
    from: fromEmail,
    to: customerEmail,
    subject: `Order Confirmation — #${orderId}`,
    text: [
      `Hi ${customerName},`,
      "",
      `Thank you for your order (#${orderId}) with our bookstore!`,
      "",
      "Order Summary:",
      itemsText,
      "",
      `Total: $${totalAmount}`,
      `Shipping Address: ${shippingAddress}`,
      "",
      "We will notify you when your order ships.",
    ].join("\n"),
  };

  const storeMessage = {
    from: fromEmail,
    to: storeEmail,
    subject: `New Online Order Alert — #${orderId}`,
    text: [
      `A new online order has been placed.`,
      "",
      `Order ID: #${orderId}`,
      `Customer: ${customerName} (${customerEmail})`,
      `Shipping Address: ${shippingAddress}`,
      "",
      "Items Ordered:",
      itemsText,
      "",
      `Order Total: $${totalAmount}`,
    ].join("\n"),
  };

  return { customerMessage, storeMessage };
}

/**
 * TASK-206: Sends both the customer order confirmation and the store management alert.
 *
 * @param {object} order
 * @param {object} mailer - Adapter implementing async sendMail(message)
 * @param {object} config - { storeEmail, fromEmail }
 * @returns {Promise<object>} Result object with per-recipient delivery status
 */
export async function sendOrderNotifications(order, mailer, config = {}) {
  if (!mailer || typeof mailer.sendMail !== "function") {
    throw new Error("A mailer adapter with a sendMail() function is required.");
  }

  const { customerMessage, storeMessage } = buildOrderEmails(order, config);

  const results = {
    orderId: order.orderId ?? order.id,
    customerNotification: { sent: false, to: customerMessage.to, error: null },
    storeNotification: { sent: false, to: storeMessage.to, error: null },
  };

  try {
    await mailer.sendMail(customerMessage);
    results.customerNotification.sent = true;
  } catch (err) {
    results.customerNotification.error = err.message || "Failed to send customer email.";
  }

  try {
    await mailer.sendMail(storeMessage);
    results.storeNotification.sent = true;
  } catch (err) {
    results.storeNotification.error = err.message || "Failed to send store alert email.";
  }

  results.allSent = results.customerNotification.sent && results.storeNotification.sent;
  return results;
}