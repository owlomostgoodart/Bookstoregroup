import time
from typing import Optional
from fastapi import FastAPI, Query, Response
from fastapi.responses import HTMLResponse
from sqlite_book_repository import SqliteBookRepository

app = FastAPI(title="SQLite3 Bookstore Catalog API")
repo = SqliteBookRepository("bookstore.db")


@app.get("/api/books")
def search_books(
    response: Response,
    title: Optional[str] = Query(None, description="Case-insensitive search by title"),
    author: Optional[str] = Query(None, description="Case-insensitive search by author"),
    isbn: Optional[str] = Query(None, description="Prefix or exact match by ISBN"),
    condition: Optional[str] = Query(None, description="Exact match by condition (Mint, Fine, Good, Fair)"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0)
):
    """REST endpoint filtering by title, author, ISBN, and condition under 2s latency."""
    start_time = time.perf_counter()

    items = repo.search_and_filter(
        title=title,
        author=author,
        isbn=isbn,
        condition=condition,
        limit=limit,
        offset=offset
    )

    elapsed_ms = (time.perf_counter() - start_time) * 1000
    response.headers["X-Process-Time-Ms"] = f"{elapsed_ms:.2f}"

    return {
        "count": len(items),
        "latency_ms": round(elapsed_ms, 2),
        "items": items
    }


@app.get("/", response_class=HTMLResponse)
def serve_catalog_ui():
    """Serves the catalog search and filter UI."""
    with open("catalog.html", "r", encoding="utf-8") as f:
        return f.read()

from app.api.customers_payments import router as customers_payments_router
app.include_router(customers_payments_router)
