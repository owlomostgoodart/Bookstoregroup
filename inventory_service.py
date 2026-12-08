
import sqlite3
from typing import List, Dict, Optional, Any
from repositories import ICustomerRepository, IOrderRepository

class InventoryService:
    """Business logic layer decoupled from the underlying database."""

    def __init__(self, customer_repo: ICustomerRepository, order_repo: IOrderRepository):
        self.customers = customer_repo
        self.orders = order_repo

    def register_customer_with_order(self, name: str, email: str, initial_amount: float) -> Dict[str, int]:
        """Coordinates customer creation and initial order placement."""
        customer_id = self.customers.add(name, email)
        order_id = self.orders.add(customer_id, initial_amount)
        return {"customer_id": customer_id, "order_id": order_id}

    def get_customer_order_history(self, customer_id: int) -> Optional[Dict[str, Any]]:
        """Combines customer profile with all linked orders."""
        customer = self.customers.get_by_id(customer_id)
        if not customer:
            return None
        customer["orders"] = self.orders.get_by_customer_id(customer_id)
        return customer
class InventoryService:
    """Baseline CRUD service for SQLite3 Customers and Orders tables."""

    def __init__(self, db_path: str = "app_database.db"):
        self.db_path = db_path

    def _get_connection(self) -> sqlite3.Connection:
        """Creates a connection with foreign keys and dictionary-style rows enabled."""
        conn = sqlite3.connect(self.db_path, timeout=10.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn
#create
    def create_customer(self, customer_name: str, email: str) -> int:
        """Inserts a new customer and returns the generated customer_id."""
        sql = "INSERT INTO Customers (customer_name, email) VALUES (?, ?)"
        with self._get_connection() as conn:
            cursor = conn.execute(sql, (customer_name, email))
            return cursor.lastrowid

    def create_order(self, customer_id: int, total_amount: float, order_date: Optional[str] = None) -> int:
        """Inserts a new order linked to an existing customer_id."""
        with self._get_connection() as conn:
            if order_date:
                sql = "INSERT INTO Orders (customer_id, total_amount, order_date) VALUES (?, ?, ?)"
                cursor = conn.execute(sql, (customer_id, total_amount, order_date))
            else:
                sql = "INSERT INTO Orders (customer_id, total_amount) VALUES (?, ?)"
                cursor = conn.execute(sql, (customer_id, total_amount))
            return cursor.lastrowid

    # read
    def get_customer_by_id(self, customer_id: int) -> Optional[Dict[str, Any]]:
        """Fetches a single customer record by ID."""
        sql = "SELECT * FROM Customers WHERE customer_id = ?"
        with self._get_connection() as conn:
            row = conn.execute(sql, (customer_id,)).fetchone()
            return dict(row) if row else None

    def get_orders_by_customer(self, customer_id: int) -> List[Dict[str, Any]]:
        """Fetches all orders belonging to a specific customer (1-to-Many JOIN)."""
        sql = """
            SELECT o.order_id, o.order_date, o.total_amount, c.customer_name, c.email
            FROM Orders o
            JOIN Customers c ON o.customer_id = c.customer_id
            WHERE c.customer_id = ?
            ORDER BY o.order_date DESC
        """
        with self._get_connection() as conn:
            rows = conn.execute(sql, (customer_id,)).fetchall()
            return [dict(row) for row in rows]

    # update
    def update_customer_email(self, customer_id: int, new_email: str) -> bool:
        """Updates a customer's email address. Returns True if a row was modified."""
        sql = "UPDATE Customers SET email = ? WHERE customer_id = ?"
        with self._get_connection() as conn:
            cursor = conn.execute(sql, (new_email, customer_id))
            return cursor.rowcount > 0

    def update_order_amount(self, order_id: int, new_amount: float) -> bool:
        """Updates the total amount of an existing order."""
        sql = "UPDATE Orders SET total_amount = ? WHERE order_id = ?"
        with self._get_connection() as conn:
            cursor = conn.execute(sql, (new_amount, order_id))
            return cursor.rowcount > 0

    # ==================== DELETE ====================
    def delete_order(self, order_id: int) -> bool:
        """Deletes a single order by order_id."""
        sql = "DELETE FROM Orders WHERE order_id = ?"
        with self._get_connection() as conn:
            cursor = conn.execute(sql, (order_id,))
            return cursor.rowcount > 0

    def delete_customer(self, customer_id: int) -> bool:
        """Deletes a customer and cascades deletion to all their linked orders."""
        sql = "DELETE FROM Customers WHERE customer_id = ?"
        with self._get_connection() as conn:
            cursor = conn.execute(sql, (customer_id,))
            return cursor.rowcount > 0


# Example Usage
if __name__ == "__main__":
    service = InventoryService("app_database.db")

    # 1. Create
    cust_id = service.create_customer("Jane Doe", "jane.doe@example.com")
    ord_id = service.create_order(customer_id=cust_id, total_amount=49.99)

    # 2. Read
    print("Customer Orders:", service.get_orders_by_customer(cust_id))

    # 3. Update
    service.update_order_amount(ord_id, 59.99)

    # 4. Delete (Cascades to orders because PRAGMA foreign_keys = ON)
    service.delete_customer(cust_id)
