#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"
ensure_logs
cd_root
use_local_network
use_python_defaults
{
  log_header "init_learning_nodes"
  "$(uv_cmd)" run --no-sync python - <<'PY'
import asyncio
from pathlib import Path
import asyncpg
from reflexlearn.common.config import get_settings

async def main() -> None:
    conn = await asyncpg.connect(get_settings().database_url)
    try:
        async with conn.transaction():
            await conn.execute(Path("scripts/init/learning/nodes.sql").read_text(encoding="utf-8"))
        print("learning_nodes_schema=ok")
    finally:
        await conn.close()

asyncio.run(main())
PY
} 2>&1 | tee -a "$LOG_DIR/init_learning_nodes.log"
