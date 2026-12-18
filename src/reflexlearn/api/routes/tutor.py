"""导师即时答疑、带学会话和可确认学习记忆入口。"""

from __future__ import annotations

import logging
from uuid import UUID, uuid4

import asyncpg
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from reflexlearn.learning.coaching.agent import run_coaching
from reflexlearn.learning.coaching.context import load_context
from reflexlearn.learning.coaching.models import (
    DoneEvent, ErrorEvent, MemoryReview, SessionEvent, TutorContext,
    TutorHistory, TutorMemory, TutorRequest,
)
from reflexlearn.learning.coaching.persistence import load_history, review_memory

from reflexlearn.api.deps import get_current_user
from reflexlearn.api.service_deps import safe_pg_pool
from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.tutoring import answer_question, answer_with_workspace
from reflexlearn.llm_gateway.gateway import LLMGateway
from reflexlearn.orchestration.intent import TutorIntent, rule_intent
from reflexlearn.safety import SafetyGateway

logger = logging.getLogger(__name__)
router = APIRouter()

_gateway: LLMGateway | None = None


def _get_gateway() -> LLMGateway:
    global _gateway
    if _gateway is None:
        _gateway = LLMGateway()
    return _gateway


def set_gateway_for_tests(gateway) -> None:
    global _gateway
    _gateway = gateway


def reset_gateway_for_tests() -> None:
    global _gateway
    _gateway = None


class TutorAskRequest(BaseModel):
    question: str
    context_hint: str = ""


class TutorReply(BaseModel):
    answer: str
    degraded: bool = False
    blocked: bool = False
    reasons: list[str] = []


@router.post("/tutor/ask")
async def tutor_ask(req: TutorAskRequest, user: CurrentUser = Depends(get_current_user)):
    decision = SafetyGateway().check_input(req.question)
    if not decision.allowed:
        return TutorReply(answer="", blocked=True, reasons=decision.reasons)

    intent = rule_intent(req.question)
    if intent is not None and intent.intent is TutorIntent.WORKSPACE_QUERY:
        result = await answer_with_workspace(
            req.question,
            user_id=user.user_id,
            tenant_id=user.tenant_id,
            gateway=_get_gateway(),
            pg_pool=await safe_pg_pool(),
        )
    else:
        result = await answer_question(
            req.question,
            user_id=user.user_id,
            tenant_id=user.tenant_id,
            gateway=_get_gateway(),
            context_hint=req.context_hint,
        )
    return TutorReply(answer=result.answer, degraded=result.degraded)


async def _coaching_pool() -> asyncpg.Pool:
    pool = await safe_pg_pool()
    if pool is None:
        raise HTTPException(status_code=503, detail="tutor_data_unavailable")
    return pool


@router.get("/tutor/context", response_model=TutorContext)
async def tutor_context(
    response: Response, user: CurrentUser = Depends(get_current_user),
) -> TutorContext:
    response.headers["Cache-Control"] = "no-store"
    try:
        return await load_context(await _coaching_pool(), user)
    except HTTPException:
        raise
    except Exception:
        logger.exception("导师上下文读取失败")
        raise HTTPException(status_code=503, detail="tutor_data_unavailable") from None


@router.get("/tutor/history", response_model=TutorHistory)
async def tutor_history(
    response: Response, session_id: str = Query(default="", max_length=128),
    goal_id: str = Query(default="", max_length=24),
    user: CurrentUser = Depends(get_current_user),
) -> TutorHistory:
    response.headers["Cache-Control"] = "no-store"
    pool = await _coaching_pool()
    try:
        context = await load_context(pool, user)
        if goal_id != context.today.overview.selected_space_id:
            raise HTTPException(status_code=409, detail="tutor_goal_changed")
        return TutorHistory(turns=await load_history(pool, user, session_id, goal_id))
    except HTTPException:
        raise
    except Exception:
        logger.exception("导师会话恢复失败")
        raise HTTPException(status_code=503, detail="tutor_history_unavailable") from None


@router.patch("/tutor/memories/{memory_id}", response_model=TutorMemory)
async def tutor_review_memory(
    memory_id: UUID, body: MemoryReview, user: CurrentUser = Depends(get_current_user),
) -> TutorMemory:
    if body.content and SafetyGateway().check_output(body.content).redacted_text != body.content:
        raise HTTPException(status_code=400, detail="memory_content_blocked")
    try:
        memory = await review_memory(await _coaching_pool(), user, memory_id, body)
    except HTTPException:
        raise
    except Exception:
        logger.exception("导师记忆确认失败")
        raise HTTPException(status_code=503, detail="memory_save_failed") from None
    if memory is None:
        raise HTTPException(status_code=409, detail="memory_changed_or_unavailable")
    return memory


def _coaching_event(name: str, payload: BaseModel) -> str:
    return f"event: {name}\ndata: {payload.model_dump_json()}\n\n"


@router.post("/tutor/chat")
async def tutor_chat(body: TutorRequest, user: CurrentUser = Depends(get_current_user)):
    if not SafetyGateway().check_input(body.message).allowed:
        raise HTTPException(status_code=400, detail="input_blocked")
    pool = await _coaching_pool()
    try:
        context = await load_context(pool, user)
        if body.goal_id != context.today.overview.selected_space_id:
            raise HTTPException(status_code=409, detail="tutor_goal_changed")
        body.session_id = body.session_id or uuid4().hex
        history = await load_history(pool, user, body.session_id, body.goal_id)
    except HTTPException:
        raise
    except Exception:
        logger.exception("导师带学准备失败")
        raise HTTPException(status_code=503, detail="tutor_data_unavailable") from None

    async def stream():
        yield _coaching_event("session", SessionEvent(session_id=body.session_id))
        try:
            async for event in run_coaching(body, context, history, user, pool, _get_gateway()):
                yield _coaching_event(event.event, event.payload)
        except Exception:
            logger.exception("导师带学流程中断")
            yield _coaching_event("error", ErrorEvent(error="带学流程暂时中断，请稍后重试。"))
            yield _coaching_event("done", DoneEvent(status="failed"))
    return StreamingResponse(
        stream(), media_type="text/event-stream",
        headers={"Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no"},
    )
