import asyncpg
from fastapi import APIRouter, Depends, Query

from reflexlearn.api.deps import get_current_user
from reflexlearn.api.service_deps import require_pg_pool
from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.library.acquisition.sites.models import SiteKey, TutorialPage
from reflexlearn.learning.library.acquisition.tutorials import tutorial_page

router = APIRouter()


@router.get("/tutorials")
async def tutorials(source: SiteKey | None = None, course: str = Query(default="", max_length=120),
                    q: str = Query(default="", max_length=120), page: int = Query(default=1, ge=1),
                    user: CurrentUser = Depends(get_current_user),
                    pool: asyncpg.Pool = Depends(require_pg_pool)) -> TutorialPage:
    return await tutorial_page(pool, user.tenant_id, source, course, q.strip(), page)
