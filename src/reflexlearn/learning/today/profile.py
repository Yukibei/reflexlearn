from __future__ import annotations

import logging

import asyncpg
from pydantic import BaseModel, Field, ValidationError

from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.dossier.repository import load_dossier
from reflexlearn.memory import session_store

from .models import TodayAssessment, TodayGoalProfile, TodayProfileSignal, TodaySummary

logger = logging.getLogger(__name__)


class ProfilePreferences(BaseModel):
    resource_mix: str = ""
    language: str = ""
    prefer_code_examples: bool | None = None


class ProfileEvidence(BaseModel):
    goal: str = ""
    weak_points: list[str] = Field(default_factory=list)
    source_note: str = ""
    preferences: ProfilePreferences = Field(default_factory=ProfilePreferences)


async def populate_today_profile(pool: asyncpg.Pool, user: CurrentUser, summary: TodaySummary) -> None:
    space_id = summary.overview.selected_space_id
    if space_id:
        dossier = await load_dossier(pool, user, int(space_id))
        if dossier.version:
            summary.goal_profile = TodayGoalProfile(
                formats=list(dict.fromkeys(dossier.preferences.formats)),
                weekly_minutes=dossier.preferences.weekly_minutes,
                assessments=[
                    TodayAssessment(concept=axis.concept, level=axis.level, evidence=axis.evidence)
                    for axis in dossier.knowledge if axis.level is not None
                ],
            )
            return
    summary.profile_signals = await account_signals(user, summary.current_goal)


async def account_signals(user: CurrentUser, selected_goal: str) -> list[TodayProfileSignal]:
    try:
        evidence = ProfileEvidence.model_validate(
            await session_store.load_profile(user.user_id, tenant_id=user.tenant_id)
        )
    except ValidationError:
        logger.warning("画像结构不可用，今日页不展示画像")
        return []
    basis = evidence.source_note or "来自账户画像，待确认"
    prefs = evidence.preferences
    signals: list[TodayProfileSignal] = []
    language = {"zh": "中文", "en": "英文"}.get(prefs.language, prefs.language)
    code = "" if prefs.prefer_code_examples is None else ("代码实例" if prefs.prefer_code_examples else "少用代码")
    for label, value in (("学习方式", prefs.resource_mix), ("讲解语言", language), ("偏好形式", code)):
        if value.strip():
            signals.append(TodayProfileSignal(
                label=label, value=value.strip(), scope="account", basis=basis,
            ))
    if selected_goal.strip() and evidence.goal.strip() == selected_goal.strip():
        for point in dict.fromkeys(p.strip() for p in evidence.weak_points if p.strip()):
            signals.append(TodayProfileSignal(
                kind="focus", label="待巩固", value=point, scope="goal", basis=basis,
            ))
    return signals
