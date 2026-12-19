"""Compile all 23 SQLAlchemy models to MySQL 8 DDL in database/schema/schema.sql."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy.dialects import mysql
from sqlalchemy.schema import CreateIndex, CreateTable

from app.core.config import settings
from app.models import Base


def main() -> int:
    dialect = mysql.dialect()
    out_path = Path(__file__).resolve().parents[2] / "database" / "schema" / "schema.sql"
    out_path.parent.mkdir(parents=True, exist_ok=True)

    lines: list[str] = [
        "-- Calibo AI Academy — Attendance Tracking MySQL 8.0 Schema",
        f"-- Target Database: `{settings.DB_NAME}` (utf8mb4_unicode_ci)",
        "",
        f"CREATE DATABASE IF NOT EXISTS `{settings.DB_NAME}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;",
        f"USE `{settings.DB_NAME}`;",
        "",
    ]

    for table in Base.metadata.sorted_tables:
        ddl = str(CreateTable(table).compile(dialect=dialect)).strip()
        lines.append(f"{ddl};")
        for idx in sorted(table.indexes, key=lambda i: i.name or ""):
            idx_ddl = str(CreateIndex(idx).compile(dialect=dialect)).strip()
            lines.append(f"{idx_ddl};")
        lines.append("")

    out_path.write_text("\n".join(lines), encoding="utf-8")
    print(f"Generated {len(Base.metadata.sorted_tables)} tables into {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
