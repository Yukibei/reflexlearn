import asyncio
import hashlib
import logging
from uuid import NAMESPACE_URL, uuid5

import asyncpg
from qdrant_client import models

from reflexlearn.common.config import get_settings
from reflexlearn.common.db import get_qdrant
from reflexlearn.common.embedding import embed_documents
from reflexlearn.learning.library.models import LibraryEntry
from reflexlearn.rag.model_infer import run_model

from ..context import catalog_documents
from ..models import CatalogDocument, IndexReport, RecommendationModel


logger = logging.getLogger(__name__)


class IndexPayload(RecommendationModel):
    tenant_id: str
    resource_id: str
    fingerprint: str
    embedding_model: str


def point_id(tenant_id: str, resource_id: str) -> str:
    return str(uuid5(NAMESPACE_URL, f"reflexlearn:catalog:{tenant_id}:{resource_id}"))


def document_text(document: CatalogDocument) -> str:
    item = document.resource
    return "\n".join([item.title, " ".join(item.tags), item.summary, item.level,
                      document.content[:4000]])


def fingerprint(document: CatalogDocument) -> str:
    raw = f"{document.version}\n{document_text(document)}\n{' '.join(document.unit_ids)}"
    return hashlib.sha256(raw.encode()).hexdigest()


async def sync_resource(pool: asyncpg.Pool, tenant_id: str, resource_id: str) -> IndexReport:
    settings = get_settings()
    if not settings.enable_rag:
        return IndexReport(status="disabled", message="语义检索未启用，关键词和知识关联仍可使用")
    try:
        qdrant = get_qdrant()
        row = await pool.fetchrow(
            "SELECT metadata::text,version,content,unit_ids,state FROM available_library_catalog "
            "WHERE tenant_id=$1 AND resource_id=$2", tenant_id, resource_id,
        )
        exists = await asyncio.wait_for(qdrant.collection_exists(settings.resource_collection), settings.qdrant_timeout_s)
        if row is None or row["state"] != "published":
            if exists:
                await qdrant.delete(settings.resource_collection,
                                    models.PointIdsList(points=[point_id(tenant_id, resource_id)]), wait=True)
            return IndexReport(status="removed", message="该资源不参与公共资源召回")
        document = CatalogDocument(resource=LibraryEntry.model_validate_json(row["metadata"]),
                                   version=row["version"], content=row["content"], unit_ids=row["unit_ids"])
        vectors = await asyncio.wait_for(run_model(embed_documents, [document_text(document)]), 30)
        if not exists:
            try:
                await qdrant.create_collection(settings.resource_collection,
                                               vectors_config=models.VectorParams(size=len(vectors[0]), distance=models.Distance.COSINE))
            except Exception:
                if not await qdrant.collection_exists(settings.resource_collection):
                    raise
        payload = IndexPayload(tenant_id=tenant_id, resource_id=resource_id,
                               fingerprint=fingerprint(document), embedding_model=settings.embedding_model)
        await qdrant.upsert(settings.resource_collection, points=[models.PointStruct(
            id=point_id(tenant_id, resource_id), vector=vectors[0], payload=payload.model_dump(),
        )], wait=True)
        return IndexReport(status="ready", indexed=1, message=f"发布版本 {document.version} 已写入语义索引")
    except Exception:
        logger.warning("公共资源语义索引待同步 resource=%s", resource_id, exc_info=True)
        return IndexReport(status="pending", message="语义索引暂不可用，可稍后重新同步；发布状态不变")


async def rebuild_catalog(pool: asyncpg.Pool, tenant_id: str) -> IndexReport:
    published = await catalog_documents(pool, tenant_id)
    removed = await pool.fetch(
        "SELECT c.resource_id FROM library_catalog c WHERE c.tenant_id=$1 AND (c.state<>'published' OR "
        "NOT EXISTS (SELECT 1 FROM available_library_catalog a WHERE a.tenant_id=c.tenant_id AND a.resource_id=c.resource_id))", tenant_id,
    )
    reports = [await sync_resource(pool, tenant_id, item.resource.resource_id) for item in published]
    reports += [await sync_resource(pool, tenant_id, row["resource_id"]) for row in removed]
    pending = sum(report.status == "pending" for report in reports)
    disabled = any(report.status == "disabled" for report in reports)
    return IndexReport(status="disabled" if disabled else "pending" if pending else "ready",
                       indexed=sum(report.indexed for report in reports),
                       message=f"{len(published)} 份发布资源，{pending} 项待同步")
