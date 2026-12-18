import re

from reflexlearn.learning.library.curriculum.models import LearningUnit

from .models import CatalogDocument, RecallHit, RecommendationContext


def terms(text: str) -> list[str]:
    parts = re.findall(r"[a-z0-9][a-z0-9_+#.-]*|[\u4e00-\u9fff]+", text.casefold())
    tokens: list[str] = []
    for part in parts:
        if re.fullmatch(r"[\u4e00-\u9fff]+", part):
            tokens.extend(part[i:i + 2] for i in range(len(part) - 1))
        elif part not in {"the", "and", "for", "with", "from", "to", "of"}:
            tokens.append(part)
    ignored = {"学习", "入门", "掌握", "理解", "教程", "基础", "如何", "什么", "a", "an", "i", "how", "what"}
    return [token for token in dict.fromkeys(tokens) if token not in ignored][:100]


def matches_online_topic(text: str, query: str) -> bool:
    tokens = terms(query)
    anchors = [token for token in tokens if token.isascii() and token[0].isalpha()]
    concepts = [token for token in tokens if not token.isascii()]
    candidate = set(terms(text))
    return bool(tokens) and all(anchor in candidate for anchor in anchors) and (
        not concepts or bool(candidate.intersection(concepts))
    )


def query_text(context: RecommendationContext) -> str:
    axes = context.dossier.knowledge if context.dossier else []
    weak = [axis.concept for axis in axes if axis.level is not None and axis.level <= 1]
    return " ".join([*context.knowledge_points, context.concept, context.goal, *context.weak_points, *weak,
                     *context.confirmed_difficulties])[:1600]


def keyword_recall(documents: list[CatalogDocument], context: RecommendationContext) -> list[RecallHit]:
    tokens = terms(query_text(context))
    hits: list[RecallHit] = []
    for document in documents:
        item = document.resource
        title = item.title.casefold()
        tags = " ".join(item.tags).casefold()
        summary = item.summary.casefold()
        matched = [term for term in tokens if term in f"{title} {tags} {summary}"]
        if matched:
            score = sum(3 * (term in title) + 2 * (term in tags) + (term in summary) for term in matched)
            hits.append(RecallHit(resource_id=item.resource_id, score=score, evidence=matched[:8]))
    return sorted(hits, key=lambda hit: (-hit.score, hit.resource_id))[:60]


def knowledge_recall(
    documents: list[CatalogDocument], context: RecommendationContext, units: list[LearningUnit],
) -> list[RecallHit]:
    focus = " ".join([context.concept, *context.knowledge_points, *context.weak_points]).strip() or context.goal
    tokens = terms(focus)
    direct = [unit for unit in units if any(
        token in " ".join([unit.title, unit.summary, *unit.outcomes]).casefold() for token in tokens
    )]
    weak = [axis for axis in context.dossier.knowledge if axis.level is not None and axis.level <= 1] if context.dossier else []
    prerequisites = {key for unit in direct for key in unit.prerequisites}
    relations = [(unit, "同学习单元", 2.0) for unit in direct]
    relations += [(unit, "先修学习单元", 1.0) for unit in units if unit.unit_id in prerequisites and any(
        set(terms(axis.concept)) & set(terms(unit.title + " " + unit.summary)) for axis in weak
    )]
    hits: list[RecallHit] = []
    for document in documents:
        matches = [(unit, label, score) for unit, label, score in relations if unit.unit_id in document.unit_ids]
        if matches:
            hits.append(RecallHit(resource_id=document.resource.resource_id,
                                  score=sum(score for _, _, score in matches),
                                  evidence=[f"{label}：{unit.title}" for unit, label, _ in matches][:4]))
    return sorted(hits, key=lambda hit: (-hit.score, hit.resource_id))[:60]
