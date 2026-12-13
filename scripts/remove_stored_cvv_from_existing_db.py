"""Apply the CVV removal migration directly to the bundled SQLite demo DB.

The API migration performs this automatically on the next startup. This helper
updates the checked-in local database now and is safe to rerun.
"""
import sqlite3
from pathlib import Path

DB = Path(__file__).resolve().parents[1] / "SecurePay.API" / "securepay.db"
MIGRATION = "20261126100000_RemoveStoredCardCvv"

with sqlite3.connect(DB, timeout=15) as connection:
    connection.execute("BEGIN IMMEDIATE")
    columns = {row[1] for row in connection.execute("PRAGMA table_info(BankCards)")}
    if "CvvEncrypted" in columns:
        connection.execute('ALTER TABLE BankCards DROP COLUMN "CvvEncrypted"')
    connection.execute(
        "INSERT OR IGNORE INTO __EFMigrationsHistory(MigrationId, ProductVersion) VALUES (?, ?)",
        (MIGRATION, "10.0.0"),
    )
    users = connection.execute("SELECT COUNT(*) FROM Users").fetchone()[0]
    if users != 2:
        raise RuntimeError(f"Expected exactly two users, found {users}; changes rolled back.")
    print("CVV column removed; migration recorded; user count remains 2.")
