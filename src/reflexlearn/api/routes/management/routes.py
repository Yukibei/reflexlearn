from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
import asyncpg

from reflexlearn.api.deps import require_roles
from reflexlearn.api.service_deps import require_pg_pool as database
from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.management.announcements import change_announcement, list_announcements, save_announcement
from reflexlearn.learning.management.models import (
    AccountStatusInput, AnnouncementAction, AnnouncementInput, AnnouncementPage,
    ManagedAnnouncement, ManagementOverview, UserPage,
)
from reflexlearn.learning.management.repository import overview, users
from reflexlearn.security.audit import AuditEvent, AuditLog

router = APIRouter(prefix="/admin", dependencies=[Depends(require_roles("admin"))])


@router.get("/overview", response_model=ManagementOverview)
async def get_overview(
    user: CurrentUser = Depends(require_roles("admin")), pool: asyncpg.Pool = Depends(database),
) -> ManagementOverview:
    return await overview(pool, user)


@router.get("/users", response_model=UserPage)
async def get_users(
    q: str = Query(default="", max_length=120), page: int = Query(default=1, ge=1, le=100000),
    role: Literal["", "student", "admin", "teacher", "evaluator"] = "",
    status: Literal["", "enabled", "disabled"] = "",
    user: CurrentUser = Depends(require_roles("admin")), pool: asyncpg.Pool = Depends(database),
) -> UserPage:
    return await users(pool, user, q.strip(), page, role, status)


@router.patch("/users/{user_id}/status")
async def change_user_status(
    user_id: str, body: AccountStatusInput, user: CurrentUser = Depends(require_roles("admin")),
    pool: asyncpg.Pool = Depends(database),
) -> AccountStatusInput:
    changed = await pool.fetchval(
        "UPDATE users SET disabled=$3 WHERE id=$1 AND tenant_id=$2 AND role<>'admin' AND id<>$4 RETURNING id",
        user_id, user.tenant_id, body.disabled, user.user_id,
    )
    if changed is None:
        raise HTTPException(400, "未找到可修改的学习账号；管理员账号不可在此停用")
    await audit(pool, user, "admin.user_status", f"{user_id}:{'disabled' if body.disabled else 'enabled'}")
    return body


@router.get("/announcements", response_model=AnnouncementPage)
async def get_announcements(
    page: int = Query(default=1, ge=1, le=100000), state: Literal["", "draft", "published", "withdrawn"] = "",
    user: CurrentUser = Depends(require_roles("admin")),
    pool: asyncpg.Pool = Depends(database),
) -> AnnouncementPage:
    return await list_announcements(pool, user, page, state)


@router.post("/announcements", response_model=ManagedAnnouncement, status_code=201)
async def create_announcement(
    body: AnnouncementInput, user: CurrentUser = Depends(require_roles("admin")),
    pool: asyncpg.Pool = Depends(database),
) -> ManagedAnnouncement:
    saved = await save_announcement(pool, user, body)
    await audit(pool, user, "admin.announcement_create", str(saved.announcement_id))
    return saved


@router.put("/announcements/{announcement_id}", response_model=ManagedAnnouncement)
async def edit_announcement(
    announcement_id: int, body: AnnouncementInput, user: CurrentUser = Depends(require_roles("admin")),
    pool: asyncpg.Pool = Depends(database),
) -> ManagedAnnouncement:
    saved = await save_announcement(pool, user, body, announcement_id)
    await audit(pool, user, "admin.announcement_edit", str(announcement_id))
    return saved


@router.post("/announcements/{announcement_id}/state", response_model=ManagedAnnouncement)
async def announcement_state(
    announcement_id: int, body: AnnouncementAction, user: CurrentUser = Depends(require_roles("admin")),
    pool: asyncpg.Pool = Depends(database),
) -> ManagedAnnouncement:
    saved = await change_announcement(pool, user, announcement_id, body)
    await audit(pool, user, f"admin.announcement_{body.action}", str(announcement_id))
    return saved


async def audit(pool: asyncpg.Pool, user: CurrentUser, event: str, target: str) -> None:
    await AuditLog(pg_pool=pool).record(AuditEvent(
        event_type=event, user_id=user.user_id, tenant_id=user.tenant_id, status="ok", object_id=target, object_type="management",
    ))
