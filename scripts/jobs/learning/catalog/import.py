import argparse
import asyncio
from pathlib import Path

from reflexlearn.common.auth import CurrentUser
from reflexlearn.common.config import get_settings
from reflexlearn.common.db import get_pg_pool, get_qdrant
from reflexlearn.common.logging import configure_logging
from reflexlearn.learning.library.acquisition.importing import import_collection
from reflexlearn.learning.library.acquisition.models import CollectionReport


async def main() -> None:
    configure_logging()
    parser = argparse.ArgumentParser(description="将已核对清单增量导入公共目录，默认创建草稿")
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--publish", action="store_true", help="导入后通过管理发布链路发布并同步索引")
    args = parser.parse_args()
    settings = get_settings()
    if settings.app_env.lower() != "development":
        raise ValueError("当前脚本仅支持本地开发环境；生产资料请在管理端审核发布")
    collection = CollectionReport.model_validate_json(args.manifest.read_text(encoding="utf-8"))
    pool = await get_pg_pool()
    try:
        row = await pool.fetchrow(
            "SELECT id,tenant_id FROM users WHERE id=$1 AND role='admin' AND NOT disabled",
            settings.admin_username,
        )
        if row is None:
            raise ValueError("没有可用的本地管理员，未导入任何内容")
        user = CurrentUser(user_id=row["id"], tenant_id=row["tenant_id"], role="admin")
        report = await import_collection(pool, user, collection.items, publish=args.publish)
        print(report.model_dump_json(indent=2))
        print(f"新增 {len(report.created)}，跳过 {len(report.skipped)}，发布 {report.published}，"
              f"索引 {report.indexed}，待同步 {report.pending}，索引关闭 {report.disabled}，失败 {len(report.failures)}")
        if report.failures or report.pending or report.disabled:
            raise SystemExit(1)
    finally:
        await pool.close()
        await get_qdrant().close()


if __name__ == "__main__":
    asyncio.run(main())
