from datetime import date, datetime
import sqlite3
from typing import List, Literal, Optional
from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(title="Bookstore Purchase Order Workflow API")
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"]
)

DB_PATH = "bookstore.db"
POStatus = Literal["DRAFT", "SENT", "DELIVERED", "CANCELLED"]

ALLOWED_TRANSITIONS = {
    "DRAFT": {"SENT", "CANCELLED"},
    "SENT": {"DELIVERED", "CANCELLED"},
    "DELIVERED": set(),
    "CANCELLED": set(),
}


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


# --- Models ---
class POItemInput(BaseModel):
    book_id: int
    quantity_ordered: int = Field(..., gt=0)
    unit_wholesale_cost: float = Field(..., ge=0)


class POCreateRequest(BaseModel):
    po_number: str
    manufacturer_id: int
    initial_status: Literal["DRAFT", "SENT"] = "DRAFT"
    expected_delivery_date: Optional[date] = None
    notes: Optional[str] = None
    items: List[POItemInput] = Field(..., min_length=1)


class StatusTransitionRequest(BaseModel):
    new_status: POStatus


# --- Endpoints ---


@app.get("/api/purchase-orders")
def list_purchase_orders(status_filter: Optional[POStatus] = None):
    conn = get_db()
    query = """
        SELECT po.*, m.company_name AS manufacturer_name
        FROM purchase_orders po
        JOIN manufacturers m ON po.manufacturer_id = m.manufacturer_id
    """
    params = []
    if status_filter:
        query += " WHERE po.order_status = ?"
        params.append(status_filter)
    query += " ORDER BY po.po_id DESC"

    orders = [dict(row) for row in conn.execute(query, params).fetchall()]
    for order in orders:
        items = conn.execute(
            "SELECT * FROM purchase_order_items WHERE po_id = ?",
            (order["po_id"],),
        ).fetchall()
        order["items"] = [dict(i) for i in items]
    conn.close()
    return orders


@app.post("/api/purchase-orders", status_code=status.HTTP_201_CREATED)
def create_purchase_order(payload: POCreateRequest):
    conn = get_db()
    try:
        total_cost = round(
            sum(
                i.quantity_ordered * i.unit_wholesale_cost
                for i in payload.items
            ),
            2,
        )
        cur = conn.execute(
            """
            INSERT INTO purchase_orders (
                po_number, manufacturer_id, order_status, expected_delivery_date, total_cost, notes
            ) VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                payload.po_number,
                payload.manufacturer_id,
                payload.initial_status,
                str(payload.expected_delivery_date)
                if payload.expected_delivery_date
                else None,
                total_cost,
                payload.notes,
            ),
        )
        po_id = cur.lastrowid

        for item in payload.items:
            conn.execute(
                """
                INSERT INTO purchase_order_items (po_id, book_id, quantity_ordered, unit_wholesale_cost)
                VALUES (?, ?, ?, ?)
                """,
                (
                    po_id,
                    item.book_id,
                    item.quantity_ordered,
                    item.unit_wholesale_cost,
                ),
            )
        conn.commit()
        return {
            "po_id": po_id,
            "po_number": payload.po_number,
            "status": payload.initial_status,
        }
    except sqlite3.IntegrityError as exc:
        conn.rollback()
        raise HTTPException(
            status_code=400, detail=f"Database constraint error: {exc}"
        )
    finally:
        conn.close()


@app.patch("/api/purchase-orders/{po_id}/status")
def transition_po_status(po_id: int, payload: StatusTransitionRequest):
    conn = get_db()
    po = conn.execute(
        "SELECT * FROM purchase_orders WHERE po_id = ?", (po_id,)
    ).fetchone()
    if not po:
        conn.close()
        raise HTTPException(status_code=404, detail="Purchase order not found")

    current_status = po["order_status"]
    target_status = payload.new_status

    if target_status not in ALLOWED_TRANSITIONS[current_status]:
        conn.close()
        raise HTTPException(
            status_code=400,
            detail=f"Invalid transition from {current_status} to {target_status}",
        )

    try:
        delivered_ts = (
            datetime.utcnow().isoformat()
            if target_status == "DELIVERED"
            else po["delivered_date"]
        )
        conn.execute(
            """
            UPDATE purchase_orders
            SET order_status = ?, delivered_date = ?, updated_at = CURRENT_TIMESTAMP
            WHERE po_id = ?
            """,
            (target_status, delivered_ts, po_id),
        )

        # Increment bookstore stock automatically when marked DELIVERED
        if target_status == "DELIVERED":
            items = conn.execute(
                "SELECT book_id, quantity_ordered FROM purchase_order_items WHERE po_id = ?",
                (po_id,),
            ).fetchall()
            for item in items:
                conn.execute(
                    "UPDATE books SET stock_quantity = stock_quantity + ? WHERE book_id = ?",
                    (item["quantity_ordered"], item["book_id"]),
                )

        conn.commit()
        return {
            "po_id": po_id,
            "previous_status": current_status,
            "new_status": target_status,
        }
    except Exception as exc:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(exc))
    finally:
        conn.close()
