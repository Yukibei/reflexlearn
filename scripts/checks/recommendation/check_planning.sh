#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"
ensure_logs
cd_root
use_local_network
use_python_defaults
export REFLEXLEARN_LOG_FILE="$LOG_DIR/check_planning.log"
{
  log_header "check_planning_model"
  "$(uv_cmd)" run --no-sync python -u - <<'PY'
import asyncio
import time

from pydantic import BaseModel

from reflexlearn.common.logging import configure_logging
from reflexlearn.llm_gateway.gateway import LLMGateway


class PlanProbe(BaseModel):
    steps: list[str]


async def main() -> None:
    configure_logging()
    start = time.monotonic()
    print("planning_probe=start", flush=True)
    try:
        async with asyncio.timeout(35):
            completion = await LLMGateway().complete([
                {"role": "system", "content": '只输出JSON，例如 {"steps":["阅读函数定义","练习返回值"]}。'},
                {"role": "user", "content": "为Python函数初学者安排两个学习步骤，每步十个字以内。"},
            ], task_type="planning", schema=PlanProbe, temperature=.1)
        result = PlanProbe.model_validate_json(completion.text)
        print(f"planning_probe=ok steps={len(result.steps)} elapsed={time.monotonic() - start:.1f}s", flush=True)
    except Exception as exc:
        print(f"planning_probe=failed type={type(exc).__name__} elapsed={time.monotonic() - start:.1f}s", flush=True)
        raise SystemExit(1) from None


asyncio.run(main())
PY
} 2>&1 | tee -a "$LOG_DIR/check_planning.log"
