from datetime import datetime, timezone
import gzip
import hashlib
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile

# --- Configuration ---
DB_ENGINE = os.getenv("DB_ENGINE", "sqlite")  # "sqlite" or "postgres"
SQLITE_DB_PATH = Path(os.getenv("SQLITE_DB_PATH", "bookstore.db"))
PG_DSN = os.getenv(
    "PG_DSN", "postgresql://postgres:postgres@localhost:5432/bookstore"
)
BACKUP_DIR = Path(os.getenv("BACKUP_DIR", "./backups"))
RETENTION_DAYS = int(os.getenv("RETENTION_DAYS", "14"))

# Expected core tables in the Bookstore schema
EXPECTED_TABLES = [
    "books",
    "customers",
    "orders",
    "manufacturers",
    "purchase_orders",
    "purchase_order_items",
]


def compute_sha256(file_path: Path) -> str:
    sha256 = hashlib.sha256()
    with open(file_path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            sha256.update(chunk)
    return sha256.hexdigest()


def get_sqlite_table_counts(db_path: Path) -> dict[str, int]:
    conn = sqlite3.connect(db_path)
    counts = {}
    existing = {
        row[0]
        for row in conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table'"
        ).fetchall()
    }
    for table in EXPECTED_TABLES:
        if table in existing:
            counts[table] = conn.execute(
                f"SELECT COUNT(*) FROM {table}"
            ).fetchone()[0]
    conn.close()
    return counts


def backup_and_verify_sqlite() -> Path:
    if not SQLITE_DB_PATH.exists():
        raise FileNotFoundError(
            f"Source database not found at {SQLITE_DB_PATH}"
        )

    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    raw_backup = BACKUP_DIR / f"bookstore_{timestamp}.db"
    gz_backup = BACKUP_DIR / f"bookstore_{timestamp}.db.gz"
    checksum_file = BACKUP_DIR / f"bookstore_{timestamp}.db.gz.sha256"

    # 1. Create an online atomic backup using SQLite's native backup API
    src_conn = sqlite3.connect(SQLITE_DB_PATH)
    dst_conn = sqlite3.connect(raw_backup)
    with dst_conn:
        src_conn.backup(dst_conn)
    src_counts = get_sqlite_table_counts(SQLITE_DB_PATH)
    dst_conn.close()
    src_conn.close()

    # 2. Compress backup and record SHA-256 checksum
    with open(raw_backup, "rb") as f_in, gzip.open(gz_backup, "wb") as f_out:
        shutil.copyfileobj(f_in, f_out)
    raw_backup.unlink()

    digest = compute_sha256(gz_backup)
    checksum_file.write_text(f"{digest}  {gz_backup.name}\n", encoding="utf-8")

    # 3. Automated Restore Verification in an isolated temp directory
    with tempfile.TemporaryDirectory() as tmp_dir:
        tmp_path = Path(tmp_dir)
        restored_db = tmp_path / "restored_bookstore.db"

        # Verify checksum before restore
        if compute_sha256(gz_backup) != digest:
            raise RuntimeError(
                "Verification failed: Backup SHA-256 checksum mismatch!"
            )

        with (
            gzip.open(gz_backup, "rb") as f_in,
            open(restored_db, "wb") as f_out,
        ):
            shutil.copyfileobj(f_in, f_out)

        verify_conn = sqlite3.connect(restored_db)
        verify_conn.execute("PRAGMA foreign_keys = ON;")

        integrity = verify_conn.execute("PRAGMA integrity_check;").fetchone()[0]
        if integrity.lower() != "ok":
            raise RuntimeError(
                f"Verification failed: SQLite integrity_check returned '{integrity}'"
            )

        fk_errors = verify_conn.execute("PRAGMA foreign_key_check;").fetchall()
        if fk_errors:
            raise RuntimeError(
                f"Verification failed: Foreign key violations detected: {fk_errors}"
            )
        verify_conn.close()

        restored_counts = get_sqlite_table_counts(restored_db)
        if restored_counts != src_counts:
            raise RuntimeError(
                f"Verification failed: Row count mismatch! Source={src_counts}, Restored={restored_counts}"
            )

    print(f"[SUCCESS] Backup verified: {gz_backup} (SHA256: {digest[:12]}...)")
    print(f"[VERIFIED] Row counts matched across tables: {restored_counts}")
    return gz_backup


def backup_and_verify_postgres() -> Path:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    dump_file = BACKUP_DIR / f"bookstore_{timestamp}.dump"
    checksum_file = BACKUP_DIR / f"bookstore_{timestamp}.dump.sha256"

    # 1. Dump custom-format archive
    subprocess.run(
        ["pg_dump", "--format=custom", f"--file={dump_file}", PG_DSN],
        check=True,
    )
    digest = compute_sha256(dump_file)
    checksum_file.write_text(f"{digest}  {dump_file.name}\n", encoding="utf-8")

    # 2. Verify archive readability and restore to a temporary scratch database
    subprocess.run(["pg_restore", "--list", str(dump_file)], check=True)
    temp_db = f"bookstore_verify_{timestamp}"
    admin_dsn = PG_DSN.rsplit("/", 1)[0] + "/postgres"

    try:
        subprocess.run(
            ["psql", admin_dsn, "-c", f"CREATE DATABASE {temp_db};"], check=True
        )
        subprocess.run(
            [
                "pg_restore",
                "--no-owner",
                "--exit-on-error",
                "-d",
                f"{PG_DSN.rsplit('/', 1)[0]}/{temp_db}",
                str(dump_file),
            ],
            check=True,
        )
    finally:
        subprocess.run(
            ["psql", admin_dsn, "-c", f"DROP DATABASE IF EXISTS {temp_db};"],
            check=False,
        )

    print(
        f"[SUCCESS] PostgreSQL backup & scratch restore verified: {dump_file}"
    )
    return dump_file


def prune_old_backups():
    cutoff = datetime.now(timezone.utc).timestamp() - (RETENTION_DAYS * 86400)
    for file in BACKUP_DIR.glob("bookstore_*"):
        if file.stat().st_mtime < cutoff:
            file.unlink()
            print(f"[CLEANUP] Removed expired backup artifact: {file.name}")


if __name__ == "__main__":
    try:
        if DB_ENGINE == "postgres":
            backup_and_verify_postgres()
        else:
            backup_and_verify_sqlite()
        prune_old_backups()
    except Exception as exc:
        print(f"[ERROR] Automated backup/restore check failed: {exc}", file=sys.stderr)
        sys.exit(1)

