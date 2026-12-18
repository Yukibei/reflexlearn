"""分离本地学习测试账号与管理账号，保留已有学习记录及密码。"""

import asyncio
import re
import secrets
import sys
from pathlib import Path
from urllib.parse import urlsplit

import asyncpg

from reflexlearn.accounts.passwords import hash_password
from reflexlearn.common.config import get_settings
from reflexlearn.common.logging import configure_logging
from reflexlearn.learning.dossier.schema import ensure_schema
from reflexlearn.learning.library.publishing.schema import ensure_schema as ensure_catalog_schema, seed_catalog


def set_local_value(content: str, key: str, value: str) -> str:
    line = f"{key}={value}"
    pattern = rf"(?m)^{re.escape(key)}=.*$"
    if re.search(pattern, content):
        return re.sub(pattern, lambda _: line, content)
    return content.rstrip() + "\n" + line + "\n"


async def main() -> None:
    configure_logging()
    settings = get_settings()
    if settings.app_env.lower() != "development":
        raise ValueError("此脚本仅用于本地开发环境，生产管理员使用 init_admin.py 初始化")
    targets = (settings.neo4j_uri,) if sys.argv[1:] == ["--check-graph"] else (settings.database_url, settings.qdrant_url)
    for target in targets:
        endpoint = urlsplit(target)
        if endpoint.hostname not in {"127.0.0.1", "localhost", "::1"} or endpoint.query:
            raise ValueError("开发初始化仅允许不含查询参数的本机连接地址")
    if sys.argv[1:] == ["--check-graph"]:
        return
    if settings.admin_username == settings.auth_demo_username:
        raise ValueError("管理员与测试学习账号必须使用不同名称")
    if len(settings.auth_secret_key) < 32 or not settings.auth_demo_password:
        raise ValueError("请在 .env 设置至少 32 位的 AUTH_SECRET_KEY 和非空 AUTH_DEMO_PASSWORD")
    password = settings.admin_password or secrets.token_urlsafe(20)
    if len(password) < 12:
        raise ValueError("管理员密码至少12位")
    if sys.argv[1:] == ["--check"]:
        return
    if sys.argv[1:]:
        raise ValueError("未知初始化参数")
    conn = await asyncpg.connect(settings.database_url)
    created = False
    try:
        async with conn.transaction():
            await ensure_schema(conn)
            await ensure_catalog_schema(conn)
            await seed_catalog(conn, settings.auth_demo_tenant_id)
            row = await conn.fetchrow("SELECT role,tenant_id FROM users WHERE id=$1 FOR UPDATE", settings.admin_username)
            if row and (row["role"] != "admin" or row["tenant_id"] != settings.auth_demo_tenant_id):
                raise ValueError("管理账号名称已被其他账号使用")
            if row is None:
                await conn.execute(
                    "INSERT INTO users(id,role,tenant_id,password_hash,password_alg,disabled) "
                    "VALUES($1,'admin',$2,$3,'pbkdf2_sha256',FALSE)",
                    settings.admin_username, settings.auth_demo_tenant_id, hash_password(password),
                )
                created = True
            student = await conn.fetchrow(
                "INSERT INTO users(id,role,tenant_id,password_hash,password_alg,disabled) "
                "VALUES($1,'student',$2,$3,'pbkdf2_sha256',FALSE) "
                "ON CONFLICT(id) DO NOTHING RETURNING role,tenant_id",
                settings.auth_demo_username, settings.auth_demo_tenant_id, hash_password(settings.auth_demo_password),
            )
            if student is None:
                student = await conn.fetchrow("SELECT role,tenant_id FROM users WHERE id=$1", settings.auth_demo_username)
                if not student or student["role"] != "student" or student["tenant_id"] != settings.auth_demo_tenant_id:
                    raise ValueError("学习账号名称已被占用，请更换 AUTH_DEMO_USERNAME")
        env_path = Path(".env")
        content = env_path.read_text(encoding="utf-8") if env_path.exists() else ""
        for key, value in (("AUTH_DEMO_ROLE", "student"), ("AUTH_ENABLED", "true"), ("ADMIN_USERNAME", settings.admin_username)):
            content = set_local_value(content, key, value)
        if created or settings.admin_password:
            content = set_local_value(content, "ADMIN_PASSWORD", password)
        env_path.write_text(content, encoding="utf-8")
        if created:
            credential = Path("output/management-account.txt")
            credential.parent.mkdir(parents=True, exist_ok=True)
            credential.write_text(f"本地开发管理账号\n账号：{settings.admin_username}\n密码：{password}\n登录后自动进入 /admin。\n", encoding="utf-8")
            print("独立管理账号已创建，凭据保存在 output/management-account.txt，未输出到日志。")
        else:
            print("管理账号已存在，保留原密码。")
        print("学习测试账号现为 student，原密码、头像和学习记录均保留。")
    finally:
        await conn.close()


if __name__ == "__main__":
    asyncio.run(main())
