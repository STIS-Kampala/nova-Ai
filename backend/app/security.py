import hashlib
import secrets
from datetime import timedelta

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.db import now
from app.models import LoginSession, User
from app.turns import heavy_work

COOKIE = "nova_session"
SESSION_LENGTH = timedelta(days=30)

_hasher = PasswordHasher()
_DUMMY_HASH = _hasher.hash("no such user")


def hash_password(password: str) -> str:
    with heavy_work:
        return _hasher.hash(password)


def check_password(user: User | None, password: str) -> bool:
    # Hashing even for unknown emails keeps response time from revealing who has an account.
    try:
        with heavy_work:
            _hasher.verify(user.password_hash if user else _DUMMY_HASH, password)
    except (VerificationError, InvalidHashError):
        return False
    return user is not None


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def start_session(db: Session, user: User, response: Response) -> None:
    token = secrets.token_urlsafe(32)
    db.execute(delete(LoginSession).where(LoginSession.expires_at < now()))
    db.add(
        LoginSession(
            token_hash=_hash_token(token), user_id=user.id, expires_at=now() + SESSION_LENGTH
        )
    )
    db.commit()
    response.set_cookie(
        COOKIE,
        token,
        max_age=int(SESSION_LENGTH.total_seconds()),
        httponly=True,
        samesite="lax",
        secure=settings.secure_cookies,
    )


def end_session(db: Session, token: str | None, response: Response) -> None:
    if token:
        db.execute(delete(LoginSession).where(LoginSession.token_hash == _hash_token(token)))
        db.commit()
    response.delete_cookie(COOKIE, httponly=True, samesite="lax", secure=settings.secure_cookies)


def user_from_token(db: Session, token: str | None) -> User | None:
    if not token:
        return None
    session = db.scalar(
        select(LoginSession)
        .options(joinedload(LoginSession.user))
        .where(LoginSession.token_hash == _hash_token(token), LoginSession.expires_at > now())
    )
    return session.user if session else None
