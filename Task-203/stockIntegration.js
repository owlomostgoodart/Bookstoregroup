/**
 * Normalizes a workflow status string for safe comparison.
 * Expected EPIC-03 statuses include: Draft, Sent, Delivered, Cancelled.
 */
function normalizeStatus(status) {
  return typeof status === "string" ? status.trim().toLowerCase() : "";
}

/**
 * Extracts a consistent book/item identifier from a purchase order line item.
 */
function getItemBookId(item) {
  if (!item || typeof item !== "object") return null;
  const rawId = item.bookId ?? item.itemId ?? item.book_id ?? null;
  if (rawId === null || rawId === undefined || String(rawId).trim() === "") {
    return null;
  }
  return String(rawId).trim();
}

/**
 * Reads current stock from a store adapter, Map, or plain object.
 */
async function readCurrentStock(inventoryStore, bookId) {
  if (!inventoryStore) {
    throw new Error("An inventoryStore is required to increment stock.");
  }

  if (typeof inventoryStore.getStock === "function") {
    const current = await inventoryStore.getStock(bookId);
    return Number(current ?? 0);
  }

  if (inventoryStore instanceof Map) {
    return Number(inventoryStore.get(bookId) ?? 0);
  }

  if (typeof inventoryStore === "object") {
    return Number(inventoryStore[bookId] ?? 0);
  }

  throw new Error("Unsupported inventoryStore format.");
}

/**
 * Writes updated stock back to a store adapter, Map, or plain object.
 */
async function writeUpdatedStock(inventoryStore, bookId, nextStock) {
  if (typeof inventoryStore.setStock === "function") {
    await inventoryStore.setStock(bookId, nextStock);
    return;
  }

  if (inventoryStore instanceof Map) {
    inventoryStore.set(bookId, nextStock);
    return;
  }

  if (typeof inventoryStore === "object") {
    inventoryStore[bookId] = nextStock;
  }
}

/**
 * TASK-203: Automated stock integration function.
 * Increments active inventory when a purchase order is marked Delivered.
 *
 * @param {object} purchaseOrder - PO record with id, status, and items[]
 * @param {object|Map} inventoryStore - Inventory store/adapter with getStock/setStock
 * @param {object} [options] - Optional settings such as { appliedOrderIds: Set }
 * @returns {Promise<object>} Summary of applied increments or skipped status
 */
export async function applyPurchaseOrderDeliveryStock(
  purchaseOrder,
  inventoryStore,
  options = {}
) {
  if (!purchaseOrder || typeof purchaseOrder !== "object") {
    throw new Error("A valid purchaseOrder object is required.");
  }

  const orderId = purchaseOrder.id ?? purchaseOrder.purchaseOrderId ?? null;
  const normalizedStatus = normalizeStatus(purchaseOrder.status);

  // Only increment stock when the purchase order is marked Delivered
  if (normalizedStatus !== "delivered") {
    return {
      applied: false,
      reason: `Purchase order status '${purchaseOrder.status ?? "unknown"}' is not Delivered.`,
      orderId,
      updates: [],
    };
  }

  const appliedOrderIds = options.appliedOrderIds instanceof Set ? options.appliedOrderIds : null;
  const alreadyApplied =
    Boolean(purchaseOrder.stockApplied) ||
    Boolean(purchaseOrder.inventoryApplied) ||
    (orderId !== null && appliedOrderIds && appliedOrderIds.has(String(orderId)));

  // Guard against duplicate stock increments on repeated delivery calls
  if (alreadyApplied) {
    return {
      applied: false,
      reason: "Stock has already been incremented for this Delivered purchase order.",
      orderId,
      updates: [],
    };
  }

  const items = Array.isArray(purchaseOrder.items) ? purchaseOrder.items : [];
  if (items.length === 0) {
    throw new Error("Delivered purchase order must include at least one line item.");
  }

  // Validate all line items up front before mutating inventory
  const normalizedItems = items.map((item) => {
    const bookId = getItemBookId(item);
    const quantity = Number(item?.quantity);

    if (!bookId) {
      throw new Error("Each purchase order item must include a valid bookId or itemId.");
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error(`Invalid delivery quantity '${item?.quantity}' for book '${bookId}'.`);
    }

    return { bookId, quantity };
  });

  const updates = [];

  for (const { bookId, quantity } of normalizedItems) {
    const previousStock = await readCurrentStock(inventoryStore, bookId);
    const safePrevious = Number.isFinite(previousStock) ? previousStock : 0;
    const nextStock = safePrevious + quantity;

    await writeUpdatedStock(inventoryStore, bookId, nextStock);

    updates.push({
      bookId,
      incrementedBy: quantity,
      previousStock: safePrevious,
      newStock: nextStock,
    });
  }

  if (orderId !== null && appliedOrderIds) {
    appliedOrderIds.add(String(orderId));
  }

  return {
    applied: true,
    reason: "Inventory incremented for Delivered purchase order.",
    orderId,
    updates,
  };
}