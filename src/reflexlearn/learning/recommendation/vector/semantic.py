import asyncio
import logging

from qdrant_client import models

from reflexlearn.common.config import get_settings
from reflexlearn.common.db import get_qdrant
from reflexlearn.common.embedding import embed_query
from reflexlearn.rag.model_infer import run_model

from ..models import CatalogDocument, RecallHit, RecallTrace
from .indexing import IndexPayload, fingerprint, point_id


logger = logging.getLogger(__name__)


async def semantic_recall(
    documents: list[CatalogDocument], tenant_id: str, query: str,
) -> tuple[list[RecallHit], RecallTrace]:
    settings = get_settings()
    if not settings.enable_rag:
        return [], RecallTrace(route="semantic", status="disabled")
    if not documents or not query.strip():
        return [], RecallTrace(route="semantic", status="empty")
    try:
        qdrant = get_qdrant()
        if not await asyncio.wait_for(qdrant.collection_exists(settings.resource_collection), settings.qdrant_timeout_s):
            return [], RecallTrace(route="semantic", status="not_indexed")
        # 索引只作候选：以数据库当前发布快照和内容指纹排除下架、旧版及其他模型的向量。
        records = await asyncio.wait_for(qdrant.retrieve(
            settings.resource_collection, ids=[point_id(tenant_id, item.resource.resource_id) for item in documents],
            with_payload=True, with_vectors=False,
        ), settings.rag_route_timeout_s)
        expected = {item.resource.resource_id: fingerprint(item) for item in documents}
        fresh: list[str] = []
        for record in records:
            payload = IndexPayload.model_validate(record.payload)
            if payload.tenant_id == tenant_id and payload.embedding_model == settings.embedding_model and expected.get(payload.resource_id) == payload.fingerprint:
                fresh.append(payload.resource_id)
        if not fresh:
            return [], RecallTrace(route="semantic", status="not_indexed")
        vector = await asyncio.wait_for(run_model(embed_query, query), settings.rag_route_timeout_s)
        response = await asyncio.wait_for(qdrant.query_points(
            settings.resource_collection, query=vector, limit=60, with_payload=True,
            query_filter=models.Filter(must=[
                models.FieldCondition(key="tenant_id", match=models.MatchValue(value=tenant_id)),
                models.FieldCondition(key="resource_id", match=models.MatchAny(any=fresh)),
                models.FieldCondition(key="embedding_model", match=models.MatchValue(value=settings.embedding_model)),
            ]), score_threshold=.35,
        ), settings.rag_route_timeout_s)
        hits: list[RecallHit] = []
        for point in response.points:
            payload = IndexPayload.model_validate(point.payload)
            if payload.tenant_id == tenant_id and expected.get(payload.resource_id) == payload.fingerprint:
                hits.append(RecallHit(resource_id=payload.resource_id, score=point.score,
                                      evidence=["发布资源的标题、简介与正文语义相关"]))
        status = "partial" if len(fresh) < len(documents) else "used" if hits else "empty"
        return hits, RecallTrace(route="semantic", status=status, count=len(hits))
    except Exception:
        logger.warning("公共资源语义召回不可用", exc_info=True)
        return [], RecallTrace(route="semantic", status="unavailable")
