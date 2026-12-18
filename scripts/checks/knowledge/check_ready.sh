#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../_lib.sh"
ensure_logs
cd_root
use_local_network
use_python_defaults
export API_PORT="$(env_port API_PORT 28000)"
export FRONTEND_PORT="$(env_port FRONTEND_PORT 23002)"
{
  log_header "check_knowledge_ready"
  "$(uv_cmd)" run --no-sync python - <<'PY'
import asyncio
import os

import httpx

from reflexlearn.api.routes.auth import LoginRequest
from reflexlearn.common.config import get_settings
from reflexlearn.learning.knowledge.models import DocumentDetail, DocumentOverview

async def main() -> None:
    settings = get_settings()
    api = f"http://127.0.0.1:{os.environ['API_PORT']}"
    frontend = f"http://127.0.0.1:{os.environ['FRONTEND_PORT']}"
    async with httpx.AsyncClient(base_url=api, timeout=30, trust_env=False) as client:
        schema = await client.get("/openapi.json")
        schema.raise_for_status()
        if "/api/knowledge/documents/{doc_id}/ask" not in schema.text:
            raise RuntimeError("knowledge_api=stale: 当前进程尚未加载知识工作台接口")
        unauthorized = await client.get("/api/knowledge/documents")
        if unauthorized.status_code != 401:
            raise RuntimeError(f"knowledge_auth=unexpected_{unauthorized.status_code}")
        login = await client.post("/api/auth/login", json=LoginRequest(
            username=settings.auth_demo_username, password=settings.auth_demo_password,
        ).model_dump())
        login.raise_for_status()
        response = await client.get("/api/knowledge/documents")
        response.raise_for_status()
        overview = DocumentOverview.model_validate_json(response.text)
        print(f"knowledge_api=ok documents={len(overview.items)}")
        if overview.items:
            detail = await client.get(f"/api/knowledge/documents/{overview.items[0].doc_id}")
            detail.raise_for_status()
            document = DocumentDetail.model_validate_json(detail.text)
            print(f"knowledge_detail=ok status={document.status} sections={len(document.sections)}")
        missing = await client.get("/api/knowledge/documents/missing-document")
        if missing.status_code != 404:
            raise RuntimeError(f"knowledge_missing=unexpected_{missing.status_code}")
        print("knowledge_auth=ok missing_document=404")
        page = await client.get(f"{frontend}/knowledge", timeout=90)
        page.raise_for_status()
        if "KnowledgeWorkspace" not in page.text:
            raise RuntimeError("knowledge_page=stale: 页面未加载工作台组件")
        print(f"knowledge_page={page.status_code}")

asyncio.run(main())
PY
} 2>&1 | tee -a "$LOG_DIR/check_knowledge_ready.log"
