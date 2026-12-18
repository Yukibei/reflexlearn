"""学习路径节点操作 API：标完成 / 插入错题补救节点。"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from fastapi.responses import StreamingResponse
from uuid import uuid4
from pydantic import BaseModel, Field

from reflexlearn.api.deps import get_current_user
from reflexlearn.api.service_deps import safe_pg_pool
from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.nodes.models import MaterialInput, MaterialSaved, NodeCompletionInput, NodeOutlineInput
from reflexlearn.learning.nodes.materials import save_material
from reflexlearn.learning.path_ops import (
    PathOwnershipError,
    insert_remedial_item,
    pin_resource_to_item,
    update_item_status,
    _owned_path_id,
)

router = APIRouter()


class GeneratePathRequest(BaseModel):
    space_id: int = Field(ge=1)
    message: str = Field(default="请根据当前目标和画像安排学习路径。", min_length=1, max_length=3000)
    session_id: str = Field(default="", max_length=100)


@router.post("/plan/generate")
async def generate_path(req: GeneratePathRequest, user: CurrentUser = Depends(get_current_user)):
    from reflexlearn.learning.dossier.repository import load_dossier
    from reflexlearn.learning.coaching.persistence import load_memories
    from reflexlearn.api.routes.learner.planning import path_stream

    pool = await safe_pg_pool()
    if pool is None:
        raise HTTPException(503, "数据库暂时不可用，请稍后再安排路线")
    dossier = await load_dossier(pool, user, req.space_id)
    memories = await load_memories(pool, user, req.space_id)
    return StreamingResponse(
        path_stream(pool, user, dossier, memories, req.message, req.session_id or uuid4().hex),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"},
    )


class InsertRemedialRequest(BaseModel):
    after_item_id: int = Field(ge=1)
    concept: str = Field(min_length=1, max_length=80)
    objective: str = Field(default="", max_length=300)
    rationale: str = Field(default="", max_length=300)


class PinResourceRequest(BaseModel):
    resource_id: str = Field(default="", max_length=64)  # 空=解绑


@router.patch("/plan/items/{item_id}/status")
async def patch_plan_item_status(
    item_id: int,
    req: NodeCompletionInput,
    user: CurrentUser = Depends(get_current_user),
):
    pg_pool = await safe_pg_pool()
    try:
        return await update_item_status(
            item_id,
            req.status,
            note=req.note,
            resource_ids=req.resource_ids,
            user_id=user.user_id,
            tenant_id=user.tenant_id,
            pg_pool=pg_pool,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except PathOwnershipError:
        return JSONResponse(status_code=403, content={"error": "path_item_forbidden"})
    except LookupError:
        return JSONResponse(status_code=404, content={"error": "path_item_not_found"})


@router.put("/plan/items/{item_id}/resource")
async def put_plan_item_resource(
    item_id: int,
    req: PinResourceRequest,
    user: CurrentUser = Depends(get_current_user),
):
    """把候选资源显式绑定到该节点（resource_id 为空则解绑）。"""
    pg_pool = await safe_pg_pool()
    try:
        return await pin_resource_to_item(
            item_id,
            req.resource_id,
            user_id=user.user_id,
            tenant_id=user.tenant_id,
            pg_pool=pg_pool,
        )
    except PathOwnershipError as exc:
        reason = "resource_forbidden" if str(exc) == "resource_forbidden" else "path_item_forbidden"
        return JSONResponse(status_code=403, content={"error": reason})
    except LookupError:
        return JSONResponse(status_code=404, content={"error": "path_item_not_found"})


@router.post("/plan/items/insert")
async def post_plan_item_insert(
    req: InsertRemedialRequest,
    user: CurrentUser = Depends(get_current_user),
):
    pg_pool = await safe_pg_pool()
    try:
        return await insert_remedial_item(
            req.after_item_id,
            concept=req.concept,
            objective=req.objective or f"补救「{req.concept}」相关薄弱点",
            rationale=req.rationale or "来自错题复盘：先补上这一步再继续推进。",
            user_id=user.user_id,
            tenant_id=user.tenant_id,
            pg_pool=pg_pool,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except PathOwnershipError:
        return JSONResponse(status_code=403, content={"error": "path_item_forbidden"})
    except LookupError:
        return JSONResponse(status_code=404, content={"error": "path_item_not_found"})


@router.post("/plan/items/{item_id}/materials", response_model=MaterialSaved)
async def post_node_material(
    item_id: int, req: MaterialInput, user: CurrentUser = Depends(get_current_user),
) -> MaterialSaved:
    pool = await safe_pg_pool()
    if pool is None:
        raise HTTPException(status_code=503, detail="资料未保存：数据库暂时不可用")
    try:
        return await save_material(pool, item_id, req, user_id=user.user_id, tenant_id=user.tenant_id)
    except (PathOwnershipError, PermissionError) as exc:
        raise HTTPException(status_code=403, detail="没有操作此节点或资料的权限") from exc
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="学习节点不存在") from exc


@router.patch("/plan/items/{item_id}/learning")
async def patch_node_outline(
    item_id: int, req: NodeOutlineInput, user: CurrentUser = Depends(get_current_user),
) -> None:
    pool = await safe_pg_pool()
    if pool is None:
        raise HTTPException(status_code=503, detail="节点内容未保存：数据库暂时不可用")
    try:
        async with pool.acquire(timeout=5) as conn, conn.transaction():
            await _owned_path_id(conn, item_id, user_id=user.user_id, tenant_id=user.tenant_id)
            await conn.execute(
                "UPDATE path_items SET knowledge_points=$2, objective=$3 WHERE id=$1",
                item_id, req.knowledge_points, req.objective,
            )
    except PathOwnershipError as exc:
        raise HTTPException(status_code=403, detail="没有操作此节点的权限") from exc
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="学习节点不存在") from exc
