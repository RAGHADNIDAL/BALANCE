"""Login with Google.

How it works (the backend never sees the Google password):
  1. The mobile app signs the user in with Google and receives an
     "ID token" (a signed proof from Google: who the user is).
  2. The app sends only that token to POST /auth/google.
  3. Here we check the token with Google's public keys: the signature,
     the expiry, and that it was made for OUR app (audience).
  4. We find or create the BALANCE user and return our own JWT,
     exactly like /auth/login does. After that, nothing is different.

Settings (.env):
    GOOGLE_CLIENT_IDS=id-for-ios.apps.googleusercontent.com,id-for-web.apps.googleusercontent.com
"""
import os

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from email_service import send_welcome_email
from models import User
from order_routes import get_db
from schemas import TokenResponse
from security import create_access_token

router = APIRouter(prefix="/auth", tags=["auth"])


def _allowed_client_ids() -> list[str]:
    raw = os.getenv("GOOGLE_CLIENT_IDS", "")
    return [item.strip() for item in raw.split(",") if item.strip()]


class GoogleLoginRequest(BaseModel):
    id_token: str = Field(min_length=20, max_length=4096)


@router.post("/google", response_model=TokenResponse)
def login_with_google(
    request: GoogleLoginRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    client_ids = _allowed_client_ids()
    if not client_ids:
        raise HTTPException(
            status_code=503,
            detail="Google sign-in is not configured.",
        )

    # 1. Check the token with Google (signature, expiry, issuer)
    try:
        claims = google_id_token.verify_oauth2_token(
            request.id_token,
            google_requests.Request(),
            audience=None,
        )
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid Google token.")

    # 2. The token must be made for OUR app, not for another app
    if claims.get("aud") not in client_ids:
        raise HTTPException(status_code=401, detail="Invalid Google token.")

    google_sub = claims.get("sub")
    email = str(claims.get("email", "")).strip().lower()

    # 3. We trust only an email that Google has verified
    if not google_sub or not email or not claims.get("email_verified"):
        raise HTTPException(
            status_code=401,
            detail="Your Google email is not verified.",
        )

    # 4. Find the user: first by the Google id, then by the email
    user = db.scalar(select(User).where(User.google_sub == google_sub))

    if user is None:
        user = db.scalar(select(User).where(User.email == email))

        if user is not None:
            # Same person, registered with email before: link the accounts
            user.google_sub = google_sub
        else:
            # A new customer: no password, because Google is the login
            full_name = (claims.get("name") or email.split("@")[0]).strip()
            user = User(
                full_name=full_name[:150],
                email=email,
                password_hash=None,
                auth_provider="google",
                google_sub=google_sub,
            )
            db.add(user)
            background_tasks.add_task(
                send_welcome_email, email, user.full_name
            )

        db.commit()
        db.refresh(user)

    return {
        "access_token": create_access_token(user.id),
        "token_type": "bearer",
        "user": user,
    }