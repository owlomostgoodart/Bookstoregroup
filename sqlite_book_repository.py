
import sqlite3
from typing import List, Dict, Optional, Any


class SqliteBookRepository:
    """SQLite3 catalog repository optimized for <2s search and filter latency."""

    def __init__(self, db_path: str = "bookstore.db"):
        self.db_path = db_path

    def _get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=10.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    def search_and_filter(
        self,
        title: Optional[str] = None,
        author: Optional[str] = None,
        isbn: Optional[str] = None,
        condition: Optional[str] = None,
        limit: int = 50,
        offset: int = 0
    ) -> List[Dict[str, Any]]:
        sql = "SELECT book_id, isbn, title, author, condition, price, stock_qty FROM books WHERE 1=1"
        params: List[Any] = []

        if title:
            sql += " AND title LIKE ? COLLATE NOCASE"
            params.append(f"%{title.strip()}%")
        if author:
            sql += " AND author LIKE ? COLLATE NOCASE"
            params.append(f"%{author.strip()}%")
        if isbn:
            # Prefix match uses idx_books_isbn index directly
            sql += " AND isbn LIKE ?"
            params.append(f"{isbn.strip()}%")
        if condition:
            sql += " AND condition = ?"
            params.append(condition.strip())

        sql += " ORDER BY title ASC LIMIT ? OFFSET ?"
        params.extend([limit, offset])

        with self._get_connection() as conn:
            rows = conn.execute(sql, params).fetchall()
            return [dict(row) for row in rows]
