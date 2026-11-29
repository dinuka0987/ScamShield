from pathlib import Path
from urllib.parse import unquote
from sqlalchemy import select
from backend.app.models import User, Token, Session, Scan, Content, Report, Audit
from backend.app.main import hits
from backend.app.seed import seed


def test_health_and_openapi(client):
    assert client.get("/api/v1/health").json()["database"] == "connected"
    paths = client.get("/openapi.json").json()["paths"]
    assert "/api/v1/scans/image" in paths


def test_origin_and_rate_limits(client):
    assert (
        client.post(
            "/api/v1/scans/message",
            headers={"Origin": "https://evil.example"},
            json={"text": "hello"},
        ).status_code
        == 403
    )
    for _ in range(30):
        assert (
            client.post("/api/v1/scans/message", json={"text": "hello"}).status_code
            == 200
        )
    assert (
        client.post("/api/v1/scans/message", json={"text": "hello"}).status_code == 429
    )


def test_anonymous_scan_is_not_persisted(client, database):
    response = client.post(
        "/api/v1/scans/url", json={"url": "https://paypal-login.evil.example/verify"}
    )
    assert response.status_code == 200
    data = response.json()
    assert all(
        p["status"] == "not_checked" and p["detections"] is None
        for p in data["providers"]
    )
    assert data["ai"]["status"] == "not_checked"
    assert database.scalars(select(Scan)).all() == []
    assert (
        client.post(
            "/api/v1/scans/url", json={"url": "https://example.com", "save": True}
        ).status_code
        == 401
    )


def test_invalid_scans_do_not_return_low_verdict(client):
    for body in (
        {"text": ""},
        {"text": "x" * 20001},
        {"text": "hello", "unexpected": True},
    ):
        assert client.post("/api/v1/scans/message", json=body).status_code == 422
    assert (
        client.post("/api/v1/scans/url", json={"url": "http://127.0.0.1"}).status_code
        == 422
    )


def test_registration_verification_and_login(client, database):
    payload = {
        "name": "New User",
        "email": "new@example.com",
        "password": "new-password-long-123",
    }
    assert client.post("/api/v1/auth/register", json=payload).status_code == 201
    user = database.scalar(select(User).where(User.email == payload["email"]))
    assert user.password_hash.startswith("$argon2") and not user.verified
    assert (
        client.post(
            "/api/v1/auth/login", json={k: payload[k] for k in ("email", "password")}
        ).status_code
        == 403
    )
    mail = next(Path("backend/outbox").glob("*.txt")).read_text()
    token = mail.split("#token=")[1].splitlines()[0]
    assert database.scalar(select(Token)).token_hash != token
    assert (
        client.post("/api/v1/auth/verify-email", json={"token": token}).status_code
        == 200
    )
    assert (
        client.post("/api/v1/auth/verify-email", json={"token": token}).status_code
        == 400
    )
    response = client.post(
        "/api/v1/auth/login", json={k: payload[k] for k in ("email", "password")}
    )
    assert response.status_code == 200
    assert "httponly" in response.headers["set-cookie"].lower()
    assert client.get("/api/v1/auth/me").status_code == 200
    assert client.post("/api/v1/auth/logout").status_code == 200
    assert client.get("/api/v1/auth/me").status_code == 401


def test_history_ownership_and_deletion(signed_in, database, user):
    result = signed_in.post(
        "/api/v1/scans/message", json={"text": "Send your OTP now", "save": True}
    ).json()
    own = result["id"]
    other = User(
        email="other@example.com",
        name="Other",
        password_hash=user.password_hash,
        verified=True,
    )
    database.add(other)
    database.flush()
    scan = Scan(user_id=other.id, kind="message", result=result)
    database.add(scan)
    database.commit()
    assert signed_in.get("/api/v1/scans/history").json()["total"] == 1
    assert signed_in.get("/api/v1/scans/history/" + scan.id).status_code == 404
    assert signed_in.delete("/api/v1/scans/history/" + scan.id).status_code == 404
    assert signed_in.get("/api/v1/scans/history/" + own).status_code == 200
    assert signed_in.delete("/api/v1/scans/history/" + own).status_code == 200
    assert signed_in.get("/api/v1/scans/history").json()["total"] == 0
    assert database.get(Scan, scan.id) is not None


def test_report_moderation_privacy_and_backend_roles(signed_in, database, user):
    payload = {
        "title": "Suspicious message",
        "description": "Private phone 555-1234 and private email person@example.com",
        "kind": "message",
        "category": "phishing",
        "consent": True,
    }
    created = signed_in.post("/api/v1/reports", json=payload)
    assert created.status_code == 201
    identifier = created.json()["id"]
    assert signed_in.get("/api/v1/community/search").json()["total"] == 0
    assert signed_in.get("/api/v1/admin/reports").status_code == 403
    assert (
        signed_in.patch(
            "/api/v1/admin/reports/" + identifier,
            json={"status": "verified", "public_summary": "Reviewed campaign warning"},
        ).status_code
        == 403
    )
    user.role = "admin"
    database.commit()
    assert (
        signed_in.patch(
            "/api/v1/admin/reports/" + identifier,
            json={"status": "verified", "public_summary": "Reviewed campaign warning"},
        ).status_code
        == 200
    )
    result = signed_in.get("/api/v1/community/search").json()
    assert result["total"] == 1
    assert "555-1234" not in str(result) and "person@example.com" not in str(result)
    assert database.scalar(select(Audit)).action == "moderate_report"


def test_password_reset_revokes_sessions(signed_in, database, user):
    assert (
        signed_in.post(
            "/api/v1/auth/forgot-password", json={"email": user.email}
        ).status_code
        == 200
    )
    mail = next(Path("backend/outbox").glob("*.txt")).read_text()
    token = mail.split("#token=")[1].splitlines()[0]
    assert (
        signed_in.post(
            "/api/v1/auth/reset-password",
            json={"token": token, "password": "changed-password-123"},
        ).status_code
        == 200
    )
    assert signed_in.get("/api/v1/auth/me").status_code == 401
    assert (
        signed_in.post(
            "/api/v1/auth/reset-password",
            json={"token": token, "password": "changed-password-123"},
        ).status_code
        == 400
    )


def test_learning_and_scenario_progress(signed_in, database, user):
    seed(database)
    assert signed_in.get("/api/v1/learning/articles").json()["total"] >= 15
    scenarios = signed_in.get("/api/v1/simulator/scenarios").json()["items"]
    assert len(scenarios) >= 13
    assert all(
        "answer" not in row["data"] and "explanation" not in row["data"]
        for row in scenarios
    )
    row = database.get(Content, scenarios[0]["id"])
    result = signed_in.post(
        "/api/v1/simulator/attempts",
        json={"content_id": row.id, "answer": row.data["answer"]},
    )
    assert result.json()["correct"] is True
    signed_in.post(
        "/api/v1/simulator/attempts",
        json={"content_id": row.id, "answer": row.data["answer"]},
    )
    dashboard = signed_in.get("/api/v1/dashboard").json()
    assert dashboard["attempts"] == 1 and dashboard["awareness_accuracy"] == 100
    article = signed_in.get("/api/v1/learning/articles").json()["items"][0]
    assert (
        signed_in.post(
            "/api/v1/learning/bookmarks", json={"content_id": article["id"]}
        ).status_code
        == 200
    )
    assert signed_in.get("/api/v1/learning/bookmarks").json()["total"] == 1
    assert (
        signed_in.delete("/api/v1/learning/bookmarks/" + article["id"]).status_code
        == 200
    )


def test_admin_content_and_settings(signed_in, database, user):
    user.role = "admin"
    database.commit()
    response = signed_in.post(
        "/api/v1/admin/content",
        json={
            "kind": "alert",
            "slug": "example-alert",
            "title": "Example alert",
            "category": "phishing",
            "published": True,
            "data": {
                "body": "Independently verify payment requests",
                "source": "Test-only source",
            },
        },
    )
    assert response.status_code == 201
    assert signed_in.get("/api/v1/alerts").json()["total"] == 1
    assert signed_in.get("/api/v1/admin/analytics").json()["total_users"] == 1
    assert signed_in.get("/api/v1/admin/providers").status_code == 200
    assert (
        signed_in.patch("/api/v1/admin/settings", json={"bad": -1}).status_code == 422
    )
    assert (
        signed_in.delete("/api/v1/admin/content/" + response.json()["id"]).status_code
        == 200
    )
    assert signed_in.get("/api/v1/alerts").json()["total"] == 0


def test_image_validation_and_ocr_unavailable(client, monkeypatch):
    from backend.app.ocr import OCR

    assert (
        client.post(
            "/api/v1/scans/image",
            files={"file": ("fake.png", b"not an image", "image/png")},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/scans/image",
            files={"file": ("evil.svg", b"<svg/>", "image/svg+xml")},
        ).status_code
        == 422
    )

    def unavailable(*args):
        raise RuntimeError("Local OCR is unavailable")

    monkeypatch.setattr(OCR, "extract_text", unavailable)
    assert (
        client.post(
            "/api/v1/scans/image",
            files={"file": ("fake.png", b"anything", "image/png")},
        ).status_code
        == 503
    )


def test_banned_sessions_are_denied(signed_in, database, user):
    user.banned = True
    database.commit()
    assert signed_in.get("/api/v1/dashboard").status_code == 401


def test_lockout(client, user):
    for _ in range(5):
        assert (
            client.post(
                "/api/v1/auth/login",
                json={"email": user.email, "password": "wrong-password-123"},
            ).status_code
            == 401
        )
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"email": user.email, "password": "correct-password-123"},
        ).status_code
        == 429
    )


def test_scan_language_is_english_only(client):
    for language in ("si", "ta"):
        for endpoint, payload in (
            ("url", {"url": "https://example.com"}),
            ("message", {"text": "Check this message"}),
        ):
            response = client.post(
                f"/api/v1/scans/{endpoint}",
                json={**payload, "language": language},
            )
            assert response.status_code == 422
        response = client.post(
            "/api/v1/scans/image",
            data={"language": language},
            files={"file": ("sample.png", b"unused", "image/png")},
        )
        assert response.status_code == 422
    assert client.post(
        "/api/v1/scans/message", json={"text": "Check this message", "language": "en"}
    ).status_code == 200
