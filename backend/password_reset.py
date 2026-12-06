"""Forgot password: a 6-digit code is sent by email, then the user
chooses a new password.

Safety rules in this file:
  * the answer is the same whether the email exists or not
    (nobody can find out who is registered)
  * only a hash of the code is stored
  * a code lives 10 minutes, works once, and is locked after 5 wrong tries
  * a new code can be requested only once a minute
"""
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session
from email_service import send_reset_code_email
from models import PasswordResetCode, User
from order_routes import get_db
from security import hash_password

router = APIRouter(prefix="/auth", tags=["auth"])

CODE_MINUTES = 10
MAX_ATTEMPTS = 5
RESEND_SECONDS = 60

SAME_ANSWER = {
    "message": "If this email is registered, a 6-digit code was sent to it."
}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _hash_code(user_id: int, code: str) -> str:
    secret = (os.getenv("JWT_SECRET_KEY") or "dev-secret").encode()
    return hmac.new(secret, f"{user_id}:{code}".encode(), hashlib.sha256).hexdigest()


def _latest_code(db: Session, user_id: int) -> PasswordResetCode | None:
    return db.scalar(
        select(PasswordResetCode)
        .where(PasswordResetCode.user_id == user_id)
        .order_by(PasswordResetCode.id.desc())
        .limit(1)
    )


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r"^\d{6}$")
    new_password: str = Field(min_length=8, max_length=128)


@router.post("/forgot-password")
def forgot_password(
    request: ForgotPasswordRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    email = str(request.email).strip().lower()
    user = db.scalar(select(User).where(User.email == email))

    # Unknown email, or an account without a password: same answer
    if user is None or user.password_hash is None:
        return SAME_ANSWER

    # Too soon after the last code: do not send another one
    latest = _latest_code(db, user.id)
    if (
        latest is not None
        and not latest.used
        and (_now() - _aware(latest.created_at)).total_seconds() < RESEND_SECONDS
    ):
        return SAME_ANSWER

    # Old codes stop working
    for old in db.scalars(
        select(PasswordResetCode).where(
            PasswordResetCode.user_id == user.id,
            PasswordResetCode.used.is_(False),
        )
    ).all():
        old.used = True

    code = f"{secrets.randbelow(10**6):06d}"
    db.add(
        PasswordResetCode(
            user_id=user.id,
            code_hash=_hash_code(user.id, code),
            expires_at=_now() + timedelta(minutes=CODE_MINUTES),
            created_at=_now(),
        )
    )
    db.commit()

    # The email is sent after the answer, so the request is not slow
    background_tasks.add_task(
        send_reset_code_email, user.email, user.full_name, code, CODE_MINUTES
    )
    return SAME_ANSWER


@router.post("/reset-password")
def reset_password(
    request: ResetPasswordRequest,
    db: Session = Depends(get_db),
):
    wrong = HTTPException(status_code=400, detail="Invalid or expired code.")

    email = str(request.email).strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        raise wrong

    record = _latest_code(db, user.id)
    if (
        record is None
        or record.used
        or _aware(record.expires_at) < _now()
        or record.attempts >= MAX_ATTEMPTS
    ):
        raise wrong

    if not hmac.compare_digest(
        record.code_hash, _hash_code(user.id, request.code)
    ):
        record.attempts += 1
        db.commit()
        raise wrong

    user.password_hash = hash_password(request.new_password)
    record.used = True
    db.commit()
    return {"message": "Password updated. You can log in now."}