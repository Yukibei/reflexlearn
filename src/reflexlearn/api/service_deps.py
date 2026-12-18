from __future__ import annotations

import logging
from collections.abc import AsyncIterator

import asyncpg
from fastapi import HTTPException, Response

from reflexlearn.common import db

logger = logging.getLogger(__name__)


def safe_qdrant():
    try:
        return db.get_qdrant()
    except Exception as exc:
        logger.info("qdrant unavailable: %s", exc)
        return None


async def safe_pg_pool():
    try:
        return await db.get_pg_pool()
    except Exception as exc:
        logger.info("pg unavailable: %s", exc)
        return None


async def require_pg_pool(response: Response) -> AsyncIterator[asyncpg.Pool]:
    response.headers["Cache-Control"] = "no-store"
    pool = await safe_pg_pool()
    if pool is None:
        raise HTTPException(503, "数据服务暂时不可用")
    try:
        yield pool
    except asyncpg.PostgresError:
        logger.exception("数据库操作失败")
        raise HTTPException(503, "数据未能读取或保存，请稍后重试") from None


async def safe_redis():
    try:
        return await db.get_redis()
    except Exception as exc:
        logger.info("redis unavailable: %s", exc)
        return None


def safe_neo4j():
    try:
        return db.get_neo4j()
    except Exception as exc:
        logger.info("neo4j unavailable: %s", exc)
        return None
