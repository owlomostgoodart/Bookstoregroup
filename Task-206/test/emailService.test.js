import assert from "node:assert/strict";
import { test } from "node:test";
import { buildOrderEmails, sendOrderNotifications } from "../emailService.js";

test("builds and sends both customer confirmation and store management alert", async () => {
  const sentMessages = [];
  const mailer = {
    async sendMail(msg) {
      sentMessages.push(msg);
    },
  };

  const order = {
    orderId: "ord-1001",
    customerName: "Alex Rivera",
    customerEmail: "alex@example.com",
    shippingAddress: "123 Rare Book Ln, Suite 2",
    totalAmount: 48.5,
    items: [{ title: "First Edition Atlas", quantity: 1, price: 48.5 }],
  };

  const result = await sendOrderNotifications(order, mailer, {
    storeEmail: "manager@bookstore.local",
    fromEmail: "orders@bookstore.local",
  });

  assert.equal(result.allSent, true);
  assert.equal(result.customerNotification.sent, true);
  assert.equal(result.storeNotification.sent, true);
  assert.equal(sentMessages.length, 2);
  assert.equal(sentMessages[0].to, "alex@example.com");
  assert.match(sentMessages[0].subject, /Order Confirmation — #ord-1001/);
  assert.equal(sentMessages[1].to, "manager@bookstore.local");
  assert.match(sentMessages[1].subject, /New Online Order Alert — #ord-1001/);
});

test("rejects missing customerEmail, storeEmail, or empty items", () => {
  const validOrder = {
    orderId: "ord-1002",
    customerEmail: "reader@example.com",
    items: [{ title: "Poetry Folio", quantity: 2, price: 15 }],
  };

  assert.throws(
    () =>
      buildOrderEmails(
        { ...validOrder, customerEmail: "not-an-email" },
        { storeEmail: "owner@bookstore.local" }
      ),
    /valid customerEmail/
  );

  assert.throws(
    () => buildOrderEmails(validOrder, { storeEmail: "" }),
    /valid storeEmail/
  );

  assert.throws(
    () => buildOrderEmails({ ...validOrder, items: [] }, { storeEmail: "owner@bookstore.local" }),
    /at least one item/
  );
});

test("records partial failure if store alert fails after customer email succeeds", async () => {
  let callCount = 0;
  const mailer = {
    async sendMail() {
      callCount += 1;
      if (callCount === 2) {
        throw new Error("SMTP timeout on management alert");
      }
    },
  };

  const order = {
    orderId: "ord-1003",
    customerEmail: "buyer@example.com",
    items: [{ title: "Collected Essays", quantity: 1, price: 24 }],
  };

  const result = await sendOrderNotifications(order, mailer, {
    storeEmail: "owner@bookstore.local",
  });

  assert.equal(result.customerNotification.sent, true);
  assert.equal(result.storeNotification.sent, false);
  assert.equal(result.allSent, false);
  assert.match(result.storeNotification.error, /SMTP timeout/);
});