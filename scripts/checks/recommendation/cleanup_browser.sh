#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"
ensure_logs
cd_root
use_python_defaults
export CHECK_BROWSER_ACCOUNT="${1:?需要提供本轮临时浏览器账号}"
{
  log_header "cleanup_recommendation_browser"
  "$(uv_cmd)" run --no-sync python - <<'PY'
import asyncio
import os
import re

import asyncpg

from reflexlearn.common.config import get_settings


async def main() -> None:
    account = os.environ["CHECK_BROWSER_ACCOUNT"]
    settings = get_settings()
    if settings.app_env.lower() != "development" or not re.fullmatch(r"verify_ui_[0-9a-f]{32}@example\.invalid", account):
        raise ValueError("只允许清理本地浏览器验收的临时账号")
    conn = await asyncpg.connect(settings.database_url)
    try:
        async with conn.transaction():
            if await conn.fetchval("SELECT COUNT(*) FROM learning_goals WHERE user_id=$1", account):
                raise ValueError("临时账号已有学习数据，请先核查")
            if await conn.fetchval("SELECT COUNT(*) FROM resources WHERE user_id=$1", account):
                raise ValueError("临时账号已有资料，请先核查")
            await conn.execute("DELETE FROM audit_events WHERE user_id=$1", account)
            result = await conn.execute("DELETE FROM users WHERE id=$1 AND role='student'", account)
            print(f"browser_account_cleanup={result}")
    finally:
        await conn.close()


asyncio.run(main())
PY
} 2>&1 | tee -a "$LOG_DIR/check_recommendation.log"
