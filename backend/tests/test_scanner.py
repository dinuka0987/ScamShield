import pytest
from backend.app.scanner import analyze, normalize_url, risk_level


@pytest.mark.parametrize(
    "url",
    [
        "http://localhost",
        "http://127.0.0.1",
        "http://169.254.169.254/latest/meta-data",
        "https://10.0.0.1",
        "http://[::1]",
        "http://2130706433",
        "http://0x7f000001",
        "https://host.internal",
        "https://example.com:8080",
        "file:///etc/passwd",
        "https://user:pass@example.com",
        "https://example.com\n.evil.com",
        "https://a..com",
    ],
)
def test_nonpublic_and_invalid_urls(url):
    with pytest.raises(ValueError):
        normalize_url(url)


def test_url_is_normalized_without_network(monkeypatch):
    import socket

    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *args: pytest.fail("Must never resolve submitted URLs"),
    )
    result = analyze("url", url="EXAMPLE.COM/path#secret")
    assert result["url"] == "https://example.com/path"
    assert result["score"] == 0
    assert "safety" in result["limitations"][0]


def test_brand_boundaries():
    assert not any(
        i["type"] == "brand"
        for i in analyze("url", url="https://accounts.paypal.com")["indicators"]
    )
    assert any(
        i["type"] == "brand"
        for i in analyze("url", url="https://paypal.com.evil.example/login")[
            "indicators"
        ]
    )
    assert any(
        i["type"] == "brand"
        for i in analyze("url", url="https://paypa1.com")["indicators"]
    )


def test_risk_is_deterministic_and_deduplicated():
    text = "Urgent! Send your OTP immediately. Send your OTP immediately. Buy gift cards to pay a fee. You won!"
    result = analyze("message", text=text)
    assert result == analyze("message", text=text)
    assert len({i["type"] for i in result["indicators"]}) == len(result["indicators"])
    assert result["score"] >= 75
    assert all(i["evidence"] in text for i in result["indicators"])


def test_protective_advice_not_credential_request():
    assert not any(
        i["type"] == "credential"
        for i in analyze("message", text="Never send your OTP or password to anyone.")[
            "indicators"
        ]
    )


@pytest.mark.parametrize(
    ("score", "level"),
    [
        (0, "low"),
        (24, "low"),
        (25, "caution"),
        (49, "caution"),
        (50, "suspicious"),
        (74, "suspicious"),
        (75, "high"),
        (100, "high"),
    ],
)
def test_score_boundaries(score, level):
    assert risk_level(score) == level
