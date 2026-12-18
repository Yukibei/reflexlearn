from collections.abc import Callable

import pytest

from reflexlearn.learning.library.catalog import CATALOG
from reflexlearn.learning.recommendation.models import CatalogDocument, RecommendationContext
from reflexlearn.learning.recommendation.ranking import rank_resources
from reflexlearn.learning.recommendation.recall import keyword_recall
from reflexlearn.learning.resource_discovery import (
    DiscoverResourceRequest, ResourceDiscoveryResult, build_resource_discovery,
)


@pytest.fixture
def catalog_discovery() -> Callable[[DiscoverResourceRequest], ResourceDiscoveryResult]:
    def build(request: DiscoverResourceRequest) -> ResourceDiscoveryResult:
        documents = [CatalogDocument(resource=item, version=1) for item in CATALOG]
        context = RecommendationContext(goal=request.goal, weak_points=request.weak_points)
        ranked = rank_resources(documents, context, {"keyword": keyword_recall(documents, context)})
        return build_resource_discovery(request, ranked)

    return build
