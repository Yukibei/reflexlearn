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
  log_header "check_resource_ready"
  "$(uv_cmd)" run --no-sync python - <<'PY'
import asyncio
import os

import httpx

from reflexlearn.api.routes.auth import LoginRequest
from reflexlearn.common.config import get_settings
from reflexlearn.learning.library.models import CatalogDetail, LibraryOverview, UnitDetail
from reflexlearn.learning.resource_discovery import DiscoverResourceRequest, ResourceDiscoveryResult


async def main() -> None:
    settings = get_settings()
    base = f"http://127.0.0.1:{int(os.environ['FRONTEND_PORT'])}"
    async with httpx.AsyncClient(base_url=base, timeout=90, trust_env=False) as client:
        health = await client.get("/api/health")
        health.raise_for_status()
        login = await client.post("/api/auth/login", json=LoginRequest(
            username=settings.auth_demo_username,
            password=settings.auth_demo_password,
        ).model_dump())
        login.raise_for_status()
        response = await client.get("/api/library")
        response.raise_for_status()
        library = LibraryOverview.model_validate_json(response.text)
        if library.degraded:
            raise RuntimeError(f"资源库读取降级：{library.degraded}")
        print(f"library=ok catalog={len(library.catalog)} personal={library.total}")
        if not library.topics or not library.units:
            raise RuntimeError("资源库缺少专题或学习单元")
        print(f"curriculum=ok topics={len(library.topics)} units={len(library.units)}")
        unit_response = await client.get("/api/library/units/linear-model")
        unit_response.raise_for_status()
        unit = UnitDetail.model_validate_json(unit_response.text)
        if len(unit.lessons) != 2 or any(not lesson.content.strip() for lesson in unit.lessons):
            raise RuntimeError("线性回归知识卡或练习正文不完整")
        print(f"unit_detail=ok lessons={len(unit.lessons)}")
        if library.catalog:
            detail = await client.get(f"/api/library/catalog/{library.catalog[0].resource_id}")
            detail.raise_for_status()
            CatalogDetail.model_validate_json(detail.text)
            print("catalog_detail=ok")
        if library.items:
            detail = await client.get(f"/api/resources/{library.items[0].resource_id}/detail")
            detail.raise_for_status()
            print("personal_detail=ok")
        if os.environ.get("CHECK_RESOURCE_SEARCH") == "1":
            discovery = await client.post(
                "/api/resources/discover",
                json=DiscoverResourceRequest(goal="Python 函数", kinds=["external_video", "official_doc", "oer"], limit=24).model_dump(),
                headers={"X-CSRF-Token": client.cookies.get("reflexlearn_csrf", "")},
            )
            discovery.raise_for_status()
            results = ResourceDiscoveryResult.model_validate_json(discovery.text)
            courses = [item for item in results.items if item.type == "oer" and item.catalog_id]
            documents = [item for item in results.items if item.type == "official_doc"]
            if not courses or not documents:
                raise RuntimeError("统一发现结果缺少已收录的Python课程或文档")
            print(f"unified_search=ok courses={len(courses)} documents={len(documents)}")
            actual = [item for item in results.items if item.href.startswith("https://www.bilibili.com/video/")]
            state = "ok" if actual else "unavailable"
            print(f"video_search={state} results={len(actual)} status={','.join(results.degraded) or 'ok'}")
            for video in actual[:1]:
                print(f"video_sample={video.title} href={video.href} embed={bool(video.embed_url)}")
        page = await client.get("/resources?q=Python#resource-results")
        page.raise_for_status()
        print(f"resource_page={page.status_code}")


asyncio.run(main())
PY
} 2>&1 | tee -a "$LOG_DIR/check_resource_ready.log"
