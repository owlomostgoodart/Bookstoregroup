import { applyPurchaseOrderDeliveryStock } from "./stockIntegration.js";

/**
 * Plug-and-play hook for EPIC-03 purchase order status transitions.
 * Calls applyPurchaseOrderDeliveryStock when a PO is marked Delivered.
 *
 * @param {object} params
 * @param {object} params.purchaseOrder - Purchase order with id, status, and items[]
 * @param {string} params.nextStatus - Target status (e.g., "Delivered", "Sent", "Cancelled")
 * @param {object|Map} params.inventoryStore - Inventory adapter with getStock/setStock
 * @param {Set<string>} [params.appliedOrderIds] - Optional set tracking orders already stock-incremented
 * @param {Function} [params.savePurchaseOrder] - Optional persistence callback for updated PO state
 */
export async function handlePurchaseOrderStatusChange({
  purchaseOrder,
  nextStatus,
  inventoryStore,
  appliedOrderIds,
  savePurchaseOrder,
}) {
  if (!purchaseOrder || typeof purchaseOrder !== "object") {
    throw new Error("A purchaseOrder object is required.");
  }

  const updatedOrder = {
    ...purchaseOrder,
    status: nextStatus ?? purchaseOrder.status,
  };

  const stockResult = await applyPurchaseOrderDeliveryStock(updatedOrder, inventoryStore, {
    appliedOrderIds,
  });

  if (stockResult.applied) {
    updatedOrder.stockApplied = true;
  }

  if (typeof savePurchaseOrder === "function") {
    await savePurchaseOrder(updatedOrder, stockResult);
  }

  return {
    purchaseOrder: updatedOrder,
    stockResult,
  };
}