from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field

from reflexlearn.api import service_deps
from reflexlearn.api.deps import get_current_user
from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.today import TodaySummary, build_today_summary
from reflexlearn.learning.today.profile import populate_today_profile
from reflexlearn.learning.today.repository import (
    GoalUnavailableError, load_today_data, select_today_goal,
)

router = APIRouter()
logger = logging.getLogger(__name__)


class SelectTodayGoal(BaseModel):
    space_id: int = Field(gt=0)


@router.get("/today", response_model=TodaySummary)
async def get_today(
    response: Response, user: CurrentUser = Depends(get_current_user),
) -> TodaySummary:
    response.headers["Cache-Control"] = "no-store"
    pool = await service_deps.safe_pg_pool()
    if pool is None:
        raise HTTPException(status_code=503, detail="today_data_unavailable")
    try:
        summary = build_today_summary(await load_today_data(pool, user))
    except Exception:
        logger.exception("今日学习概览读取失败")
        raise HTTPException(status_code=503, detail="today_data_unavailable") from None
    try:
        await populate_today_profile(pool, user, summary)
    except Exception:
        logger.exception("今日页读取学习画像失败")
        summary.degraded.append("profile")
    return summary


@router.put("/today/goal", status_code=204)
async def put_today_goal(
    body: SelectTodayGoal, user: CurrentUser = Depends(get_current_user),
) -> Response:
    pool = await service_deps.safe_pg_pool()
    if pool is None:
        raise HTTPException(status_code=503, detail="today_data_unavailable")
    try:
        await select_today_goal(pool, user, body.space_id)
    except GoalUnavailableError:
        raise HTTPException(status_code=404, detail="active_goal_not_found") from None
    except Exception:
        logger.exception("今日学习主线保存失败")
        raise HTTPException(status_code=503, detail="today_goal_save_failed") from None
    return Response(status_code=204)
