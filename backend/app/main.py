import asyncio
import json
import os
import secrets
import time
from collections import defaultdict, deque, Counter
from datetime import timedelta
from contextlib import asynccontextmanager
from fastapi import (
    FastAPI,
    APIRouter,
    Depends,
    Request,
    Response,
    HTTPException,
    UploadFile,
    File,
    Form,
    Query,
)
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, delete, func, text as sql_text
from sqlalchemy.orm import Session as DBSession
from sqlalchemy.exc import IntegrityError
from starlette.concurrency import run_in_threadpool
from .db import engine, get_db, now
from .models import (
    User,
    Session,
    Token,
    Scan,
    Report,
    ReportEvent,
    ReportEvidence,
    Content,
    Bookmark,
    Attempt,
    Audit,
    Notification,
    Setting,
    uid,
)
from .schemas import (
    Registration,
    Credentials,
    Recovery,
    TokenInput,
    Reset,
    Preferences,
    ScanInput,
    ReportInput,
    Moderation,
    UserUpdate,
    ContentInput,
    AttemptInput,
    BookmarkInput,
)
from .security import (
    current_user,
    optional_user,
    admin,
    hasher,
    verify,
    digest,
    aware,
    start_session,
    DUMMY_HASH,
)
from .scanner import (
    analyze,
    normalize_url,
    risk_level,
    DEFAULT_WEIGHTS,
    DEFAULT_THRESHOLDS,
    BRANDS,
)
from .providers import PROVIDERS, AI, reputation
from .ocr import OCR, sanitized_image
from .mail import EMAIL

ORIGINS = [
    value.strip()
    for value in os.getenv(
        "ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
    ).split(",")
    if value.strip()
]


@asynccontextmanager
async def lifespan(app):
    if os.getenv("APP_ENV") == "production":
        if (
            os.getenv("COOKIE_SECURE") != "true"
            or not os.getenv("DATABASE_URL", "").startswith("postgresql")
            or not os.getenv("SMTP_HOST")
        ):
            raise RuntimeError(
                "Production requires PostgreSQL, secure cookies and SMTP."
            )
        if any(not origin.startswith("https://") for origin in ORIGINS):
            raise RuntimeError("Production origins must use HTTPS.")
    yield


app = FastAPI(title="ScamShield AI", version="2.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"],
    allow_headers=["Content-Type"],
)
hits = defaultdict(deque)


class BodyTooLarge(Exception):
    pass


class BodyLimit:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        size = 0

        async def bounded():
            nonlocal size
            message = await receive()
            size += len(message.get("body", b""))
            if size > 8 * 1024 * 1024 + 65536:
                raise BodyTooLarge()
            return message

        try:
            await self.app(scope, bounded, send)
        except BodyTooLarge:
            await JSONResponse(
                {"detail": "Request exceeds upload limit."}, status_code=413
            )(scope, receive, send)


app.add_middleware(BodyLimit)


@app.middleware("http")
async def guard(request, call_next):
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        if request.headers.get("origin") not in ORIGINS:
            return JSONResponse(
                {"detail": "An allowed Origin is required."}, status_code=403
            )
        ip = request.client.host if request.client else "unknown"
        key = (ip, "auth" if "/auth/" in request.url.path else "write")
        clock = time.monotonic()
        # Bound the development limiter's memory; production needs shared ingress controls.
        if len(hits) > 10000:
            for stale in list(hits):
                if not hits[stale] or hits[stale][-1] < clock - 60:
                    del hits[stale]
        bucket = hits[key]
        while bucket and bucket[0] < clock - 60:
            bucket.popleft()
        if len(bucket) >= (10 if key[1] == "auth" else 30):
            return JSONResponse(
                {"detail": "Too many requests. Try again in one minute."},
                status_code=429,
                headers={"Retry-After": "60"},
            )
        bucket.append(clock)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


api = APIRouter(prefix="/api/v1")


def public_user(user):
    return {
        "id": user.id,
        "email": user.email,
        "name": user.name,
        "role": user.role,
        "verified": user.verified,
        "banned": user.banned,
        "preferences": {**user.preferences, "language": "en"},
        "created_at": user.created_at,
    }


def item(row):
    result = {key: getattr(row, key) for key in ("id", "created_at", "updated_at")}
    if isinstance(row, Content):
        result.update(
            kind=row.kind,
            slug=row.slug,
            title=row.title,
            category=row.category,
            published=row.published,
            data=row.data,
        )
    elif isinstance(row, Report):
        result.update(
            title=row.title,
            description=row.description,
            kind=row.kind,
            category=row.category,
            status=row.status,
            details=row.details,
            public_summary=row.public_summary,
        )
    elif isinstance(row, Scan):
        result.update(kind=row.kind, result=row.result)
    elif isinstance(row, Notification):
        result.update(message=row.message, read=row.read)
    elif isinstance(row, Audit):
        result.update(action=row.action, target=row.target, user_id=row.user_id)
    return result


def page_of(db, statement, page, page_size, serializer=item):
    total = db.scalar(select(func.count()).select_from(statement.subquery()))
    rows = db.scalars(
        statement.order_by(None)
        .order_by(statement.column_descriptions[0]["entity"].created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return {
        "items": [serializer(row) for row in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


def account_token(db, user, kind):
    value = secrets.token_urlsafe(32)
    db.execute(delete(Token).where(Token.user_id == user.id, Token.kind == kind))
    db.add(
        Token(
            user_id=user.id,
            kind=kind,
            token_hash=digest(value),
            expires_at=now() + timedelta(hours=1),
        )
    )
    link = (
        os.getenv("FRONTEND_URL", "http://localhost:3000")
        + ("/verify-email" if kind == "verify" else "/reset-password")
        + "#token="
        + value
    )
    EMAIL.send_email(
        user.email,
        "ScamShield "
        + ("email verification" if kind == "verify" else "password reset"),
        "Open this one-hour link to continue:\n"
        + link
        + "\nIf you did not request this, ignore this message.",
    )


@api.get("/health")
def health(db: DBSession = Depends(get_db)):
    db.execute(sql_text("SELECT 1"))
    return {"status": "ok", "database": "connected", "version": "2.0.0"}


@api.post("/auth/register", status_code=201)
def register(data: Registration, db: DBSession = Depends(get_db)):
    email = str(data.email).lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(
            409,
            "An account could not be created with these details. Try signing in or password recovery.",
        )
    user = User(email=email, name=data.name, password_hash=hasher.hash(data.password))
    db.add(user)
    try:
        db.flush()
        account_token(db, user, "verify")
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "An account could not be created with these details.")
    except (RuntimeError, OSError):
        db.rollback()
        raise HTTPException(
            503, "Account email delivery is unavailable. Please try again later."
        )
    return {
        "message": "Account created. Verify your email before signing in. In development, check backend/outbox."
    }


@api.post("/auth/login")
def login(data: Credentials, response: Response, db: DBSession = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == str(data.email).lower()))
    accepted = verify(data.password, user.password_hash if user else DUMMY_HASH)
    if user and user.locked_until and aware(user.locked_until) > now():
        raise HTTPException(429, "Account temporarily locked. Try again later.")
    if not user or not accepted or user.banned:
        if user:
            user.failed_logins += 1
            if user.failed_logins >= 5:
                user.locked_until = now() + timedelta(minutes=15)
            db.commit()
        raise HTTPException(401, "Email or password is incorrect.")
    if not user.verified:
        raise HTTPException(403, "Verify your email before signing in.")
    user.failed_logins = 0
    user.locked_until = None
    start_session(db, user, response)
    db.commit()
    return public_user(user)


@api.post("/auth/logout")
def logout(request: Request, response: Response, db: DBSession = Depends(get_db)):
    db.execute(
        delete(Session).where(
            Session.token_hash == digest(request.cookies.get("scamshield_session", ""))
        )
    )
    db.commit()
    response.delete_cookie("scamshield_session", path="/")
    return {"message": "Signed out."}


@api.get("/auth/me")
def me(user=Depends(current_user)):
    return public_user(user)


@api.post("/auth/refresh")
def refresh(
    request: Request,
    response: Response,
    user=Depends(current_user),
    db: DBSession = Depends(get_db),
):
    db.execute(
        delete(Session).where(
            Session.token_hash == digest(request.cookies.get("scamshield_session", ""))
        )
    )
    start_session(db, user, response)
    db.commit()
    return {"message": "Session rotated."}


@api.patch("/auth/me")
def update_me(
    data: Preferences, user=Depends(current_user), db: DBSession = Depends(get_db)
):
    from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

    try:
        ZoneInfo(data.timezone)
    except (ValueError, ZoneInfoNotFoundError):
        raise HTTPException(422, "Choose a valid IANA timezone.")
    user.name = data.name
    user.preferences = data.model_dump(exclude={"name"})
    db.commit()
    return public_user(user)


@api.post("/auth/forgot-password")
def forgot(data: Recovery, db: DBSession = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == str(data.email).lower()))
    if user and not user.banned:
        try:
            account_token(db, user, "reset")
            db.commit()
        except (RuntimeError, OSError):
            db.rollback()
    return {"message": "If the account exists, a password reset link will be sent."}


@api.post("/auth/resend-verification")
def resend(data: Recovery, db: DBSession = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == str(data.email).lower()))
    if user and not user.verified:
        try:
            account_token(db, user, "verify")
            db.commit()
        except (RuntimeError, OSError):
            db.rollback()
    return {"message": "If eligible, a verification link will be sent."}


def consume(db, value, kind):
    token = db.scalar(
        select(Token)
        .where(Token.token_hash == digest(value), Token.kind == kind)
        .with_for_update()
    )
    if not token or aware(token.expires_at) < now():
        raise HTTPException(400, "This link is invalid or expired.")
    user = db.get(User, token.user_id)
    db.delete(token)
    return user


@api.post("/auth/verify-email")
def verify_email(data: TokenInput, db: DBSession = Depends(get_db)):
    user = consume(db, data.token, "verify")
    user.verified = True
    db.commit()
    return {"message": "Email verified. You can now sign in."}


@api.post("/auth/reset-password")
def reset(data: Reset, db: DBSession = Depends(get_db)):
    user = consume(db, data.token, "reset")
    user.password_hash = hasher.hash(data.password)
    user.failed_logins = 0
    user.locked_until = None
    db.execute(delete(Session).where(Session.user_id == user.id))
    db.commit()
    return {"message": "Password changed. All sessions have been revoked."}


def settings(db):
    row = db.get(Setting, "scoring")
    return row.value if row else DEFAULT_WEIGHTS


def thresholds(db):
    row = db.get(Setting, "thresholds")
    return row.value if row else DEFAULT_THRESHOLDS


def brands(db):
    result = dict(BRANDS)
    for row in db.scalars(
        select(Content).where(Content.kind == "brand", Content.published == True)
    ):
        domains = row.data.get("domains", [])
        if isinstance(domains, list) and all(
            isinstance(domain, str) and len(domain) <= 253 for domain in domains
        ):
            result[row.slug] = domains
    return result


async def scan_result(kind, data, db, user):
    if data.save and not user:
        raise HTTPException(401, "Sign in to save scan history.")
    try:
        result = analyze(
            kind, data.text, data.url, settings(db), brands(db), thresholds(db)
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    urls = [result["url"]] if kind == "url" else []
    if not urls:
        import re

        for match in re.findall(r'https?://[^\s<>"\]]+', data.text)[:5]:
            try:
                urls.append(normalize_url(match.rstrip(".,;)"))[0])
            except ValueError:
                pass
    all_providers = []
    if urls:
        # Bound provider work: one URL per message; expose coverage explicitly.
        all_providers = await reputation(urls[0], data.consent_reputation)
        if len(urls) > 1:
            result["limitations"].append(
                "Only the first extracted URL received external reputation checks."
            )
    else:
        all_providers = []
    result["providers"] = all_providers or [
        {"name": p.name, "status": "not_checked", "detections": None} for p in PROVIDERS
    ]
    if any(
        p.get("detections", 0) and p.get("status") == "checked"
        for p in result["providers"]
    ):
        result["indicators"].append(
            {
                "type": "intelligence",
                "weight": settings(db).get("intelligence", 80),
                "evidence": urls[0],
                "explanation": "At least one configured reputation source reports a threat. Check the provider coverage and report age.",
            }
        )
        result["score"] = min(
            100, result["score"] + settings(db).get("intelligence", 80)
        )
        result["risk_level"] = risk_level(result["score"], thresholds(db))
        result["summary"] = "A reputation source reported a threat."
    result["ai"] = (
        await AI.analyze_text(data.url if kind == "url" else data.text, data.language)
        if data.consent_ai
        else {"status": "not_checked"}
    )
    result["id"] = uid()
    result["timestamp"] = now().isoformat()
    result["saved"] = bool(data.save)
    if data.save:
        db.add(Scan(id=result["id"], user_id=user.id, kind=kind, result=result))
        db.commit()
    return result


@api.post("/scans/url")
async def scan_url(
    data: ScanInput, db: DBSession = Depends(get_db), user=Depends(optional_user)
):
    return await scan_result("url", data, db, user)


@api.post("/scans/message")
async def scan_message(
    data: ScanInput, db: DBSession = Depends(get_db), user=Depends(optional_user)
):
    return await scan_result("message", data, db, user)


@api.post("/scans/image")
async def scan_image(
    file: UploadFile = File(...),
    consent_ai: bool = Form(False),
    consent_reputation: bool = Form(False),
    save: bool = Form(False),
    language: str = Form("en"),
    db: DBSession = Depends(get_db),
    user=Depends(optional_user),
):
    if language != "en":
        raise HTTPException(422, "Unsupported language.")
    try:
        data = await file.read(8 * 1024 * 1024 + 1)
        extracted = await run_in_threadpool(OCR.extract_text, data, file.content_type)
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    except RuntimeError as exc:
        raise HTTPException(503, str(exc))
    finally:
        await file.close()
    return await scan_result(
        "image",
        ScanInput(
            text=extracted,
            save=save,
            consent_ai=consent_ai,
            consent_reputation=consent_reputation,
            language=language,
        ),
        db,
        user,
    )


@api.get("/scans/history")
def history(
    q: str = Query("", max_length=100),
    kind: str = "",
    risk: str = "",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user=Depends(current_user),
    db: DBSession = Depends(get_db),
):
    statement = select(Scan).where(Scan.user_id == user.id)
    if kind:
        statement = statement.where(Scan.kind == kind)
    if risk:
        statement = statement.where(Scan.result["risk_level"].as_string() == risk)
    if q:
        statement = statement.where(
            Scan.result["summary"].as_string().icontains(q, autoescape=True)
        )
    return page_of(db, statement, page, page_size)


@api.delete("/scans/history")
def clear_history(user=Depends(current_user), db: DBSession = Depends(get_db)):
    db.execute(delete(Scan).where(Scan.user_id == user.id))
    db.commit()
    return {"message": "History cleared."}


def owned_scan(db, user, scan_id):
    row = db.scalar(select(Scan).where(Scan.id == scan_id, Scan.user_id == user.id))
    if not row:
        raise HTTPException(404, "Scan not found.")
    return row


@api.get("/scans/history/{scan_id}")
def scan_detail(
    scan_id: str, user=Depends(current_user), db: DBSession = Depends(get_db)
):
    return item(owned_scan(db, user, scan_id))


@api.delete("/scans/history/{scan_id}")
def delete_scan(
    scan_id: str, user=Depends(current_user), db: DBSession = Depends(get_db)
):
    db.delete(owned_scan(db, user, scan_id))
    db.commit()
    return {"message": "Scan deleted."}


@api.post("/reports", status_code=201)
def report(
    data: ReportInput, user=Depends(optional_user), db: DBSession = Depends(get_db)
):
    fingerprint = digest(
        data.title.casefold() + "|" + data.description.casefold() + "|" + data.url
    )
    if db.scalar(select(Report).where(Report.fingerprint == fingerprint)):
        return {"message": "A matching submission has already been received."}
    row = Report(
        user_id=user.id if user and not data.anonymous else None,
        title=data.title,
        description=data.description,
        kind=data.kind,
        category=data.category,
        details=data.model_dump(
            exclude={"title", "description", "kind", "category", "consent", "anonymous"}
        ),
        fingerprint=fingerprint,
    )
    db.add(row)
    try:
        db.flush()
        db.add(ReportEvent(report_id=row.id, status="submitted"))
        db.commit()
    except IntegrityError:
        db.rollback()
        return {"message": "A matching submission has already been received."}
    return {
        "id": row.id,
        "message": "Report submitted privately for moderation. Unverified claims are not public.",
    }


@api.get("/reports/my")
def my_reports(user=Depends(current_user), db: DBSession = Depends(get_db)):
    return page_of(db, select(Report).where(Report.user_id == user.id), 1, 100)


@api.post("/reports/with-evidence", status_code=201)
async def report_with_evidence(
    payload: str = Form(...),
    file: UploadFile = File(...),
    user=Depends(optional_user),
    db: DBSession = Depends(get_db),
):
    try:
        if len(payload) > 15000:
            raise ValueError("Report fields are too long.")
        data = ReportInput.model_validate_json(payload)
        image = await run_in_threadpool(
            sanitized_image, await file.read(8 * 1024 * 1024 + 1), file.content_type
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc))
    finally:
        await file.close()
    result = report(data, user, db)
    if result.get("id"):
        row = db.get(Report, result["id"])
        row.details = {**row.details, "has_evidence": True}
        db.add(ReportEvidence(report_id=row.id, image=image))
        db.commit()
    return result


@api.get("/reports/{report_id}/evidence")
def report_evidence(
    report_id: str, user=Depends(current_user), db: DBSession = Depends(get_db)
):
    row = db.get(Report, report_id)
    if not row or (row.user_id != user.id and user.role != "admin"):
        raise HTTPException(404, "Evidence not found.")
    evidence = db.scalar(
        select(ReportEvidence).where(ReportEvidence.report_id == report_id)
    )
    if not evidence:
        raise HTTPException(404, "Evidence not found.")
    return Response(
        evidence.image,
        media_type="image/png",
        headers={
            "Content-Disposition": 'inline; filename="evidence.png"',
            "Cache-Control": "no-store",
        },
    )


@api.get("/reports/{report_id}")
def report_detail(
    report_id: str, user=Depends(current_user), db: DBSession = Depends(get_db)
):
    row = db.get(Report, report_id)
    if not row or (row.user_id != user.id and user.role != "admin"):
        raise HTTPException(404, "Report not found.")
    return item(row)


@api.get("/community/search")
def community(
    q: str = Query("", max_length=100),
    category: str = "",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: DBSession = Depends(get_db),
):
    statement = select(Report).where(
        Report.status == "verified", Report.public_summary != ""
    )
    if q:
        statement = statement.where(Report.public_summary.icontains(q, autoescape=True))
    if category:
        statement = statement.where(Report.category == category)
    return page_of(
        db,
        statement,
        page,
        page_size,
        lambda row: {
            "id": row.id,
            "summary": row.public_summary,
            "category": row.category,
            "status": "verified_by_administrator",
            "created_at": row.created_at,
        },
    )


def content_list(db, kind, q="", category="", page=1, page_size=20):
    statement = select(Content).where(Content.kind == kind, Content.published == True)
    if q:
        statement = statement.where(Content.title.icontains(q, autoescape=True))
    if category:
        statement = statement.where(Content.category == category)
    result = page_of(db, statement, page, page_size)
    if kind == "article":
        for row in result["items"]:
            row["data"] = {
                key: value for key, value in row["data"].items() if key != "answer"
            }
    return result


@api.get("/learning/articles")
def articles(
    q: str = Query("", max_length=100),
    category: str = "",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: DBSession = Depends(get_db),
):
    return content_list(db, "article", q, category, page, page_size)


@api.get("/alerts")
def alerts(
    q: str = Query("", max_length=100),
    category: str = "",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: DBSession = Depends(get_db),
):
    return content_list(db, "alert", q, category, page, page_size)


def public_content(db, kind, identifier):
    row = db.scalar(
        select(Content).where(
            Content.kind == kind,
            Content.published == True,
            (Content.slug == identifier) | (Content.id == identifier),
        )
    )
    if not row:
        raise HTTPException(404, "Content not found.")
    return row


@api.get("/learning/articles/{slug}")
def article(slug: str, db: DBSession = Depends(get_db)):
    row = item(public_content(db, "article", slug))
    row["data"] = {k: v for k, v in row["data"].items() if k != "answer"}
    return row


@api.get("/alerts/{identifier}")
def alert(identifier: str, db: DBSession = Depends(get_db)):
    return item(public_content(db, "alert", identifier))


@api.get("/learning/bookmarks")
def bookmarks(user=Depends(current_user), db: DBSession = Depends(get_db)):
    statement = (
        select(Content)
        .join(Bookmark, Bookmark.content_id == Content.id)
        .where(Bookmark.user_id == user.id, Content.published == True)
    )
    return page_of(db, statement, 1, 100)


@api.post("/learning/bookmarks")
def add_bookmark(
    data: BookmarkInput, user=Depends(current_user), db: DBSession = Depends(get_db)
):
    row = public_content(db, "article", data.content_id)
    if not db.scalar(
        select(Bookmark).where(
            Bookmark.user_id == user.id, Bookmark.content_id == row.id
        )
    ):
        db.add(Bookmark(user_id=user.id, content_id=row.id))
        db.commit()
    return {"message": "Article saved."}


@api.delete("/learning/bookmarks/{content_id}")
def remove_bookmark(
    content_id: str, user=Depends(current_user), db: DBSession = Depends(get_db)
):
    db.execute(
        delete(Bookmark).where(
            Bookmark.user_id == user.id, Bookmark.content_id == content_id
        )
    )
    db.commit()
    return {"message": "Bookmark removed."}


@api.get("/simulator/scenarios")
def scenarios(
    category: str = "", difficulty: str = "", db: DBSession = Depends(get_db)
):
    rows = content_list(db, "scenario", category=category, page_size=100)
    result = []
    for row in rows["items"]:
        if difficulty and row["data"].get("difficulty") != difficulty:
            continue
        row["data"] = {
            k: v
            for k, v in row["data"].items()
            if k not in ("answer", "explanation", "tip")
        }
        result.append(row)
    rows["items"] = result
    rows["total"] = len(result)
    return rows


def attempt(data, kind, user, db):
    row = public_content(db, kind, data.content_id)
    expected = str(row.data.get("answer", ""))
    if not expected:
        raise HTTPException(409, "This lesson has no answer configured.")
    correct = data.answer == expected
    earned = False
    if user:
        previous = db.scalar(
            select(Attempt).where(
                Attempt.user_id == user.id, Attempt.content_id == row.id
            )
        )
        # First attempt is authoritative; replay cannot farm points.
        if not previous:
            try:
                db.add(
                    Attempt(
                        user_id=user.id,
                        content_id=row.id,
                        kind=kind,
                        answer=data.answer,
                        correct=correct,
                    )
                )
                db.commit()
                earned = True
            except IntegrityError:
                db.rollback()
    return {
        "correct": correct,
        "answer": expected,
        "explanation": row.data.get("explanation", ""),
        "tip": row.data.get("tip", ""),
        "points": 10 if correct and earned else 0,
        "saved": bool(user),
    }


@api.post("/simulator/attempts")
def simulator_attempt(
    data: AttemptInput, user=Depends(optional_user), db: DBSession = Depends(get_db)
):
    if data.answer not in ("scam", "legitimate"):
        raise HTTPException(422, "Choose scam or legitimate.")
    return attempt(data, "scenario", user, db)


@api.post("/learning/progress")
def learning_attempt(
    data: AttemptInput, user=Depends(current_user), db: DBSession = Depends(get_db)
):
    return attempt(data, "article", user, db)


@api.get("/dashboard")
def dashboard(user=Depends(current_user), db: DBSession = Depends(get_db)):
    scans = db.scalars(select(Scan).where(Scan.user_id == user.id)).all()
    attempts = db.scalars(select(Attempt).where(Attempt.user_id == user.id)).all()
    correct = sum(a.correct for a in attempts)
    return {
        "total_scans": len(scans),
        "high_risk": sum(s.result["risk_level"] == "high" for s in scans),
        "by_type": dict(Counter(s.kind for s in scans)),
        "recent": [
            item(s) for s in sorted(scans, key=lambda s: s.created_at, reverse=True)[:5]
        ],
        "attempts": len(attempts),
        "correct": correct,
        "awareness_accuracy": round(100 * correct / len(attempts))
        if attempts
        else None,
        "achievement": "Safety Expert"
        if correct >= 10
        else "Digital Guardian"
        if correct >= 6
        else "Phishing Detective"
        if correct >= 3
        else "Scam Spotter"
        if correct
        else None,
    }


@api.get("/notifications")
def notifications(user=Depends(current_user), db: DBSession = Depends(get_db)):
    return page_of(
        db, select(Notification).where(Notification.user_id == user.id), 1, 100
    )


@api.post("/notifications/{identifier}/read")
def read_notification(
    identifier: str, user=Depends(current_user), db: DBSession = Depends(get_db)
):
    row = db.scalar(
        select(Notification).where(
            Notification.id == identifier, Notification.user_id == user.id
        )
    )
    if not row:
        raise HTTPException(404, "Notification not found.")
    row.read = True
    db.commit()
    return {"message": "Marked as read."}


def audit(db, user, action, target):
    db.add(Audit(user_id=user.id, action=action, target=target))


@api.get("/admin/analytics")
def analytics(user=Depends(admin), db: DBSession = Depends(get_db)):
    scans = db.scalars(select(Scan)).all()
    return {
        "total_users": db.scalar(select(func.count(User.id))),
        "active_users": db.scalar(
            select(func.count(func.distinct(Session.user_id))).where(
                Session.expires_at > now()
            )
        ),
        "total_scans": len(scans),
        "high_risk": sum(s.result["risk_level"] == "high" for s in scans),
        "reports": db.scalar(select(func.count(Report.id))),
        "verified_reports": db.scalar(
            select(func.count(Report.id)).where(Report.status == "verified")
        ),
        "by_type": dict(Counter(s.kind for s in scans)),
        "risk_distribution": dict(Counter(s.result["risk_level"] for s in scans)),
        "scans_per_day": dict(
            sorted(Counter(s.created_at.date().isoformat() for s in scans).items())
        ),
    }


@api.get("/admin/users")
def users(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user=Depends(admin),
    db: DBSession = Depends(get_db),
):
    return page_of(db, select(User), page, page_size, public_user)


@api.patch("/admin/users/{identifier}")
def manage_user(
    identifier: str,
    data: UserUpdate,
    user=Depends(admin),
    db: DBSession = Depends(get_db),
):
    row = db.get(User, identifier)
    if not row:
        raise HTTPException(404, "User not found.")
    if row.id == user.id:
        raise HTTPException(
            409, "Use another administrator to change your own role or ban status."
        )
    role_changed = row.role != data.role
    row.banned = data.banned
    row.role = data.role
    if row.banned or role_changed:
        db.execute(delete(Session).where(Session.user_id == row.id))
    audit(db, user, "update_user", identifier)
    db.commit()
    return public_user(row)


@api.get("/admin/reports")
def admin_reports(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user=Depends(admin),
    db: DBSession = Depends(get_db),
):
    return page_of(db, select(Report), page, page_size)


@api.patch("/admin/reports/{identifier}")
def moderate(
    identifier: str,
    data: Moderation,
    user=Depends(admin),
    db: DBSession = Depends(get_db),
):
    row = db.get(Report, identifier)
    if not row:
        raise HTTPException(404, "Report not found.")
    row.status = data.status
    row.public_summary = data.public_summary
    db.add(ReportEvent(report_id=row.id, status=row.status))
    audit(db, user, "moderate_report", identifier)
    if row.user_id:
        owner = db.get(User, row.user_id)
        if owner.preferences.get("in_app_notifications", True):
            db.add(
                Notification(
                    user_id=row.user_id,
                    message="Your scam report status changed to " + row.status + ".",
                )
            )
    db.commit()
    return item(row)


@api.get("/admin/content")
def admin_content(
    kind: str = "",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user=Depends(admin),
    db: DBSession = Depends(get_db),
):
    statement = select(Content)
    if kind:
        statement = statement.where(Content.kind == kind)
    return page_of(db, statement, page, page_size)


def validate_content(data):
    if len(json.dumps(data.data)) > 30000:
        raise HTTPException(422, "Content data exceeds 30 KB.")
    if data.kind == "scenario" and data.data.get("answer") not in (
        "scam",
        "legitimate",
    ):
        raise HTTPException(422, "Scenario answer must be scam or legitimate.")


@api.post("/admin/content", status_code=201)
def create_content(
    data: ContentInput, user=Depends(admin), db: DBSession = Depends(get_db)
):
    validate_content(data)
    row = Content(**data.model_dump())
    db.add(row)
    try:
        db.flush()
        audit(db, user, "create_content", row.id)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Slug already exists.")
    return item(row)


@api.put("/admin/content/{identifier}")
def edit_content(
    identifier: str,
    data: ContentInput,
    user=Depends(admin),
    db: DBSession = Depends(get_db),
):
    validate_content(data)
    row = db.get(Content, identifier)
    if not row:
        raise HTTPException(404, "Content not found.")
    for key, value in data.model_dump().items():
        setattr(row, key, value)
    try:
        audit(db, user, "edit_content", identifier)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Slug already exists.")
    return item(row)


@api.delete("/admin/content/{identifier}")
def delete_content(
    identifier: str, user=Depends(admin), db: DBSession = Depends(get_db)
):
    row = db.get(Content, identifier)
    if not row:
        raise HTTPException(404, "Content not found.")
    row.published = False
    audit(db, user, "unpublish_content", identifier)
    db.commit()
    return {"message": "Content unpublished; learning records retained."}


@api.get("/admin/providers")
def provider_status(user=Depends(admin)):
    import shutil

    return {
        "items": [p.health_check() for p in PROVIDERS]
        + [
            {
                "name": "OpenAI",
                "status": "configured"
                if os.getenv("OPENAI_API_KEY") and os.getenv("OPENAI_MODEL")
                else "not_checked",
            }
        ]
        + [
            {
                "name": "Tesseract OCR",
                "status": "configured"
                if shutil.which(os.getenv("TESSERACT_CMD") or "tesseract")
                else "unavailable",
            },
            {
                "name": "Email",
                "status": "configured"
                if os.getenv("SMTP_HOST")
                else "development_outbox"
                if os.getenv("APP_ENV", "development") != "production"
                else "unavailable",
            },
        ],
        "note": "Configuration status only; not a live health or quota check.",
    }


@api.get("/admin/audit-logs")
def audit_logs(
    page: int = Query(1, ge=1), user=Depends(admin), db: DBSession = Depends(get_db)
):
    return page_of(db, select(Audit), page, 50)


@api.get("/admin/settings")
def get_settings(user=Depends(admin), db: DBSession = Depends(get_db)):
    return {
        "weights": settings(db),
        "thresholds": thresholds(db),
    }


@api.patch("/admin/settings")
def change_settings(data: dict, user=Depends(admin), db: DBSession = Depends(get_db)):
    if set(data) != set(DEFAULT_WEIGHTS) or any(
        type(v) != int or v < 0 or v > 100 for v in data.values()
    ):
        raise HTTPException(
            422, "Provide each documented weight as an integer from 0 to 100."
        )
    row = db.get(Setting, "scoring")
    if row:
        row.value = data
    else:
        db.add(Setting(key="scoring", value=data))
    audit(db, user, "update_scoring", "scoring")
    db.commit()
    return {"weights": data}


@api.patch("/admin/thresholds")
def change_thresholds(data: dict, user=Depends(admin), db: DBSession = Depends(get_db)):
    if (
        set(data) != set(DEFAULT_THRESHOLDS)
        or any(type(v) != int for v in data.values())
        or not 1 <= data["caution"] < data["suspicious"] < data["high"] <= 100
    ):
        raise HTTPException(
            422,
            "Use ascending caution, suspicious and high thresholds between 1 and 100.",
        )
    row = db.get(Setting, "thresholds")
    if row:
        row.value = data
    else:
        db.add(Setting(key="thresholds", value=data))
    audit(db, user, "update_thresholds", "thresholds")
    db.commit()
    return {"thresholds": data}


app.include_router(api)
