#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"

ensure_logs
cd_root
use_local_network
use_python_defaults
export FRONTEND_PORT="$(env_port FRONTEND_PORT 23002)"

{
  log_header "check_local_session"
  "$(uv_cmd)" run --no-sync python - <<'PY'
import asyncio
import os

import httpx

from reflexlearn.api.routes.auth import LoginRequest, LoginResponse
from reflexlearn.common.auth import CurrentUser
from reflexlearn.common.config import get_settings
from reflexlearn.learning.space_models import SpaceDetail, SpaceList
from reflexlearn.learning.today import TodaySummary


async def main() -> None:
    settings = get_settings()
    base_url = f"http://127.0.0.1:{int(os.environ['FRONTEND_PORT'])}/api"
    async with httpx.AsyncClient(base_url=base_url, timeout=30, trust_env=False) as client:
        login = await client.post(
            "/auth/login",
            json=LoginRequest(
                username=settings.auth_demo_username,
                password=settings.auth_demo_password,
            ).model_dump(),
        )
        login.raise_for_status()
        session = LoginResponse.model_validate_json(login.text)
        identity = await client.get("/auth/me")
        identity.raise_for_status()
        user = CurrentUser.model_validate_json(identity.text)
        if user != session.user:
            raise RuntimeError("Cookie 会话身份与登录结果不一致")
        print("login_and_cookie_session=ok")
        for route in ("/today", "/spaces", "/profile", "/resources"):
            result = await client.get(route)
            result.raise_for_status()
            print(f"GET {route}=ok")
            if route == "/spaces":
                listing = SpaceList.model_validate_json(result.text)
                if listing.degraded:
                    raise RuntimeError("学习目标读取降级")
                required = {"concepts", "node_count", "resource_count", "done_count"}
                for goal in listing.items:
                    if not required <= goal.model_fields_set:
                        raise RuntimeError("学习目标概览缺少新字段")
                    detail_response = await client.get(f"/spaces/{goal.space_id}/detail")
                    detail_response.raise_for_status()
                    detail = SpaceDetail.model_validate_json(detail_response.text)
                    if detail.degraded or "resource_count" not in detail.model_fields_set:
                        raise RuntimeError("学习目标详情契约不可用")
                    if any("has_content" not in item.model_fields_set for item in detail.resources):
                        raise RuntimeError("学习资源缺少正文状态")
                    if any(item.item_id is None for item in detail.steps):
                        raise RuntimeError("学习路径节点缺少标识")
                    if any(not {"resources", "knowledge_points", "learning_feedback"} <= item.model_fields_set for item in detail.steps):
                        raise RuntimeError("节点学习内容接口缺少新字段")
                    if any("study_status" not in item.model_fields_set for item in detail.resources):
                        raise RuntimeError("学习资源缺少真实学习状态")
                    done = sum(item.mastery_status == "done" for item in detail.steps)
                    expected = done / len(detail.steps) if detail.steps else 0.0
                    if abs(detail.progress - expected) > 0.0001:
                        raise RuntimeError("学习目标进度与节点状态不一致")
                    print(
                        f"space={goal.space_id} nodes={goal.node_count} "
                        f"done={goal.done_count} resources={detail.resource_count} contract=ok"
                    )
                print(f"spaces_contract=ok count={len(listing.items)}")
            if route == "/today":
                summary = TodaySummary.model_validate_json(result.text)
                overview = summary.overview
                print(
                    f"today_state={overview.state} nodes={overview.node_count} "
                    f"done={overview.done_count} resources={overview.resource_count} "
                    f"unreviewed={overview.review_count}"
                )


asyncio.run(main())
PY
} 2>&1 | tee -a "$LOG_DIR/check_local_session.log"
