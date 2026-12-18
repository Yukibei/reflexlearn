import asyncio
from contextlib import AsyncExitStack
import os
from typing import TypeVar

import asyncpg
import httpx
from pydantic import BaseModel

from fixtures import Fixture, Identity
from reflexlearn.api.routes.auth import LoginRequest, LoginResponse
from reflexlearn.common.config import get_settings
from reflexlearn.common.logging import configure_logging
from reflexlearn.learning.dossier.models import Dossier, DossierInput, KnowledgeAxis, LearningPreferences
from reflexlearn.learning.library.models import CreateResource, ResourceSaved
from reflexlearn.learning.library.publishing.models import CatalogAction, CatalogInput, ManagedCatalogDetail
from reflexlearn.learning.nodes.models import MaterialInput, MaterialSaved, NodeCompletionInput
from reflexlearn.learning.recommendation.models import IndexReport
from reflexlearn.learning.resource_discovery import DiscoverResourceRequest, ResourceDiscoveryResult

Model = TypeVar("Model", bound=BaseModel)


async def request(client: httpx.AsyncClient, method: str, path: str, model: type[Model], body: BaseModel | None = None) -> Model:
    response = await client.request(method, path, json=body.model_dump(mode="json") if body else None,
                                    headers={"X-CSRF-Token": client.cookies.get("reflexlearn_csrf", "")})
    response.raise_for_status()
    return model.model_validate_json(response.text)


async def login(stack: AsyncExitStack, identity: Identity) -> httpx.AsyncClient:
    client = await stack.enter_async_context(httpx.AsyncClient(
        base_url=f"http://127.0.0.1:{int(os.environ['FRONTEND_PORT'])}/api/", timeout=90, trust_env=False,
    ))
    session = await request(client, "POST", "auth/login", LoginResponse,
                            LoginRequest(username=identity.username, password=identity.password))
    assert session.user.role == identity.role and session.user.tenant_id == identity.tenant
    return client


async def discover(client: httpx.AsyncClient, fixture: Fixture) -> ResourceDiscoveryResult:
    return await request(client, "POST", "resources/discover", ResourceDiscoveryResult,
                         DiscoverResourceRequest(item_id=fixture.item_id, sources=["internal"], limit=24))


async def denied(client: httpx.AsyncClient, method: str, path: str, body: BaseModel | None = None) -> None:
    response = await client.request(method, path, json=body.model_dump(mode="json") if body else None,
                                    headers={"X-CSRF-Token": client.cookies.get("reflexlearn_csrf", "")})
    assert response.status_code in {403, 404}, f"{path}: {response.status_code}"


async def verify(fixture: Fixture) -> None:
    async with AsyncExitStack() as stack:
        manager, learner, peer, outsider = [await login(stack, identity) for identity in fixture.identities]
        for client in (learner, peer, outsider):
            response = await client.get("admin/resources")
            assert response.status_code == 403
        for client in (peer, outsider):
            await denied(client, "POST", "resources/discover", DiscoverResourceRequest(goal_id=fixture.goal_id))
            await denied(client, "POST", "resources/discover", DiscoverResourceRequest(item_id=fixture.item_id))
        print("role_and_goal_node_isolation=ok")
        catalog_input = CatalogInput(
            type="doc", title="Python 函数与参数｜独立验收", summary="Python 函数、参数与返回值学习资料",
            author="自动验收", topic_id="python", tags=["Python", "函数"], estimated_minutes=20,
            content="# Python 函数\n\ndef double(value):\n    return value * 2\n\n参数接收输入，return 返回计算结果。",
        )
        catalog = await request(manager, "POST", "admin/resources", ManagedCatalogDetail, catalog_input)
        resource_id = catalog.resource.resource_id
        assert catalog.state == "draft" and not (await discover(learner, fixture)).items
        await denied(learner, "GET", f"library/catalog/{resource_id}")
        published = await request(manager, "POST", f"admin/resources/{resource_id}/state", ManagedCatalogDetail,
                                  CatalogAction(action="publish", expected_version=catalog.version))
        if published.index_report and published.index_report.status == "pending":
            print("index_cold_start=pending retry_after_first_load")
            report = await request(manager, "POST", f"admin/resources/{resource_id}/index", IndexReport)
        else:
            report = published.index_report
        assert report and report.status == "ready", report
        result = await discover(learner, fixture)
        assert result.profile_version == 0 and result.goal_id == str(fixture.goal_id)
        assert [item.catalog_id for item in result.items] == [resource_id]
        current = await request(learner, "POST", "resources/discover", ResourceDiscoveryResult,
                                DiscoverResourceRequest(use_current_goal=True, sources=["internal"]))
        assert current.goal_id == str(fixture.goal_id) and current.items[0].catalog_id == resource_id
        assert any(trace.route == "semantic" and trace.status == "used" for trace in result.traces), result.traces
        print("draft_publish_real_semantic_recall=ok")
        dossier_input = DossierInput(expected_version=0, knowledge=[
            KnowledgeAxis(concept="Python 函数", level=1, evidence="独立验收输入，仅验证数据链路"),
        ], preferences=LearningPreferences(formats=["doc"], weekly_minutes=60))
        dossier = await request(learner, "PUT", f"profile/goals/{fixture.goal_id}", Dossier, dossier_input)
        result = await discover(learner, fixture)
        assert dossier.version == result.profile_version == 1
        stale = await learner.put(f"profile/goals/{fixture.goal_id}", json=dossier_input.model_dump(),
            headers={"X-CSRF-Token": learner.cookies.get("reflexlearn_csrf", "")})
        assert stale.status_code == 409
        assert "符合已确认的资料形式偏好" in result.items[0].evidence.adjustments
        dossier_input.expected_version = 1
        dossier_input.preferences.formats = ["video"]
        await request(learner, "PUT", f"profile/goals/{fixture.goal_id}", Dossier, dossier_input)
        updated = await discover(learner, fixture)
        assert updated.profile_version == 2 and updated.items[0].rank_score < result.items[0].rank_score
        assert "符合已确认的资料形式偏好" not in updated.items[0].evidence.adjustments
        print("confirmed_profile_version_and_preference=ok")
        saved = await request(learner, "POST", "library/resources", ResourceSaved, CreateResource(catalog_id=resource_id))
        duplicate = await request(learner, "POST", "library/resources", ResourceSaved, CreateResource(catalog_id=resource_id))
        assert duplicate.duplicate and duplicate.resource_id == saved.resource_id
        material = await request(learner, "POST", f"plan/items/{fixture.item_id}/materials", MaterialSaved,
                                 MaterialInput(resource_id=saved.resource_id))
        assert material.resource_id == saved.resource_id
        await denied(peer, "POST", f"plan/items/{fixture.item_id}/materials", MaterialInput(resource_id=saved.resource_id))
        completion = await learner.patch(f"plan/items/{fixture.item_id}/status",
            json=NodeCompletionInput(status="done", note="独立验收：已运行函数并理解返回值", resource_ids=[saved.resource_id]).model_dump(),
            headers={"X-CSRF-Token": learner.cookies.get("reflexlearn_csrf", "")})
        completion.raise_for_status()
        after = await discover(learner, fixture)
        assert "已有完成记录，优先展示其他资料" in after.items[0].evidence.adjustments
        assert after.items[0].rank_score < updated.items[0].rank_score
        state: str = await fixture.pool.fetchval("SELECT study_status FROM resources WHERE id=$1", int(saved.resource_id))
        assert state == "done"
        print("save_deduplicate_bind_complete_recommendation_feedback=ok")
        await denied(outsider, "GET", f"library/catalog/{resource_id}")
        await denied(peer, "GET", f"resources/{saved.resource_id}/detail")
        withdrawn = await request(manager, "POST", f"admin/resources/{resource_id}/state", ManagedCatalogDetail,
                                  CatalogAction(action="withdraw", expected_version=published.version))
        assert withdrawn.index_report and withdrawn.index_report.status == "removed"
        assert not (await discover(learner, fixture)).items
        await denied(learner, "GET", f"library/catalog/{resource_id}")
        copy = await learner.get(f"resources/{saved.resource_id}/detail")
        copy.raise_for_status()
        print("withdraw_no_recommendation_private_copy_retained=ok")


async def main() -> None:
    configure_logging()
    settings = get_settings()
    if settings.app_env.lower() != "development":
        raise RuntimeError("此验收脚本仅支持本地开发环境")
    pool = await asyncpg.create_pool(settings.database_url, min_size=1, max_size=3)
    fixture = Fixture(pool)
    try:
        await fixture.create()
        await verify(fixture)
        print("recommendation_workflow=ok")
    finally:
        try:
            await fixture.cleanup()
        finally:
            await pool.close()


if __name__ == "__main__":
    asyncio.run(main())
