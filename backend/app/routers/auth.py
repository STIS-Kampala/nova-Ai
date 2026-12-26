from secrets import compare_digest

from fastapi import APIRouter, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.ai.client import credits_used, is_configured
from app.config import settings
from app.deps import CurrentUser, Db, SessionToken
from app.errors import AppError
from app.models import User
from app.schemas import LoginIn, SignupIn, UserOut
from app.security import check_password, end_session, hash_password, start_session
from app.services import ratelimit

router = APIRouter(prefix="/auth", tags=["accounts"])


@router.get("/signup")
def signup_rules():
    return {"needs_code": bool(settings.signup_code)}


@router.post("/signup", response_model=UserOut, status_code=201)
def signup(data: SignupIn, response: Response, db: Db):
    if settings.signup_code:
        ratelimit.check("signup-code", limit=20, seconds=900)
        if not compare_digest(data.code.encode(), settings.signup_code.encode()):
            raise AppError(403, "wrong_signup_code", "That sign-up code is not right")
        ratelimit.clear("signup-code")
    user = User(
        email=data.email.lower(),
        name=data.name,
        password_hash=hash_password(data.password),
        role=data.role,
        monthly_ai_credits=settings.monthly_ai_credits,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError(409, "email_taken", "This email already has an account") from None
    start_session(db, user, response)
    return user


@router.post("/login", response_model=UserOut)
def login(data: LoginIn, response: Response, db: Db):
    email = data.email.lower()
    ratelimit.check(f"login:{email}", limit=10, seconds=900)
    user = db.scalar(select(User).where(User.email == email))
    if not check_password(user, data.password):
        raise AppError(401, "wrong_login", "Wrong email or password")
    ratelimit.clear(f"login:{email}")
    start_session(db, user, response)
    return user


@router.post("/logout", status_code=204)
def logout(response: Response, db: Db, token: SessionToken = None):
    end_session(db, token, response)


@router.get("/me")
def me(user: CurrentUser, db: Db):
    return {
        **UserOut.model_validate(user).model_dump(),
        "ai_ready": is_configured(),
        "credits_used": credits_used(db, user.id),
        "credits_limit": user.monthly_ai_credits,
    }
