from reflexlearn.learning.resource_discovery import (
    DiscoverResourceRequest,
)


def test_resource_discovery_returns_matching_catalog_sources(catalog_discovery):
    result = catalog_discovery(
        DiscoverResourceRequest(
            goal="掌握线性回归与梯度下降",
            weak_points=["损失函数", "梯度方向"],
            kinds=["external_video", "official_doc", "oer"],
            limit=6,
        )
    )

    assert result.items
    assert result.query.goal == "掌握线性回归与梯度下降"
    assert result.query.weak_points == ["损失函数", "梯度方向"]
    assert all(item.discovery_source == "catalog" and item.catalog_id for item in result.items)
    assert all(item.href.startswith("https://") and "/search" not in item.href for item in result.items)
    assert all(item.source_policy == "embed_or_redirect_only" for item in result.items)


def test_resource_discovery_limit_and_unrestricted_filters(catalog_discovery):
    result = catalog_discovery(
        DiscoverResourceRequest(
            goal="Python 数据分析入门",
            weak_points=[],
            kinds=[], sources=[],
            limit=2,
        )
    )

    assert len(result.items) == 2
    assert result.query.kinds == [] and result.query.sources == []
    assert all(item.discovery_source == "catalog" for item in result.items)
