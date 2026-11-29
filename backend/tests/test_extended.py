import io
import json
from datetime import timedelta
from PIL import Image
from sqlalchemy import select
from backend.app.models import Session
from backend.app.db import now


def png():
    value = io.BytesIO()
    Image.new("RGB", (32, 32), "white").save(value, format="PNG")
    return value.getvalue()


def test_private_evidence_validation_and_access(signed_in):
    payload = {
        "title": "Evidence report",
        "description": "A suspicious code request with an attached screenshot",
        "kind": "message",
        "category": "phishing",
        "consent": True,
    }
    result = signed_in.post(
        "/api/v1/reports/with-evidence",
        data={"payload": json.dumps(payload)},
        files={"file": ("image.png", png(), "image/png")},
    )
    assert result.status_code == 201
    identifier = result.json()["id"]
    evidence = signed_in.get("/api/v1/reports/" + identifier + "/evidence")
    assert (
        evidence.status_code == 200 and evidence.headers["content-type"] == "image/png"
    )
    assert "Evidence report" not in str(
        signed_in.get("/api/v1/community/search").json()
    )
    signed_in.post("/api/v1/auth/logout")
    assert (
        signed_in.get("/api/v1/reports/" + identifier + "/evidence").status_code == 401
    )


def test_session_rotation_and_idle_expiry(signed_in, database, user):
    old = signed_in.cookies.get("scamshield_session")
    assert signed_in.post("/api/v1/auth/refresh").status_code == 200
    assert old != signed_in.cookies.get("scamshield_session")
    session = database.scalar(select(Session).where(Session.user_id == user.id))
    session.last_seen = now() - timedelta(days=2)
    database.commit()
    assert signed_in.get("/api/v1/auth/me").status_code == 401


def test_custom_thresholds_and_ocr_success(signed_in, database, user, monkeypatch):
    user.role = "admin"
    database.commit()
    assert (
        signed_in.patch(
            "/api/v1/admin/thresholds",
            json={"caution": 5, "suspicious": 20, "high": 40},
        ).status_code
        == 200
    )
    response = signed_in.post("/api/v1/scans/url", json={"url": "http://example.com"})
    assert response.json()["risk_level"] == "caution"
    assert (
        signed_in.patch(
            "/api/v1/admin/thresholds",
            json={"caution": 50, "suspicious": 20, "high": 40},
        ).status_code
        == 422
    )
    import pytesseract

    monkeypatch.setattr(
        pytesseract,
        "image_to_string",
        lambda *args, **kwargs: "Send your OTP immediately",
    )
    result = signed_in.post(
        "/api/v1/scans/image", files={"file": ("image.png", png(), "image/png")}
    )
    assert (
        result.status_code == 200
        and result.json()["extracted_text"] == "Send your OTP immediately"
    )


def test_password_whitespace_preserved():
    from backend.app.schemas import Credentials, Reset

    assert (
        Credentials(email="test@example.com", password="  long-password  ").password
        == "  long-password  "
    )
    assert (
        Reset(token="x" * 32, password="  long-password  ").password
        == "  long-password  "
    )
