from __future__ import annotations

import logging
from collections.abc import AsyncIterator

import asyncpg
from fastapi import APIRouter, Depends, HTTPException

from reflexlearn.api.deps import get_current_user
from reflexlearn.api.service_deps import safe_pg_pool
from reflexlearn.common.auth import CurrentUser
from reflexlearn.learning.knowledge.answers import answer_document
from reflexlearn.learning.knowledge.models import (
    DocumentAnswer, DocumentDetail, DocumentEdit, DocumentNote, DocumentOverview, DocumentQuestion,
)
from reflexlearn.learning.knowledge.repository import (
    edit_document, get_document, list_documents, save_as_resource, save_note,
)
from reflexlearn.learning.library.models import ResourceNoteResult, ResourceSaved


router = APIRouter(prefix="/knowledge/documents")
logger = logging.getLogger(__name__)


async def require_pool() -> AsyncIterator[asyncpg.Pool]:
    try:
        pool = await safe_pg_pool()
        if pool is None:
            raise HTTPException(503, "知识库暂时无法连接，请稍后重试")
        yield pool
    except (asyncpg.PostgresError, OSError, TimeoutError) as cause:
        logger.exception("knowledge workspace storage unavailable")
        raise HTTPException(503, "资料暂时无法读取或保存，请稍后重试") from cause


async def owned_document(
    doc_id: str, user: CurrentUser = Depends(get_current_user), pool: asyncpg.Pool = Depends(require_pool),
) -> DocumentDetail:
    doc = await get_document(pool, user, doc_id)
    if doc is None:
        raise HTTPException(404, "资料不存在或不属于当前账户")
    return doc


@router.get("")
async def overview(
    user: CurrentUser = Depends(get_current_user), pool: asyncpg.Pool = Depends(require_pool),
) -> DocumentOverview:
    return await list_documents(pool, user)


@router.get("/{doc_id}")
async def detail(doc: DocumentDetail = Depends(owned_document)) -> DocumentDetail:
    return doc


@router.patch("/{doc_id}")
async def edit(
    value: DocumentEdit, doc: DocumentDetail = Depends(owned_document),
    user: CurrentUser = Depends(get_current_user), pool: asyncpg.Pool = Depends(require_pool),
) -> DocumentDetail:
    await edit_document(pool, user, doc.doc_id, value)
    updated = await get_document(pool, user, doc.doc_id)
    if updated is None:
        raise HTTPException(404, "资料不存在")
    return updated


@router.put("/{doc_id}/note")
async def note(
    value: DocumentNote, doc: DocumentDetail = Depends(owned_document),
    user: CurrentUser = Depends(get_current_user), pool: asyncpg.Pool = Depends(require_pool),
) -> ResourceNoteResult:
    if not await save_note(pool, user, doc.doc_id, value.note):
        raise HTTPException(404, "资料不存在")
    return ResourceNoteResult()


@router.post("/{doc_id}/resource")
async def resource(
    doc: DocumentDetail = Depends(owned_document), user: CurrentUser = Depends(get_current_user),
    pool: asyncpg.Pool = Depends(require_pool),
) -> ResourceSaved:
    if not doc.sections:
        raise HTTPException(409, "资料尚无可读正文，请先完成上传解析")
    return await save_as_resource(pool, user, doc)


@router.post("/{doc_id}/ask")
async def ask(value: DocumentQuestion, doc: DocumentDetail = Depends(owned_document)) -> DocumentAnswer:
    if not doc.sections:
        raise HTTPException(409, "资料尚无可读正文")
    try:
        return await answer_document(doc, value)
    except ValueError as cause:
        raise HTTPException(422, str(cause)) from cause
    except Exception as cause:
        logger.exception("document question failed: %s", doc.doc_id)
        raise HTTPException(503, "导师暂时没有返回回答，资料和笔记已保留，请稍后重试") from cause
