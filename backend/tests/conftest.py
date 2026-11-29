import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from fastapi.testclient import TestClient
from backend.app.db import Base, get_db
from backend.app.main import app, hits
from backend.app.models import User
from backend.app.security import hasher


@pytest.fixture
def database():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    with factory() as db:
        yield db
    engine.dispose()


@pytest.fixture
def client(database, monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)
    for key in (
        "OPENAI_API_KEY",
        "GOOGLE_SAFE_BROWSING_API_KEY",
        "VIRUSTOTAL_API_KEY",
        "URLHAUS_AUTH_KEY",
        "SMTP_HOST",
    ):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv("APP_ENV", "development")
    hits.clear()
    app.dependency_overrides[get_db] = lambda: database
    with TestClient(app, headers={"Origin": "http://localhost:3000"}) as client:
        yield client
    app.dependency_overrides.clear()
    hits.clear()


@pytest.fixture
def user(database):
    row = User(
        email="person@example.com",
        name="Test User",
        password_hash=hasher.hash("correct-password-123"),
        verified=True,
    )
    database.add(row)
    database.commit()
    return row


@pytest.fixture
def signed_in(client, user):
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"email": user.email, "password": "correct-password-123"},
        ).status_code
        == 200
    )
    return client
