#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"
ensure_logs
cd_root
use_local_network
use_python_defaults
export FRONTEND_PORT="$(env_port FRONTEND_PORT 23002)"
export REFLEXLEARN_LOG_FILE="$LOG_DIR/check_learner_ready.log"
{
  log_header "check_learner_ready"
  "$(uv_cmd)" run --no-sync python - <<'PY'
import asyncio
import os

import httpx

from reflexlearn.api.routes.auth import LoginRequest, LoginResponse
from reflexlearn.common.config import get_settings
from reflexlearn.learning.dossier.growth import GrowthWorkspace
from reflexlearn.learning.dossier.models import AccountInfo, AnnouncementList, ProfileWorkspace


async def main() -> None:
    settings = get_settings()
    origin = f"http://127.0.0.1:{int(os.environ['FRONTEND_PORT'])}"
    async with httpx.AsyncClient(base_url=origin, timeout=60, trust_env=False) as client:
        response = await client.post("/api/auth/login", json=LoginRequest(
            username=settings.auth_demo_username, password=settings.auth_demo_password,
        ).model_dump())
        response.raise_for_status()
        LoginResponse.model_validate_json(response.text)
        for route, model in (
            ("/profile/workspace", ProfileWorkspace), ("/growth/workspace", GrowthWorkspace),
            ("/account", AccountInfo), ("/notifications", AnnouncementList),
        ):
            response = await client.get("/api" + route)
            response.raise_for_status()
            model.model_validate_json(response.text)
            print(f"GET {route}=ok")
        for route in ("/profile", "/growth", "/account"):
            response = await client.get(route)
            response.raise_for_status()
            print(f"page {route}=ok")
    print("只读就绪检查完成，未保存画像、生成计划或调用模型。")


asyncio.run(main())
PY
} 2>&1 | tee -a "$LOG_DIR/check_learner_ready.log"
