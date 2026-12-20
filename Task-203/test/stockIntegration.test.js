import assert from "node:assert/strict";
import { test } from "node:test";
import { applyPurchaseOrderDeliveryStock } from "../stockIntegration.js";

test("increments active inventory when purchase order is marked Delivered", async () => {
  const inventory = new Map([
    ["book-101", 5],
    ["book-202", 0],
  ]);

  const purchaseOrder = {
    id: "po-1",
    status: "Delivered",
    items: [
      { bookId: "book-101", quantity: 10 },
      { bookId: "book-202", quantity: 4 },
    ],
  };

  const result = await applyPurchaseOrderDeliveryStock(purchaseOrder, inventory);

  assert.equal(result.applied, true);
  assert.equal(inventory.get("book-101"), 15);
  assert.equal(inventory.get("book-202"), 4);
  assert.equal(result.updates.length, 2);
});

test("does not increment inventory for non-Delivered purchase order states", async () => {
  const inventory = new Map([["book-101", 8]]);

  for (const status of ["Draft", "Sent", "Cancelled"]) {
    const res = await applyPurchaseOrderDeliveryStock(
      {
        id: "po-2",
        status,
        items: [{ bookId: "book-101", quantity: 5 }],
      },
      inventory
    );
    assert.equal(res.applied, false);
    assert.equal(inventory.get("book-101"), 8);
  }
});

test("prevents double-incrementing when delivery stock was already applied", async () => {
  const inventory = new Map([["book-101", 10]]);
  const appliedOrderIds = new Set();

  const po = {
    id: "po-3",
    status: "Delivered",
    items: [{ bookId: "book-101", quantity: 6 }],
  };

  const firstRun = await applyPurchaseOrderDeliveryStock(po, inventory, { appliedOrderIds });
  const secondRun = await applyPurchaseOrderDeliveryStock(po, inventory, { appliedOrderIds });

  assert.equal(firstRun.applied, true);
  assert.equal(secondRun.applied, false);
  assert.equal(inventory.get("book-101"), 16);
});

test("rejects invalid item quantities without altering inventory", async () => {
  const inventory = new Map([["book-101", 12]]);

  await assert.rejects(
    () =>
      applyPurchaseOrderDeliveryStock(
        {
          id: "po-4",
          status: "Delivered",
          items: [{ bookId: "book-101", quantity: 0 }],
        },
        inventory
      ),
    /Invalid delivery quantity/
  );

  assert.equal(inventory.get("book-101"), 12);
});