from .models import (
    CatalogDocument, RankedResource, RecallHit, RecommendationContext, RecommendationEvidence, RouteName,
)
from .recall import terms
from reflexlearn.rag.ranking.fusion import rrf_fuse
from reflexlearn.learning.dossier.models import LearningPreferences
from reflexlearn.learning.library.sources import SOURCE_NAMES, language_code


LEVELS = {"入门": 0, "基础": 1, "进阶": 2, "深入": 3}
FORMATS = {"external_video": "video", "official_doc": "doc", "blog": "reading", "oer": "doc"}


def rank_resources(
    documents: list[CatalogDocument], context: RecommendationContext, routes: dict[RouteName, list[RecallHit]],
) -> list[RankedResource]:
    fused = rrf_fuse([[hit.resource_id for hit in hits] for hits in routes.values()])
    by_id = {document.resource.resource_id: document.resource for document in documents}
    result: list[RankedResource] = []
    for resource_id, score in fused.items():
        item = by_id.get(resource_id)
        if item is None:
            continue
        evidence = RecommendationEvidence(rrf_score=score,
                                          profile_version=context.dossier.version if context.dossier else 0)
        for route, hits in routes.items():
            hit = next((hit for hit in hits if hit.resource_id == resource_id), None)
            if hit:
                evidence.routes.append(route)
                evidence.matched_terms.extend(hit.evidence)
        factor = 1.0
        if context.dossier:
            related = [axis.level for axis in context.dossier.knowledge if axis.level is not None
                       and set(terms(axis.concept)) & set(terms(item.title + " " + " ".join(item.tags)))]
            if related and item.level in LEVELS:
                target = min(3, round(sum(related) / len(related)))
                distance = LEVELS[item.level] - target
                if distance > 1:
                    factor *= .65
                    evidence.adjustments.append("难度高于相关知识自评，顺序后移")
                elif abs(distance) <= 1:
                    factor *= 1.12
                    evidence.adjustments.append("适用阶段接近相关知识自评")
            preferences = context.dossier.preferences
            if (FORMATS.get(item.type, item.type) in preferences.formats):
                factor *= 1.12
                evidence.adjustments.append("符合已确认的资料形式偏好")
            if preferences.weekly_minutes and item.estimated_minutes:
                if item.estimated_minutes > preferences.weekly_minutes:
                    factor *= .85
                    evidence.adjustments.append("预计用时超出每周预算，建议分次学习")
                else:
                    evidence.adjustments.append("预计用时在每周预算内")
        preferences = context.dossier.preferences if context.dossier else LearningPreferences()
        preferred_language = preferences.language or "zh"
        if preferred_language != "any" and language_code(item.language) == preferred_language:
            factor *= 1.10
            language = "中文" if preferred_language == "zh" else "英文"
            origin = "资料语言偏好" if preferences.language else "默认资料语言规则"
            evidence.adjustments.append(f"符合{origin}：{language}优先")
        if item.type in {"external_video", "oer"} and item.source_key in preferences.preferred_sources:
            factor *= 1.06
            evidence.adjustments.append(f"来自偏好平台：{SOURCE_NAMES[item.source_key]}")
        signals = [signal for signal in context.signals if signal.catalog_id == resource_id
                   or (bool(item.href) and signal.href == item.href)]
        if any(signal.state in {"done", "reviewed"} for signal in signals):
            factor *= .6
            evidence.adjustments.append("已有完成记录，优先展示其他资料")
        elif signals:
            factor *= .9
            evidence.adjustments.append("已保存，可继续学习")
        evidence.matched_terms = list(dict.fromkeys(evidence.matched_terms))[:8]
        result.append(RankedResource(resource=item, score=round(score * factor, 8), evidence=evidence))
    return sorted(result, key=lambda hit: (-hit.score, hit.resource.resource_id))


def recommendation_reason(evidence: RecommendationEvidence) -> str:
    reasons: list[str] = []
    if "keyword" in evidence.routes:
        reasons.append("与目标知识点匹配")
    if "semantic" in evidence.routes:
        reasons.append("内容语义相关")
    reasons.extend(term for term in evidence.matched_terms if term.startswith(("同学习单元：", "先修学习单元：")))
    if "live" in evidence.routes:
        reasons.append("来自本次在线检索")
    return "；".join([*dict.fromkeys(reasons), *evidence.adjustments])
