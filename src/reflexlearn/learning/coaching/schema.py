from __future__ import annotations

import asyncio
from pathlib import Path

import asyncpg

from reflexlearn.common.config import get_settings
from reflexlearn.common.logging import configure_logging


async def ensure_schema(conn: asyncpg.Connection) -> None:
    await conn.execute(Path(__file__).with_name("schema.sql").read_text(encoding="utf-8"))


async def main() -> None:
    configure_logging()
    conn = await asyncpg.connect(get_settings().database_url)
    try:
        async with conn.transaction():
            await ensure_schema(conn)
        print("[OK] 导师会话、待确认记忆与版本表已初始化；未修改既有学习记录。")
    finally:
        await conn.close()


if __name__ == "__main__":
    asyncio.run(main())
