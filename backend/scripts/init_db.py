"""Safely create the new MySQL database `Attendance Tracking` if it does not already exist.

SAFETY RULES:
- Never modifies or drops existing databases.
- Stops with exit code 2 if `Attendance Tracking` already exists.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import create_engine, text
from app.core.config import settings


def main() -> int:
    target_db = settings.DB_NAME
    if "`" in target_db:
        print("ERROR: Invalid database name containing backtick.", file=sys.stderr)
        return 1

    engine = create_engine(
        settings.sqlalchemy_database_url(include_database=False),
        pool_pre_ping=True,
        future=True,
    )
    try:
        with engine.connect() as conn:
            exists = conn.execute(
                text(
                    "SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA "
                    "WHERE SCHEMA_NAME = :db_name"
                ),
                {"db_name": target_db},
            ).scalar_one_or_none()

            if exists is not None:
                print(
                    f"STOPPED: Database '{target_db}' already exists on {settings.DB_HOST}:{settings.DB_PORT}. "
                    "Per safety policy, existing databases are never silently reused or overwritten.",
                    file=sys.stderr,
                )
                return 2

            conn.execute(
                text(
                    f"CREATE DATABASE `{target_db}` "
                    "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
                )
            )
            conn.commit()
            print(f"SUCCESS: Created new MySQL database '{target_db}' (utf8mb4_unicode_ci).")
            return 0
    finally:
        engine.dispose()


if __name__ == "__main__":
    raise SystemExit(main())
