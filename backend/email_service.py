"""Sending emails (Gmail SMTP by default).

The settings come from the .env file:
    SMTP_HOST=smtp.gmail.com
    SMTP_PORT=587
    SMTP_USER=yourproject@gmail.com
    SMTP_PASSWORD=16-letter-app-password
    MAIL_FROM_NAME=BALANCE

If they are missing, nothing is sent and the email is printed in the
terminal instead, so you can still test the app while developing.
"""
import os
import smtplib
import ssl
from email.message import EmailMessage

from dotenv import load_dotenv

load_dotenv()

DEEP = "#1E3A2E"
CREAM = "#C7CBB8"
BACKGROUND = "#F2F3EA"


def _settings() -> dict:
    return {
        "host": os.getenv("SMTP_HOST", "smtp.gmail.com"),
        "port": int(os.getenv("SMTP_PORT", "587")),
        "user": os.getenv("SMTP_USER", ""),
        "password": os.getenv("SMTP_PASSWORD", ""),
        "from_name": os.getenv("MAIL_FROM_NAME", "BALANCE"),
    }


def is_configured() -> bool:
    settings = _settings()
    return bool(settings["user"] and settings["password"])


def send_email(to: str, subject: str, text: str, html: str | None = None) -> bool:
    """Send one email. Returns True if it was sent.

    It never raises: it runs in the background after the API has already
    answered, so a mail problem must not break the request.
    """
    settings = _settings()

    if not is_configured():
        print("\n[EMAIL not configured - printing instead of sending]")
        print(f"To: {to}\nSubject: {subject}\n{text}\n")
        return False

    message = EmailMessage()
    message["From"] = f"{settings['from_name']} <{settings['user']}>"
    message["To"] = to
    message["Subject"] = subject
    message.set_content(text)
    if html:
        message.add_alternative(html, subtype="html")

    try:
        with smtplib.SMTP(settings["host"], settings["port"], timeout=20) as server:
            server.starttls(context=ssl.create_default_context())
            server.login(settings["user"], settings["password"])
            server.send_message(message)
        return True
    except Exception as error:
        print("Email failed:", repr(error))
        return False


def _page(title: str, body_html: str) -> str:
    return f"""\
<div style="background:{BACKGROUND};padding:24px;font-family:Arial,sans-serif;">
  <div style="max-width:440px;margin:0 auto;background:#ffffff;border-radius:18px;overflow:hidden;">
    <div style="background:{DEEP};padding:20px;text-align:center;">
      <span style="color:#ffffff;font-size:22px;letter-spacing:3px;font-family:Georgia,serif;">BALANCE</span>
    </div>
    <div style="padding:26px;color:#0F1F17;font-size:15px;line-height:1.6;">
      <h2 style="margin:0 0 12px 0;font-family:Georgia,serif;color:{DEEP};">{title}</h2>
      {body_html}
    </div>
  </div>
</div>"""


def send_reset_code_email(to: str, name: str, code: str, minutes: int = 10) -> bool:
    first_name = (name or "there").split()[0]
    text = (
        f"Hi {first_name},\n\n"
        f"Your BALANCE password reset code is: {code}\n"
        f"It expires in {minutes} minutes.\n\n"
        "If you did not ask for this, you can ignore this email."
    )
    html = _page(
        "Reset your password",
        f"<p>Hi {first_name},</p>"
        "<p>Use this code in the app to choose a new password:</p>"
        f'<p style="font-size:34px;letter-spacing:8px;font-weight:bold;'
        f'text-align:center;background:{BACKGROUND};border-radius:12px;'
        f'padding:14px;color:{DEEP};">{code}</p>'
        f"<p>It expires in {minutes} minutes.</p>"
        '<p style="color:#6B7F67;font-size:13px;">If you did not ask for this, '
        "you can safely ignore this email.</p>",
    )
    return send_email(to, "Your BALANCE password reset code", text, html)


def send_welcome_email(to: str, name: str) -> bool:
    first_name = (name or "there").split()[0]
    text = (
        f"Welcome to BALANCE, {first_name}!\n\n"
        "Your account is ready. Browse healthy meals, ask the AI assistant, "
        "or upload your InBody result to get a plan made for you."
    )
    html = _page(
        f"Welcome, {first_name}!",
        "<p>Your BALANCE account is ready.</p>"
        "<p>Browse healthy meals, ask the AI assistant, or upload your "
        "InBody result to get a plan made for you.</p>",
    )
    return send_email(to, "Welcome to BALANCE", text, html)