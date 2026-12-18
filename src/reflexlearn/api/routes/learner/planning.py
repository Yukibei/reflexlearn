from __future__ import annotations

import asyncio
import logging
from collections.abc import AsyncIterator
from uuid import uuid4

import asyncpg
import httpx
from pydantic import BaseModel

from reflexlearn.collaboration.traces import get_default_trace_store
from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.coaching.models import TutorMemory
from reflexlearn.learning.dossier.models import Dossier
from reflexlearn.learning.goals.planning import draft_path
from reflexlearn.learning.recommendation.agent import recommendation_brief
from reflexlearn.learning.spaces import SessionOutcome, get_space_store
from reflexlearn.llm_gateway.gateway import LLMGateway
from reflexlearn.orchestration.schemas import LearningPathPlan
from reflexlearn.safety import SafetyGateway

logger = logging.getLogger(__name__)
PLANNING_TIMEOUT_S = 45


class PlanningFrame(BaseModel):
    session_id: str = ""
    step: str = ""
    detail: str = ""
    error: str = ""
    status: str = ""
    content: str = ""


def _event(name: str, payload: BaseModel) -> str:
    return f"event: {name}\ndata: {payload.model_dump_json()}\n\n"


async def path_stream(
    pool: asyncpg.Pool, user: CurrentUser, dossier: Dossier,
    memories: list[TutorMemory], message: str, session_id: str,
    gateway: LLMGateway | None = None,
) -> AsyncIterator[str]:
    run_id = uuid4().hex
    yield _event("session", PlanningFrame(session_id=session_id))
    if not SafetyGateway().check_input(message).allowed:
        yield _event("error", PlanningFrame(error="这次请求无法处理，请调整学习目标或描述。"))
        yield _event("done", PlanningFrame(status="blocked"))
        return

    async def trace(node: str, count: int = 0) -> None:
        try:
            async with asyncio.timeout(3):
                await get_default_trace_store().record(
                    user_id=user.user_id, tenant_id=user.tenant_id, session_id=session_id,
                    node=node, event_type="agent_step", pg_pool=pool,
                    payload={"goal_id": dossier.goal_id, "profile_version": dossier.version,
                             "run_id": run_id, "steps": count},
                )
        except Exception:
            logger.warning("path trace unavailable node=%s run_id=%s", node, run_id)

    task: asyncio.Task[LearningPathPlan] | None = None
    try:
        async with asyncio.timeout(80):
            yield _event("agent_step", PlanningFrame(step="profile_context", detail=(
                f"已读取你确认的画像 v{dossier.version}；未自评的基础保持未知。" if dossier.version
                else "已读取当前目标；基础尚未确认，路线将保留起点检查。"
            )))
            await trace("profile_context")
            yield _event("agent_step", PlanningFrame(step="recall", detail="正在检索与目标相关的已发布资料。"))
            try:
                async with asyncio.timeout(15):
                    brief = await recommendation_brief(pool, user, int(dossier.goal_id))
            except Exception:
                logger.warning("path catalog recall unavailable run_id=%s", run_id, exc_info=True)
                brief = "本次目录检索未完成。只规划知识阶段，不声称已推荐或绑定具体资源。"
            await trace("recall")
            yield _event("agent_step", PlanningFrame(step="planner", detail="正在安排学习阶段、先修要求与检查点。"))
            async with asyncio.timeout(PLANNING_TIMEOUT_S):
                task = asyncio.create_task(draft_path(gateway or LLMGateway(), dossier, memories, brief, message))
                while not task.done():
                    done, _ = await asyncio.wait({task}, timeout=5)
                    if not done:
                        yield _event("heartbeat", PlanningFrame(status="planning"))
                plan = task.result()
            await trace("planner", len(plan.steps))
            # 先完成持久化，再给出成功结果；数据库失败不能宣称路线已保存。
            yield _event("agent_step", PlanningFrame(step="save_path", detail="正在保存路线，稍后即可开始第一个节点。"))
            async with asyncio.timeout(10):
                saved = await get_space_store().save_session_outcome(
                    space_id=dossier.goal_id, user_id=user.user_id, tenant_id=user.tenant_id,
                    outcome=SessionOutcome(
                        path_steps=[step.model_dump() for step in plan.steps],
                        path_summary=plan.summary, path_strategy=plan.strategy,
                    ), pg_pool=pool, require_persistence=True,
                )
            await trace("path_plan", len(plan.steps))
            yield _event("learning_path", plan)
            yield _event("agent_step", PlanningFrame(step="space_saved", detail=f"{len(plan.steps)}步路线已保存到当前目标。"))
            yield _event("assistant_message", PlanningFrame(content=(
                "学习路径已保存。打开下方“完整路径”即可查看阶段任务与检查点，并为当前节点选择资料。"
            )))
            yield _event("done", PlanningFrame(status="completed"))
            logger.info("path generation completed run_id=%s goal_id=%s saved=%s", run_id, dossier.goal_id, saved["path_saved"])
    except (TimeoutError, httpx.TimeoutException):
        logger.warning("path generation timeout run_id=%s", run_id)
        yield _event("error", PlanningFrame(error="本次路径规划超时，尚未确认保存成功。可查看当前路径后重试；已保存的画像仍然保留。"))
        yield _event("done", PlanningFrame(status="timeout"))
    except Exception:
        logger.exception("path generation failed run_id=%s", run_id)
        yield _event("error", PlanningFrame(error="本次路径未能生成并保存。请稍后重试，已保存的画像仍然保留。"))
        yield _event("done", PlanningFrame(status="failed"))
    finally:
        if task is not None and not task.done():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
