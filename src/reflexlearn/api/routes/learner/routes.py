from __future__ import annotations

import asyncpg
from fastapi import APIRouter, Depends, HTTPException

from reflexlearn.api.deps import get_current_user
from reflexlearn.api.service_deps import require_pg_pool as database
from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.dossier.account import announcements, read_account, save_account
from reflexlearn.learning.dossier.growth import GrowthWorkspace, load_growth
from reflexlearn.learning.dossier.models import (
    AccountDetails, AccountInfo, AnnouncementList, Dossier, DossierInput, ProfileWorkspace,
)
from reflexlearn.learning.dossier.repository import profile_workspace, save_dossier

router = APIRouter()


@router.get("/profile/workspace", response_model=ProfileWorkspace)
async def profile_page(
    user: CurrentUser = Depends(get_current_user), pool: asyncpg.Pool = Depends(database),
) -> ProfileWorkspace:
    return await profile_workspace(pool, user)


@router.put("/profile/goals/{goal_id}", response_model=Dossier)
async def update_profile(
    goal_id: int, body: DossierInput, user: CurrentUser = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(database),
) -> Dossier:
    return await save_dossier(pool, user, goal_id, body)


@router.get("/growth/workspace", response_model=GrowthWorkspace)
async def growth_page(
    user: CurrentUser = Depends(get_current_user), pool: asyncpg.Pool = Depends(database),
) -> GrowthWorkspace:
    return await load_growth(pool, user)


@router.get("/account", response_model=AccountInfo)
async def get_account(
    user: CurrentUser = Depends(get_current_user), pool: asyncpg.Pool = Depends(database),
) -> AccountInfo:
    return await read_account(pool, user)


@router.put("/account", response_model=AccountInfo)
async def put_account(
    body: AccountDetails, user: CurrentUser = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(database),
) -> AccountInfo:
    return await save_account(pool, user, body)


@router.get("/notifications", response_model=AnnouncementList)
async def get_notifications(
    user: CurrentUser = Depends(get_current_user), pool: asyncpg.Pool = Depends(database),
) -> AnnouncementList:
    return await announcements(pool, user)


@router.post("/notifications/{announcement_id}/read", response_model=AnnouncementList)
async def read_notification(
    announcement_id: int, user: CurrentUser = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(database),
) -> AnnouncementList:
    marked = await pool.fetchval(
        """INSERT INTO announcement_reads(announcement_id,user_id,tenant_id)
           SELECT id,$1,$2 FROM system_announcements
           WHERE id=$3 AND tenant_id=$2 AND state='published' AND published_at<=NOW() AND withdrawn_at IS NULL
           ON CONFLICT(announcement_id,user_id,tenant_id) DO UPDATE SET read_at=announcement_reads.read_at
           RETURNING announcement_id""",
        user.user_id, user.tenant_id, announcement_id,
    )
    if marked is None:
        raise HTTPException(404, "公告不存在")
    return await announcements(pool, user)
