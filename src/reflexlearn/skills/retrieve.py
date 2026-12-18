"""检索真实知识片段；缺失依据明确返回空结果，不构造引用。"""
from __future__ import annotations

import logging
import time

from pydantic import BaseModel

from reflexlearn.common.config import get_settings
from reflexlearn.skills.base import SkillContext, SkillResult

logger = logging.getLogger(__name__)


class RetrievedChunk(BaseModel):
    chunk_id: str
    content: str
    source: str
    relevance_score: float


class RetrieveSkill:
    name = "retrieve"
    max_calls_per_task = 6
    cache_ttl = 300

    async def run(self, inp: dict, ctx: SkillContext) -> SkillResult:
        start = time.perf_counter()
        query = (inp.get("query") or "").strip()
        settings = get_settings()
        if not settings.enable_rag or not query:
            return SkillResult(ok=False, data={"chunks": []}, error_type="retrieval_disabled_or_empty")
        try:
            from reflexlearn.rag.service import RAGService

            result = await RAGService(settings=settings).retrieve(
                query, acl=ctx.acl or {}, query_type=inp.get("query_type") or "default",
                top_k=settings.retrieve_top_k,
            )
            chunks = [RetrievedChunk(
                chunk_id=item.chunk_id, content=item.content, source=item.source,
                relevance_score=item.relevance_score,
            ) for item in result.chunks]
            return SkillResult(
                ok=bool(chunks), data={"chunks": [chunk.model_dump() for chunk in chunks],
                                      "routes_used": result.routes_used},
                error_type=None if chunks else "no_retrieval_evidence",
                duration_ms=int((time.perf_counter() - start) * 1000),
            )
        except Exception:
            logger.warning("知识检索失败，返回空依据", exc_info=True)
            return SkillResult(ok=False, data={"chunks": []}, error_type="retrieval_unavailable",
                               duration_ms=int((time.perf_counter() - start) * 1000))
