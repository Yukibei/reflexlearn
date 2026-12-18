#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"
ensure_logs
cd_root
use_local_network
use_python_defaults
{
  log_header "init_knowledge_workspace"
  "$(uv_cmd)" run --no-sync python - <<'PY'
import asyncio
import asyncpg
from reflexlearn.common.config import get_settings
from reflexlearn.learning.knowledge.schema import ensure_schema

async def main() -> None:
    conn = await asyncpg.connect(get_settings().database_url)
    try:
        async with conn.transaction():
            await ensure_schema(conn)
        print("knowledge_workspace_schema=ok")
    finally:
        await conn.close()

asyncio.run(main())
PY
} 2>&1 | tee -a "$LOG_DIR/init_knowledge_workspace.log"
