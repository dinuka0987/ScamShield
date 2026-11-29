from typing import Literal, Annotated
from pydantic import BaseModel, Field, EmailStr, ConfigDict, StringConstraints

Password = Annotated[
    str, StringConstraints(strip_whitespace=False, min_length=12, max_length=128)
]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Credentials(Input):
    email: EmailStr
    password: Password


class Registration(Credentials):
    name: str = Field(min_length=1, max_length=100)


class Recovery(Input):
    email: EmailStr


class TokenInput(Input):
    token: str = Field(min_length=32, max_length=128)


class Reset(TokenInput):
    password: Password


class Preferences(Input):
    name: str = Field(min_length=1, max_length=100)
    language: Literal["en", "si", "ta"] = "en"
    timezone: str = Field(default="UTC", max_length=60)
    email_notifications: bool = False
    in_app_notifications: bool = True
    avatar: Literal["initials", "shield", "guardian"] = "initials"


class ScanInput(Input):
    text: str = Field(default="", max_length=20000)
    url: str = Field(default="", max_length=2048)
    language: Literal["en", "si", "ta"] = "en"
    consent_reputation: bool = False
    consent_ai: bool = False
    save: bool = False


class ReportInput(Input):
    title: str = Field(min_length=5, max_length=180)
    description: str = Field(min_length=20, max_length=10000)
    kind: Literal[
        "url", "phone", "email", "social", "message", "advertisement", "other"
    ]
    category: str = Field(min_length=1, max_length=80)
    url: str = Field(default="", max_length=2048)
    phone: str = Field(default="", max_length=50)
    email: str = Field(default="", max_length=254)
    platform: str = Field(default="", max_length=80)
    account: str = Field(default="", max_length=180)
    incident_date: str = Field(default="", max_length=30)
    consent: Literal[True]
    anonymous: bool = False


class Moderation(Input):
    status: Literal["submitted", "under_review", "verified", "rejected", "resolved"]
    public_summary: str = Field(default="", max_length=2000)


class UserUpdate(Input):
    banned: bool
    role: Literal["user", "admin"]


class ContentInput(Input):
    kind: Literal["article", "alert", "scenario", "category", "brand"]
    slug: str = Field(pattern=r"^[a-z0-9-]{1,180}$")
    title: str = Field(min_length=1, max_length=180)
    category: str = Field(min_length=1, max_length=80)
    published: bool = False
    data: dict = Field(default_factory=dict)


class AttemptInput(Input):
    content_id: str = Field(max_length=36)
    answer: str = Field(max_length=40)


class BookmarkInput(Input):
    content_id: str = Field(max_length=36)


class AIIndicator(Input):
    type: Literal[
        "urgency",
        "impersonation",
        "payment",
        "credential_request",
        "suspicious_link",
        "other",
    ]
    severity: Literal["low", "medium", "high"]
    evidence: str = Field(min_length=1, max_length=500)
    explanation: str = Field(min_length=1, max_length=1000)


class AIAssessment(Input):
    risk_score: int = Field(ge=0, le=100)
    risk_level: Literal["low", "caution", "suspicious", "high"]
    scam_category: str = Field(max_length=100)
    summary: str = Field(max_length=1500)
    is_suspicious: bool
    confidence: float = Field(ge=0, le=1)
    indicators: list[AIIndicator] = Field(max_length=12)
    positive_signals: list[str] = Field(max_length=8)
    possible_target_information: list[str] = Field(max_length=8)
    recommended_actions: list[str] = Field(max_length=8)
    avoid_actions: list[str] = Field(max_length=8)
    verification_steps: list[str] = Field(max_length=8)
    limitations: list[str] = Field(max_length=8)
