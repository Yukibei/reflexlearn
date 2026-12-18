from fastapi.testclient import TestClient

from reflexlearn.api.app import create_app
from reflexlearn.api.deps import get_current_user
from reflexlearn.common.auth import CurrentUser


def test_today_requires_authenticated_user():
    app = create_app()
    client = TestClient(app)

    response = client.get("/api/today")

    assert response.status_code in {401, 403}


def test_today_returns_unavailable_instead_of_synthetic_summary_when_database_is_down(monkeypatch):
    app = create_app()

    async def fake_user():
        return CurrentUser(user_id="student-a", tenant_id="demo", role="student")

    async def no_pg():
        return None

    app.dependency_overrides[get_current_user] = fake_user
    monkeypatch.setattr("reflexlearn.api.service_deps.safe_pg_pool", no_pg)
    client = TestClient(app)

    response = client.get("/api/today")

    assert response.status_code == 503
    data = response.json()
    assert data["detail"] == "today_data_unavailable"
