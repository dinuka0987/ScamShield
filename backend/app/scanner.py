"""Pure lexical analysis: no DNS, HTTP, redirects or scripts."""

import ipaddress
import re
import unicodedata
import os
from difflib import SequenceMatcher
from urllib.parse import urlsplit, urlunsplit, unquote

DEFAULT_WEIGHTS = {
    "http": 10,
    "ip": 20,
    "shortener": 15,
    "punycode": 15,
    "long": 10,
    "hyphens": 10,
    "tld": 10,
    "sensitive_path": 10,
    "brand": 30,
    "credential": 40,
    "urgency": 15,
    "payment": 25,
    "offer": 30,
    "remote": 25,
    "intelligence": 80,
}
BRANDS = {
    "paypal": ["paypal.com"],
    "google": ["google.com"],
    "microsoft": ["microsoft.com", "live.com"],
    "amazon": ["amazon.com"],
    "apple": ["apple.com"],
    "facebook": ["facebook.com"],
    "sampath": ["sampath.lk"],
    "commercialbank": ["combank.lk"],
}
SHORTENERS = {"bit.ly", "tinyurl.com", "t.co", "is.gd", "cutt.ly", "shorturl.at"}
DEFAULT_THRESHOLDS = {"caution": 25, "suspicious": 50, "high": 75}


def levenshtein(left, right):
    previous = list(range(len(right) + 1))
    for i, a in enumerate(left, 1):
        current = [i]
        for j, b in enumerate(right, 1):
            current.append(
                min(current[-1] + 1, previous[j] + 1, previous[j - 1] + (a != b))
            )
        previous = current
    return previous[-1]


RULES = [
    (
        "credential",
        r"\b(?:share|send|provide|enter|confirm|verify)\b[^.!?\n]{0,45}\b(?:otp|one.time password|password|pin|bank details|card number|security code)\b",
        "Requests sensitive information that should be verified independently.",
    ),
    (
        "urgency",
        r"\b(?:act now|urgent|immediately|within \d+ (?:minutes?|hours?)|account (?:will be|is) (?:blocked|suspended)|final warning)\b",
        "Pressure can discourage careful verification.",
    ),
    (
        "payment",
        r"\b(?:pay|send|transfer|purchase|buy)\b[^.!?\n]{0,45}\b(?:fee|gift cards?|crypto|bitcoin|deposit|money|payment)\b",
        "A payment request needs independent verification; irreversible methods increase risk.",
    ),
    (
        "offer",
        r"\b(?:guaranteed (?:returns?|profit)|risk.free investment|double your money|you (?:have )?won|lottery winner|claim your prize)\b",
        "Unexpected prizes or guaranteed profits are common scam patterns.",
    ),
    (
        "remote",
        r"\b(?:install|download)\b[^.!?\n]{0,35}\b(?:anydesk|teamviewer|remote access)\b",
        "Remote access software can expose your device and accounts.",
    ),
]


def normalize_url(value):
    value = value.strip()
    if not value or len(value) > 2048 or re.search(r"[\x00-\x20\x7f\\]", value):
        raise ValueError(
            "Enter an HTTP or HTTPS URL without spaces or control characters."
        )
    if "://" not in value:
        value = "https://" + value
    try:
        parts = urlsplit(value)
        host = (parts.hostname or "").rstrip(".").encode("idna").decode("ascii").lower()
        port = parts.port
    except (ValueError, UnicodeError):
        raise ValueError("The URL hostname or port is invalid.")
    if (
        parts.scheme not in ("http", "https")
        or not host
        or parts.username is not None
        or parts.password is not None
    ):
        raise ValueError("Use a public HTTP(S) URL without embedded credentials.")
    if port not in (None, 80, 443):
        raise ValueError("Only standard web ports are supported.")
    try:
        ip = ipaddress.ip_address(host)
        if not ip.is_global:
            raise ValueError("Local and private network addresses are not accepted.")
    except ValueError as exc:
        if "not accepted" in str(exc):
            raise
        if (
            host in ("localhost", "metadata.google.internal")
            or host.endswith((".local", ".localhost", ".internal"))
            or "." not in host
        ):
            raise ValueError("Use a public hostname.")
        if (
            not re.fullmatch(r"[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?", host)
            or any(not x or len(x) > 63 for x in host.split("."))
            or len(host) > 253
        ):
            raise ValueError("The hostname is invalid.")
        # Reject alternative numeric IPv4 spellings without resolving them.
        if re.fullmatch(r"(?:0x[0-9a-f]+|[0-9]+)(?:\.(?:0x[0-9a-f]+|[0-9]+))*", host):
            raise ValueError("Use a standard public hostname or IP address.")
    authority = f"[{host}]" if ":" in host else host
    if port:
        authority += f":{port}"
    return urlunsplit(
        (parts.scheme, authority, parts.path or "/", parts.query, "")
    ), host


def indicator(kind, evidence, explanation, weights):
    return {
        "type": kind,
        "evidence": evidence,
        "explanation": explanation,
        "weight": weights.get(kind, 10),
    }


def url_signals(value, weights, brands=None):
    normalized, host = normalize_url(value)
    parts = urlsplit(normalized)
    found = []

    def add(kind, evidence, text):
        found.append(indicator(kind, evidence, text, weights))

    if parts.scheme == "http":
        add(
            "http",
            "http:",
            "This URL does not use HTTPS; transport encryption is absent.",
        )
    try:
        ipaddress.ip_address(host)
        add("ip", host, "A numeric host makes the organization harder to identify.")
    except ValueError:
        pass
    if host in SHORTENERS:
        add(
            "shortener",
            host,
            "The shortened address hides the final destination; it was not expanded.",
        )
    if "xn--" in host or any(ord(c) > 127 for c in value):
        add(
            "punycode",
            host,
            "Internationalized names can resemble other domains; inspect the exact hostname.",
        )
    if len(normalized) > 150:
        add(
            "long",
            host,
            "An unusually long address can hide important hostname information.",
        )
    if host.count("-") >= 3:
        add(
            "hyphens",
            host,
            "Multiple hyphens can be used to imitate recognizable names.",
        )
    if host.rsplit(".", 1)[-1] in set(
        os.getenv("SUSPICIOUS_TLDS", "zip,mov,top,click").split(",")
    ):
        add(
            "tld",
            host,
            "This suffix is on the configurable review list; it does not prove fraud.",
        )
    if re.search(
        r"login|verify|secure|payment|wallet|password",
        unquote(parts.path + "?" + parts.query),
        re.I,
    ):
        add(
            "sensitive_path",
            parts.path,
            "The address contains login, payment or verification language.",
        )
    for brand, official in (brands or BRANDS).items():
        if any(host == domain or host.endswith("." + domain) for domain in official):
            continue
        labels = host.split(".")[:-1]
        resemblance = max(
            (
                SequenceMatcher(
                    None,
                    brand,
                    unicodedata.normalize("NFKC", label).translate(
                        str.maketrans("014", "ola")
                    ),
                ).ratio()
                for label in labels
            ),
            default=0,
        )
        close = len(brand) >= 5 and any(
            levenshtein(brand, label) <= 1 for label in labels
        )
        if brand in host or close or (len(brand) >= 5 and resemblance >= 0.8):
            add(
                "brand",
                host,
                f"The hostname resembles {brand}, but does not match the configured official domains. This is not ownership verification.",
            )
    return normalized, host, found


def analyze(kind, text="", url="", weights=None, brands=None, thresholds=None):
    weights = {**DEFAULT_WEIGHTS, **(weights or {})}
    found = []
    normalized = host = ""
    if kind == "url":
        normalized, host, found = url_signals(url, weights, brands)
    else:
        if not text.strip():
            raise ValueError("Enter some text to analyze.")
        for name, pattern, reason in RULES:
            for match in re.finditer(pattern, text, re.I):
                prefix = text[max(0, match.start() - 65) : match.start()]
                if re.search(
                    r"(?:never|do not|don't|avoid|must not|will not)\s+(?:ever\s+)?$",
                    prefix,
                    re.I,
                ):
                    continue
                if re.search(r"(?:never|do not|don't)\b[^.!?\n]{0,55}$", prefix, re.I):
                    continue
                found.append(indicator(name, match.group(), reason, weights))
                break
        for link in re.findall(r'https?://[^\s<>"\]]+', text)[:5]:
            try:
                _, _, signals = url_signals(link.rstrip(".,;)"), weights, brands)
                found.extend(signals)
            except ValueError:
                found.append(
                    indicator(
                        "sensitive_path",
                        link,
                        "This embedded URL is invalid or targets a non-public host; it was not opened.",
                        weights,
                    )
                )
    # One contribution per signal class prevents repetition from inflating risk.
    unique = {}
    for signal in found:
        unique.setdefault(signal["type"], signal)
    found = list(unique.values())
    score = min(100, sum(item["weight"] for item in found))
    return {
        "content_type": kind,
        "source_text": text if kind != "url" else "",
        "entities": {
            "urls": list(dict.fromkeys(re.findall(r'https?://[^\s<>"\]]+', text)))[:20],
            "emails": list(
                dict.fromkeys(
                    re.findall(
                        r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b", text
                    )
                )
            )[:20],
            "phones": list(
                dict.fromkeys(re.findall(r"(?<!\w)\+?\d[\d ()-]{7,18}\d(?!\w)", text))
            )[:20],
            "amounts": list(
                dict.fromkeys(
                    re.findall(
                        r"(?:USD|LKR|Rs\.?|\$|€|£)\s?[\d,]+(?:\.\d{1,2})?", text, re.I
                    )
                )
            )[:20],
        },
        "score": score,
        "risk_level": risk_level(score, thresholds),
        "thresholds": thresholds or DEFAULT_THRESHOLDS,
        "indicators": found,
        "positive_indicators": (
            [
                "HTTPS is present in the address; no TLS connection or identity check was performed."
            ]
            if normalized.startswith("https://")
            else []
        ),
        "url": normalized,
        "domain": host,
        "summary": (
            "Warning signs need independent verification."
            if found
            else "No obvious warning signs detected by the available lexical rules."
        ),
        "recommendations": [
            "Do not share passwords, PINs or one-time codes.",
            "Verify through an independently obtained official app or contact.",
            "If you already paid or shared credentials, contact your bank or service through a trusted channel.",
        ],
        "confidence": "limited",
        "limitations": [
            "Risk assessment is not a guarantee of safety.",
            "No website was opened; redirects, certificates and domain age were not checked.",
            "Text patterns currently focus on English and can miss other languages or context.",
        ],
        "providers": [],
        "ai": {"status": "not_checked"},
        "extracted_text": text if kind == "image" else "",
    }


def risk_level(score, thresholds=None):
    thresholds = thresholds or DEFAULT_THRESHOLDS
    return (
        "high"
        if score >= thresholds["high"]
        else "suspicious"
        if score >= thresholds["suspicious"]
        else "caution"
        if score >= thresholds["caution"]
        else "low"
    )
