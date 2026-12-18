"""显式同步公共资源向量，供首次建立索引或模型变更后使用。"""

import asyncio
import logging

from reflexlearn.common.db import get_pg_pool, get_qdrant
from reflexlearn.common.logging import configure_logging
from reflexlearn.learning.recommendation.vector.indexing import rebuild_catalog


async def main() -> None:
    configure_logging()
    pool = await get_pg_pool()
    pending = False
    try:
        tenants = await pool.fetch("SELECT DISTINCT tenant_id FROM library_catalog ORDER BY tenant_id")
        for row in tenants:
            report = await rebuild_catalog(pool, row["tenant_id"])
            logging.getLogger(__name__).info("资源索引 %s", report.model_dump_json())
            pending |= report.status in {"pending", "disabled"}
    finally:
        await pool.close()
        await get_qdrant().close()
    if pending:
        raise SystemExit("索引尚未全部就绪，详见日志")


if __name__ == "__main__":
    asyncio.run(main())
