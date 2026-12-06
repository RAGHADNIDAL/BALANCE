"""Tests for the permanent chat memory.
 
Uses an in-memory SQLite database and fake Gemini functions, so it
never touches PostgreSQL or the real API.
 
Run:  python test_chat_memory.py
"""
import os
import sys
import types
from pathlib import Path
 
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
 
os.environ.setdefault("GEMINI_API_KEY", "test-key")
 
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402
 
engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
SessionLocal = sessionmaker(
    bind=engine, autoflush=False, expire_on_commit=False
)
 
fake_database = types.ModuleType("database")
fake_database.engine = engine
fake_database.SessionLocal = SessionLocal
sys.modules["database"] = fake_database
 
# A fake token is just the user id as text ("1", "2"...)
fake_security = types.ModuleType("security")
fake_security.hash_password = lambda value: value
fake_security.verify_password = lambda a, b: True
fake_security.create_access_token = lambda *a, **k: "token"
fake_security.decode_access_token = (
    lambda token: int(token) if token.isdigit() else None
)
sys.modules["security"] = fake_security
 
import ai_service  # noqa: E402
import main  # noqa: E402
import seed_meals  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from models import Base, ChatMessage, User  # noqa: E402
 
Base.metadata.create_all(engine)
seed_meals.main()
 
with SessionLocal() as session:
    for name in ("Ana", "Omar"):
        session.add(
            User(
                full_name=name,
                email=f"{name.lower()}@example.com",
                password_hash="x",
            )
        )
    session.commit()
 
# ---- fake Gemini ------------------------------------------------------
seen_history: list = []
state = {"fail": None}
 
 
def fake_understand(message, history=None):
    seen_history.append(history)
    if state["fail"]:
        raise state["fail"]
    return ai_service.FoodRequest(
        intent=ai_service.Intent.product_search, search_terms=[]
    )
 
 
def fake_select(message, products, history=None):
    return [p["id"] for p in products if "Tuna" in p["name"]][:2]
 
 
main.understand_food_request = fake_understand
main.select_matching_products = fake_select
main.generate_chat_reply = lambda *a, **k: "here are your meals"
main.generate_general_reply = lambda *a, **k: "general"
 
 
def failing_composer(message, products):
    raise RuntimeError("no Gemini in tests")
 
 
main.compose_a2ui = failing_composer
 
client = TestClient(main.app)
ANA = {"Authorization": "Bearer 1"}
OMAR = {"Authorization": "Bearer 2"}
 
failures = 0
 
 
def check(label, condition):
    global failures
    print(f"[{'OK' if condition else 'FAIL'}] {label}")
    if not condition:
        failures += 1
 
 
def send(text, headers=None, history=None):
    return client.post(
        "/chat/message",
        json={"message": text, "history": history or []},
        headers=headers or {},
    )
 
 
def count(user_id):
    with SessionLocal() as session:
        return (
            session.query(ChatMessage)
            .filter(ChatMessage.user_id == user_id)
            .count()
        )
 
 
# 1) a guest still works and nothing is stored
response = send("بدي سلطة تونا")
check("guest: chat works", response.status_code == 200)
check("guest: nothing saved", count(1) == 0 and count(2) == 0)
check("guest: history needs login",
      client.get("/chat/history").status_code in (401, 403))
check("invalid token: history refused", client.get(
    "/chat/history", headers={"Authorization": "Bearer abc"}
).status_code == 401)
 
# 2) a logged-in user: the exchange is saved
response = send("بدي سلطة تونا", ANA)
check("user: chat works", response.status_code == 200)
check("user: 2 rows saved (question + answer)", count(1) == 2)
 
history = client.get("/chat/history", headers=ANA).json()["messages"]
check("history: 2 messages", len(history) == 2)
check("history: order user then assistant",
      [m["role"] for m in history] == ["user", "assistant"])
check("history: question text kept", history[0]["text"] == "بدي سلطة تونا")
check("history: answer text kept", history[1]["text"] == "here are your meals")
check("history: cards restored", len(history[1]["a2ui"]) > 0
      and len(history[1]["ui"]) > 0)
 
# 3) context for Gemini comes from the database
seen_history.clear()
send("والثانية؟", ANA, history=[{"role": "user", "text": "FAKE", "shown_products": []}])
context = seen_history[-1]
check("prompt context: previous question is there",
      any(item["text"] == "بدي سلطة تونا" for item in context))
check("prompt context: shown products are there",
      any(item["shown_products"] for item in context))
check("prompt context: client-sent history ignored",
      not any(item["text"] == "FAKE" for item in context))
check("now 4 rows", count(1) == 4)
 
# 4) users cannot see each other's messages
other = client.get("/chat/history", headers=OMAR).json()["messages"]
check("isolation: Omar sees nothing of Ana", other == [])
send("مرحبا", OMAR)
check("isolation: Omar has his own 2 rows", count(2) == 2)
check("isolation: Ana still has 4", count(1) == 4)
 
# 5) a failed answer is never saved
state["fail"] = RuntimeError("429 RESOURCE_EXHAUSTED")
response = send("بدي غدا", ANA)
state["fail"] = None
check("failure: HTTP 200 with a friendly text",
      response.status_code == 200 and "مشغولة" in response.json()["text"])
check("failure: nothing saved", count(1) == 4)
 
# 6) limit
many = client.get("/chat/history?limit=2", headers=ANA).json()["messages"]
check("limit=2 returns the last 2", len(many) == 2
      and many[-1]["role"] == "assistant")
 
# 7) new conversation clears only the caller's messages
cleared = client.post("/chat/clear", headers=ANA)
check("clear: deleted 4", cleared.json() == {"deleted": 4})
check("clear: Ana empty", client.get(
    "/chat/history", headers=ANA).json()["messages"] == [])
check("clear: Omar untouched", count(2) == 2)
check("clear needs login",
      client.post("/chat/clear").status_code in (401, 403))
 
# 8) memory failure must not break the chat
original = main.save_exchange
 
 
def broken_save(*args, **kwargs):
    raise RuntimeError("database is full")
 
 
main.save_exchange = broken_save
response = send("بدي سلطة تونا", ANA)
main.save_exchange = original
check("save error: chat still answers",
      response.status_code == 200 and response.json()["text"] == "here are your meals")
 
# 9) empty messages are not saved
before = count(1)
send("   ", ANA)
check("empty message not saved", count(1) == before)
 
print("\nRESULT:", "ALL TESTS PASSED" if failures == 0 else f"{failures} FAILED")
sys.exit(1 if failures else 0)
 
