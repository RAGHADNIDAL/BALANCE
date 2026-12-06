"""Make one account an admin (run once, from the backend folder).

    python make_admin.py you@example.com          -> becomes admin
    python make_admin.py you@example.com --remove -> back to a normal user
"""
import sys

from sqlalchemy import select
from database import SessionLocal
from models import User


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python make_admin.py EMAIL [--remove]")
        return

    email = sys.argv[1].strip().lower()
    role = "user" if "--remove" in sys.argv else "admin"

    db = SessionLocal()
    try:
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            print(f"No account with the email {email}")
            return
        user.role = role
        db.commit()
        print(f"{user.full_name} ({user.email}) is now: {role}")
    finally:
        db.close()


if __name__ == "__main__":
    main()