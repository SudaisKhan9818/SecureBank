"""Remove successful demo deposit/withdrawal pairs over PKR 100,000.

Dry-run by default. Run with --apply to update only the oversized ledger rows
and their affected account balances. User records are never deleted.
"""
import argparse
import sqlite3
from pathlib import Path


DB = Path(__file__).resolve().parents[1] / "SecurePay.API" / "securepay.db"
THRESHOLD = 100_000


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true", help="apply the reviewed cleanup")
    args = parser.parse_args()
    if not DB.exists():
        raise SystemExit(f"Database not found: {DB}")

    connection = sqlite3.connect(DB, timeout=15)
    connection.row_factory = sqlite3.Row
    try:
        users = connection.execute("SELECT COUNT(*) FROM Users").fetchone()[0]
        if users != 2:
            raise SystemExit(f"Expected exactly 2 users; found {users}. No changes made.")

        rows = connection.execute(
            """SELECT Id, FromAccountId, ToAccountId, Amount, Type
               FROM BankTransactions
               WHERE Status = 'Success' AND Type IN ('Deposit', 'Withdrawal', 'Withdraw')
                 AND CAST(Amount AS REAL) > ?
               ORDER BY CreatedAt""",
            (THRESHOLD,),
        ).fetchall()
        if not rows:
            print("No successful deposit/withdrawal rows over PKR 100,000 found.")
            return

        print(f"Found {len(rows)} oversized successful ledger rows (> PKR {THRESHOLD:,}).")
        print(f"Total amount to remove: PKR {sum(float(row['Amount']) for row in rows):,.2f}")
        if not args.apply:
            print("Dry run only. Re-run with --apply to delete rows and reverse their balance effects.")
            return

        connection.execute("BEGIN IMMEDIATE")
        for row in rows:
            amount = float(row["Amount"])
            if row["Type"] == "Deposit":
                account_id = row["ToAccountId"]
                delta = -amount
            else:
                account_id = row["FromAccountId"]
                delta = amount
            if not account_id:
                raise RuntimeError("Oversized row has no matching account; cleanup rolled back.")
            connection.execute(
                "UPDATE BankAccounts SET Balance = CAST(Balance AS REAL) + ? WHERE Id = ?",
                (delta, account_id),
            )
            if connection.execute("SELECT changes()").fetchone()[0] != 1:
                raise RuntimeError("Expected exactly one account adjustment; cleanup rolled back.")
            connection.execute("DELETE FROM BankTransactions WHERE Id = ?", (row["Id"],))

        totals = connection.execute(
            """SELECT COALESCE(SUM(CAST(Amount AS REAL)), 0)
               FROM BankTransactions WHERE Status='Success' AND Type='Deposit'"""
        ).fetchone()[0]
        if totals >= THRESHOLD:
            raise RuntimeError("Remaining successful deposit total is not below PKR 100,000; cleanup rolled back.")
        connection.commit()
        print(f"Removed {len(rows)} oversized rows; adjusted affected balances; users retained: {users}.")
        print(f"Remaining successful deposit total: PKR {totals:,.2f}.")
    except Exception:
        if connection.in_transaction:
            connection.rollback()
        raise
    finally:
        connection.close()


if __name__ == "__main__":
    main()
