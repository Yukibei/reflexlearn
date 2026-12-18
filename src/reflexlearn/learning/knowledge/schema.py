from pathlib import Path

import asyncpg


async def ensure_schema(conn: asyncpg.Connection) -> None:
    await conn.execute(Path(__file__).with_name("schema.sql").read_text(encoding="utf-8"))
