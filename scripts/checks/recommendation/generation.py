import asyncio
import json
import time
import sys
from collections.abc import AsyncIterator
from contextlib import AsyncExitStack
from uuid import uuid4

import asyncpg

from fixtures import Fixture
from workflow import login
from reflexlearn.api.routes.learner.planning import path_stream
from reflexlearn.common.auth import CurrentUser
from reflexlearn.common.config import get_settings
from reflexlearn.common.logging import configure_logging
from reflexlearn.learning.dossier.models import DossierInput, LearningPreferences
from reflexlearn.learning.dossier.repository import save_dossier


async def http_blocks(fixture: Fixture) -> AsyncIterator[str]:
    async with AsyncExitStack() as stack:
        client = await login(stack, fixture.identities[1])
        peer = await login(stack, fixture.identities[2])
        body = {"space_id": fixture.goal_id, "message": "根据当前目标和画像安排学习路径。"}
        denied = await peer.post("plan/generate", json=body,
                                headers={"X-CSRF-Token": peer.cookies.get("reflexlearn_csrf", "")})
        assert denied.status_code in {403, 404}
        print("path_generation_ownership=ok", flush=True)
        async with client.stream("POST", "plan/generate", json=body,
                                 headers={"X-CSRF-Token": client.cookies.get("reflexlearn_csrf", "")}) as response:
            response.raise_for_status()
            assert response.headers.get("content-encoding") is None, "SSE不应经过压缩缓冲"
            print("sse_content_encoding=none", flush=True)
            block = ""
            async for line in response.aiter_lines():
                if not line and block:
                    yield block + "\n"
                    block = ""
                else:
                    block += line + "\n"


async def main() -> None:
    configure_logging()
    settings = get_settings()
    if settings.app_env.lower() != "development":
        raise ValueError("仅支持本地开发环境")
    pool = await asyncpg.create_pool(settings.database_url, min_size=1, max_size=3)
    fixture = Fixture(pool)
    start = time.monotonic()
    try:
        await fixture.create()
        learner = fixture.identities[1]
        user = CurrentUser(user_id=learner.username, tenant_id=fixture.tenant)
        dossier = await save_dossier(pool, user, fixture.goal_id, DossierInput(
            expected_version=0, preferences=LearningPreferences(weekly_minutes=120, formats=["doc", "quiz"]),
        ))
        success = False
        stream = http_blocks(fixture) if "--http" in sys.argv else path_stream(
            pool, user, dossier, [], "请为当前目标生成学习路径，只需讲解文档和练习。", uuid4().hex,
        )
        async with asyncio.timeout(95):
            async for block in stream:
                event = next((line[7:] for line in block.splitlines() if line.startswith("event: ")), "")
                data = next((line[6:] for line in block.splitlines() if line.startswith("data: ")), "{}")
                payload: object = json.loads(data)
                step = payload.get("step", "") if isinstance(payload, dict) else ""
                if event != "resource_delta":
                    print(f"elapsed={time.monotonic() - start:.1f}s event={event} step={step}", flush=True)
                if event == "error":
                    raise AssertionError(payload)
                if event == "done":
                    success = isinstance(payload, dict) and payload.get("status") == "completed"
        assert success
        count = await pool.fetchval(
            "SELECT COUNT(*) FROM path_items WHERE path_id=(SELECT id FROM learning_paths "
            "WHERE goal_id=$1 ORDER BY created_at DESC,id DESC LIMIT 1)", fixture.goal_id,
        )
        assert 2 <= count <= 6
        assert not await pool.fetchval("SELECT COUNT(*) FROM resources WHERE goal_id=$1", fixture.goal_id)
        print(f"persisted_stages={count} eager_material_generation=none", flush=True)
        print("generation_probe=finished", flush=True)
    except TimeoutError:
        print(f"generation_probe=timeout elapsed={time.monotonic() - start:.1f}s", flush=True)
        raise SystemExit(1) from None
    finally:
        await pool.execute("DELETE FROM collaboration_traces WHERE tenant_id=$1", fixture.tenant)
        await fixture.cleanup()
        await pool.close()


asyncio.run(main())
