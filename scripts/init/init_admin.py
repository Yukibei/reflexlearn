"""使用独立管理员配置创建账号，不修改学习测试账号。"""

import asyncio

import asyncpg

from reflexlearn.accounts.passwords import hash_password
from reflexlearn.common.config import get_settings


async def main() -> None:
    settings = get_settings()
    if not settings.admin_username or settings.admin_username == settings.auth_demo_username:
        raise ValueError("管理员账号必须与学习测试账号分开")
    if len(settings.admin_password) < 12:
        raise ValueError("请在 ADMIN_PASSWORD 中配置至少12位的独立管理密码")
    connection = await asyncpg.connect(dsn=settings.database_url)
    try:
        await connection.execute(
            """
            INSERT INTO users (id, role, tenant_id, password_hash, password_alg, disabled)
            VALUES ($1, $2, $3, $4, 'pbkdf2_sha256', FALSE)
            ON CONFLICT (id) DO NOTHING
            """,
            settings.admin_username,
            "admin",
            settings.auth_demo_tenant_id,
            hash_password(settings.admin_password),
        )
        role = await connection.fetchval("SELECT role FROM users WHERE id=$1 AND tenant_id=$2", settings.admin_username, settings.auth_demo_tenant_id)
        if role != "admin":
            raise ValueError("同名账号已经存在，且不是该租户的管理员，请使用其他管理账号名称")
        from reflexlearn.learning.library.publishing.schema import ensure_schema, seed_catalog

        async with connection.transaction():
            await ensure_schema(connection)
            await seed_catalog(connection, settings.auth_demo_tenant_id)
        print("[OK] 独立管理员账号与公共目录已就绪，未覆盖已有账号密码或内容。")
    finally:
        await connection.close()


if __name__ == "__main__":
    asyncio.run(main())
