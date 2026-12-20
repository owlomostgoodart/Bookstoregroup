import { sendOrderNotifications } from "./emailService.js";

/**
 * Thin hook for EPIC-04 checkout handlers to trigger customer confirmation
 * and store management alert emails after an online order is placed.
 */
export async function notifyOrderPlaced({ order, mailer, storeEmail, fromEmail }) {
  return sendOrderNotifications(order, mailer, {
    storeEmail: storeEmail ?? process.env.STORE_NOTIFICATION_EMAIL,
    fromEmail: fromEmail ?? process.env.EMAIL_FROM,
  });
}