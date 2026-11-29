import hashlib
import os
import secrets
from datetime import timedelta, timezone
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, InvalidHashError
from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session as DBSession
from .db import get_db, now
from .models import User, Session

hasher = PasswordHasher()
DUMMY_HASH = hasher.hash(secrets.token_urlsafe(32))


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def aware(value):
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def verify(password, hashed):
    try:
        return hasher.verify(hashed, password)
    except (VerificationError, InvalidHashError):
        return False


def optional_user(request: Request, db: DBSession = Depends(get_db)):
    token = request.cookies.get("scamshield_session", "")
    session = db.get(Session, digest(token)) if token else None
    if session and aware(session.expires_at) > now():
        user = db.get(User, session.user_id)
        if user and not user.banned:
            idle = (
                timedelta(minutes=30) if user.role == "admin" else timedelta(hours=24)
            )
            if now() - aware(session.last_seen) > idle:
                db.delete(session)
                db.commit()
                return None
            if now() - aware(session.last_seen) > timedelta(minutes=1):
                session.last_seen = now()
                db.commit()
            return user
    return None


def current_user(user=Depends(optional_user)):
    if not user:
        raise HTTPException(401, "Please sign in to continue.")
    return user


def admin(user=Depends(current_user)):
    if user.role != "admin":
        raise HTTPException(403, "Administrator access required.")
    return user


def start_session(db, user, response):
    token = secrets.token_urlsafe(32)
    db.add(
        Session(
            token_hash=digest(token),
            user_id=user.id,
            expires_at=now()
            + (timedelta(hours=12) if user.role == "admin" else timedelta(days=7)),
        )
    )
    response.set_cookie(
        "scamshield_session",
        token,
        httponly=True,
        samesite="lax",
        secure=os.getenv("COOKIE_SECURE", "false") == "true",
        max_age=604800,
        path="/",
    )
