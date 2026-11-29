import asyncio
import httpx
from backend.app.providers import GoogleSafeBrowsing, VirusTotal, AI


def test_no_consent_never_contacts_provider(monkeypatch):
    monkeypatch.setenv("GOOGLE_SAFE_BROWSING_API_KEY", "test-key")
    monkeypatch.setenv("GOOGLE_SAFE_BROWSING_ENABLED", "true")
    assert (
        asyncio.run(GoogleSafeBrowsing().check_url("https://example.com", False))[
            "status"
        ]
        == "not_checked"
    )


def test_provider_rate_limit_and_errors(monkeypatch):
    monkeypatch.setenv("GOOGLE_SAFE_BROWSING_API_KEY", "test-key")
    monkeypatch.setenv("GOOGLE_SAFE_BROWSING_ENABLED", "true")

    async def post(self, url, **kwargs):
        return httpx.Response(429, request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    assert (
        asyncio.run(GoogleSafeBrowsing().check_url("https://example.com", True))[
            "status"
        ]
        == "rate_limited"
    )


def test_provider_no_match_is_checked_not_safe(monkeypatch):
    monkeypatch.setenv("GOOGLE_SAFE_BROWSING_API_KEY", "test-key")
    monkeypatch.setenv("GOOGLE_SAFE_BROWSING_ENABLED", "true")

    async def post(self, url, **kwargs):
        assert url == "https://safebrowsing.googleapis.com/v4/threatMatches:find"
        assert kwargs["json"]["threatInfo"]["threatEntries"] == [
            {"url": "https://example.com"}
        ]
        return httpx.Response(200, json={}, request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    result = asyncio.run(GoogleSafeBrowsing().check_url("https://example.com", True))
    assert (
        result["status"] == "checked"
        and result["detections"] == 0
        and "safe" not in result
    )


def test_ai_schema_failure_does_not_manufacture_assessment(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    monkeypatch.setenv("OPENAI_MODEL", "test-model")

    async def post(self, url, **kwargs):
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": '{"summary":"fake"}'}}]},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", post)
    assert asyncio.run(AI.analyze_text("hello", "en")) == {"status": "unavailable"}
