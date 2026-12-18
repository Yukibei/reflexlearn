import asyncio
from pathlib import Path

import asyncpg

from reflexlearn.common.config import get_settings
from reflexlearn.common.logging import configure_logging


async def ensure_schema(conn: asyncpg.Connection) -> None:
    await conn.execute(Path(__file__).with_name("schema.sql").read_text(encoding="utf-8"))
    from ..acquisition.sites.store import ensure_schema as ensure_sources
    await ensure_sources(conn)


async def seed_catalog(conn: asyncpg.Connection, tenant_id: str) -> None:
    from ..catalog import CATALOG
    from ..curriculum.builders import read_lesson
    from ..curriculum.units import UNITS

    await conn.executemany(
        "INSERT INTO library_catalog(tenant_id,resource_id,type,metadata,content,unit_ids,state,updated_by,published_at) "
        "VALUES($1,$2,$3,$4::jsonb,$5,$6,'published','system',NOW()) ON CONFLICT(tenant_id,resource_id) DO NOTHING",
        [(tenant_id, item.resource_id, item.type, item.model_dump_json(), read_lesson(item.resource_id),
          [unit.unit_id for unit in UNITS if item.resource_id in unit.resource_ids]) for item in CATALOG],
    )


async def main() -> None:
    configure_logging()
    settings = get_settings()
    conn = await asyncpg.connect(settings.database_url)
    try:
        async with conn.transaction():
            await ensure_schema(conn)
            tenants = await conn.fetch("SELECT DISTINCT tenant_id FROM users")
            for tenant_id in {settings.auth_demo_tenant_id, *(row["tenant_id"] for row in tenants)}:
                await seed_catalog(conn, tenant_id)
        print("公共资源目录已初始化，保留已有编辑、上下架状态与个人资料。")
    finally:
        await conn.close()


if __name__ == "__main__":
    asyncio.run(main())
