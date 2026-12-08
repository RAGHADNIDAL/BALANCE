"""Google identity verification and BALANCE session issuance.

Only public OAuth client IDs are configured here. No Google client secret or
Gemini key is involved in ID-token sign-in.
"""
import os
import secrets

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from google.auth.exceptions import GoogleAuthError, TransportError
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from email_service import send_welcome_email
from models import User
from order_routes import get_db
from schemas import TokenResponse
from security import create_access_token

router = APIRouter(prefix="/auth", tags=["auth"])


def _allowed_client_ids() -> list[str]:
    raw = os.getenv("GOOGLE_CLIENT_IDS", "")
    web_id = os.getenv("GOOGLE_WEB_CLIENT_ID", "").strip()
    return list(dict.fromkeys(value.strip() for value in [web_id, *raw.split(",")] if value.strip()))


@router.get("/google/config")
def google_config():
    """OAuth client IDs are public; credentials and tokens are never returned."""
    return {
        "configured": bool(_allowed_client_ids()),
        "web_client_id": os.getenv("GOOGLE_WEB_CLIENT_ID", "").strip() or None,
    }


class GoogleLoginRequest(BaseModel):
    id_token: str = Field(min_length=20, max_length=4096)
    nonce: str | None = Field(default=None, min_length=16, max_length=256)


def verify_google_identity(request: GoogleLoginRequest) -> dict:
    client_ids = _allowed_client_ids()
    if not client_ids:
        raise HTTPException(503, "Google sign-in is not configured.")
    try:
        claims = google_id_token.verify_oauth2_token(
            request.id_token, google_requests.Request(), audience=None,
        )
    except TransportError:
        raise HTTPException(503, "Google verification is temporarily unavailable.") from None
    except (ValueError, GoogleAuthError):
        raise HTTPException(401, "Invalid Google token.") from None

    if claims.get("aud") not in client_ids:
        raise HTTPException(401, "Invalid Google token.")
    # verify_oauth2_token verifies issuer/signature/expiry. Keep explicit issuer
    # validation here as a second boundary if the verifier is ever changed.
    if claims.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(401, "Invalid Google token.")
    if request.nonce and not secrets.compare_digest(str(claims.get("nonce", "")), request.nonce):
        raise HTTPException(401, "Invalid Google token.")
    email = str(claims.get("email", "")).strip().lower()
    subject = claims.get("sub")
    if not isinstance(subject, str) or not subject or len(subject) > 64 or not email or len(email) > 255 or claims.get("email_verified") is not True:
        raise HTTPException(401, "Your Google email is not verified.")
    return claims


@router.post("/google", response_model=TokenResponse)
def login_with_google(
    request: GoogleLoginRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    claims = verify_google_identity(request)
    google_sub = claims["sub"]
    email = claims["email"].strip().lower()
    user = db.scalar(select(User).where(User.google_sub == google_sub))
    created = False
    if user is None:
        user = db.scalar(select(User).where(User.email == email))
        if user is not None:
            # Never replace another Google identity. Google is authoritative
            # for Gmail/Workspace addresses; other email providers need a
            # separate account-linking flow after password authentication.
            authoritative = email.endswith("@gmail.com") or bool(claims.get("hd"))
            if user.google_sub or not authoritative:
                raise HTTPException(409, "Use your existing sign-in method for this email.")
            user.google_sub = google_sub
        else:
            name = str(claims.get("name") or email.split("@")[0]).strip()
            user = User(full_name=(name or "BALANCE User")[:150], email=email,
                        password_hash=None, auth_provider="google", google_sub=google_sub)
            db.add(user)
            created = True
        try:
            db.commit()
            db.refresh(user)
        except IntegrityError:
            # Simultaneous first sign-ins can race. Reuse only the same
            # verified identity, never an unrelated conflicting email.
            db.rollback()
            user = db.scalar(select(User).where(User.google_sub == google_sub))
            if user is None:
                raise HTTPException(409, "Use your existing sign-in method for this email.") from None
            created = False
    if created:
        background_tasks.add_task(send_welcome_email, user.email, user.full_name)
    return {"access_token": create_access_token(user.id), "token_type": "bearer", "user": user}
