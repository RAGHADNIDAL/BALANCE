"""Tests for intent routing in /chat/message.
 
Safe to run anywhere: it uses an in-memory SQLite database and fake
Gemini functions, so it never touches PostgreSQL or the real API.
 
Run:  python test_chat_routing.py
"""
import json
import os
import sys
import types
from pathlib import Path
 
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
 
os.environ.setdefault("GEMINI_API_KEY", "test-key")
 
# ---- fake "database" module: SQLite in memory -----------------------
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
 
# ---- fake "security" module (the password library may be missing) ---
fake_security = types.ModuleType("security")
fake_security.hash_password = lambda value: value
fake_security.verify_password = lambda a, b: True
fake_security.create_access_token = lambda *a, **k: "token"
fake_security.decode_access_token = lambda token: None
sys.modules["security"] = fake_security
 
import ai_service  # noqa: E402
import chat_router  # noqa: E402
import main  # noqa: E402
import seed_meals  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from jsonschema import Draft202012Validator  # noqa: E402
from models import Base, Category, Product  # noqa: E402
from referencing import Registry, Resource  # noqa: E402
 
Base.metadata.create_all(engine)
seed_meals.main()  # 4 customizable tuna meals + their category
 
# One old product without ingredients (cannot be customized)
with SessionLocal() as session:
    category = Category(name="Healthy Desserts", slug="healthy-desserts")
    session.add(category)
    session.flush()
    session.add(
        Product(
            category_id=category.id,
            name="Protein Brownie",
            description="Fudgy brownie - demo product",
            price=2.75,
            calories=190,
            is_available=True,
        )
    )
    session.commit()
 
# ---- fake Gemini functions ------------------------------------------
calls = {"select": 0, "general": 0, "reply": 0}
state = {"intent": ai_service.Intent.product_search, "fail": None}
reply_facts: list[list[dict]] = []
 
 
def fake_understand(message, history=None):
    if state["fail"]:
        raise state["fail"]
    return ai_service.FoodRequest(intent=state["intent"], search_terms=[])
 
 
def fake_select(message, products, history=None):
    calls["select"] += 1
    return [p["id"] for p in products if "Tuna" in p["name"]][:2]
 
 
def fake_reply(message, found, history=None, products=None):
    calls["reply"] += 1
    reply_facts.append(products or [])
    return "reply text"
 
 
def fake_general(message, history=None, intent="general_question"):
    calls["general"] += 1
    return f"general:{intent}"
 
 
main.understand_food_request = fake_understand
main.select_matching_products = fake_select
main.generate_chat_reply = fake_reply
main.generate_general_reply = fake_general
 
 
def failing_composer(message, products):
    raise RuntimeError("no Gemini in tests")
 
 
main.compose_a2ui = failing_composer  # forces the fixed-template fallback
 
client = TestClient(main.app)
 
# ---- A2UI schema validator -------------------------------------------
BASE = "https://a2ui.org/specification/v0_9/"
 
 
def load(name):
    return json.loads((HERE / name).read_text(encoding="utf-8"))
 
 
server = load("server_to_client.json")
catalog = load("catalog.json")
common = load("common_types.json")
registry = Registry()
for uri, doc in [
    (BASE + "server_to_client.json", server),
    (BASE + "common_types.json", common),
    (BASE + "catalogs/basic/catalog.json", catalog),
    (BASE + "catalog.json", catalog),
]:
    registry = registry.with_resource(uri, Resource.from_contents(doc))
validator = Draft202012Validator(server, registry=registry)
 
failures = 0
 
 
def check(label, condition):
    global failures
    print(f"[{'OK' if condition else 'FAIL'}] {label}")
    if not condition:
        failures += 1
 
 
def post(message, history=None):
    response = client.post(
        "/chat/message",
        json={"message": message, "history": history or []},
    )
    return response
 
 
def reset():
    for key in calls:
        calls[key] = 0
    reply_facts.clear()
    state["intent"] = ai_service.Intent.product_search
    state["fail"] = None
 
 
# 1) browse_catalog: whole store, no Gemini after the classification
reset()
state["intent"] = ai_service.Intent.browse_catalog
response = post("اعرضلي كل منتجات المتجر")
body = response.json()
check("browse: HTTP 200", response.status_code == 200)
check("browse: no product selection call", calls["select"] == 0)
check("browse: no reply call", calls["reply"] == 0)
check("browse: Arabic text from the server", "5 منتجاً" in body["text"])
check("browse: a2ui has 3 messages", len(body["a2ui"]) == 3)
check("browse: schema valid", all(
    not list(validator.iter_errors(m)) for m in body["a2ui"]
))
components = body["a2ui"][1]["updateComponents"]["components"]
ids = {c["id"] for c in components}
names = body["a2ui"][2]["updateDataModel"]["value"]["products"]
check("browse: all 5 products listed", len(names) == 5)
check("browse: has the old product", any(
    p["name"] == "Protein Brownie" for p in names
))
customize = [c for c in components if c["id"].startswith("customize_p")
             and c["component"] == "Button"]
check("browse: 4 customize buttons (only tuna meals)", len(customize) == 4)
adds = [c for c in components if c["id"].startswith("p")
        and c["id"].endswith("_add") and c["component"] == "Button"]
check("browse: one add button per product", len(adds) == 5)
check("browse: all ids unique", len(ids) == len(components))
referenced = set()
for c in components:
    for key in ("child",):
        if isinstance(c.get(key), str):
            referenced.add(c[key])
    referenced.update(c.get("children", []))
check("browse: no missing component ids", referenced <= ids)
 
# English browse
reset()
state["intent"] = ai_service.Intent.browse_catalog
body = post("show me everything").json()
check("browse English text", body["text"].startswith("Here is everything"))
 
# 2) general question: text only, no products, no cards
reset()
state["intent"] = ai_service.Intent.general_question
body = post("احكيلي عن البطاطا").json()
check("general: text from the general reply",
      body["text"] == "general:general_question")
check("general: no cards", body["a2ui"] == [] and body["ui"] == [])
check("general: no product selection", calls["select"] == 0)
 
# 3) chitchat
reset()
state["intent"] = ai_service.Intent.chitchat
body = post("مرحبا").json()
check("chitchat: short reply", body["text"] == "general:chitchat")
check("chitchat: no cards", body["a2ui"] == [])
 
# 4) product search: full pipeline, reply knows what is customizable
reset()
body = post("بدي سلطة تونا").json()
check("search: selection ran", calls["select"] == 1)
check("search: cards shown", len(body["a2ui"]) > 0)
check("search: reply facts mark customizable",
      reply_facts and all(p.get("customizable") for p in reply_facts[0]))
all_components = [
    c for m in body["a2ui"] if "updateComponents" in m
    for c in m["updateComponents"]["components"]
]
check("search: real customize button present", any(
    c["id"].startswith("customize_") and c["component"] == "Button"
    for c in all_components
))
 
# 5) Gemini down (spending cap): no HTTP 500
reset()
state["fail"] = RuntimeError("429 RESOURCE_EXHAUSTED spending cap")
response = post("بدي سلطة")
check("outage: HTTP 200 not 500", response.status_code == 200)
check("outage: friendly Arabic text", "مشغولة" in response.json()["text"])
 
reset()
state["fail"] = RuntimeError("429 RESOURCE_EXHAUSTED spending cap")
body = post("show me all products").json()
check("outage: browse still works without AI", len(body["a2ui"]) == 3)
 
reset()
state["fail"] = RuntimeError("network down")
response = post("hello")
check("outage English: friendly text",
      response.status_code == 200 and "try again" in response.json()["text"])
 
# 6) keyword fallback must not treat filtered requests as browsing
for text, expected in [
    ("اعرضلي كل المنتجات", True),
    ("كل الوجبات", True),
    ("المنيو", True),
    ("شو عندكم", True),
    ("show me all products", True),
    ("what do you have", True),
    ("menu", True),
    ("كل الوجبات الي فيها بروتين", False),
    ("show me all meals with protein", False),
    ("بدي وجبة غدا", False),
]:
    check(
        f"fallback regex: {text!r} -> {expected}",
        chat_router.looks_like_browse_request(text) == expected,
    )
 
# 7) empty message still handled
reset()
body = post("   ").json()
check("empty message", body["a2ui"] == [] and calls["select"] == 0)
 
print("\nRESULT:", "ALL TESTS PASSED" if failures == 0 else f"{failures} FAILED")
sys.exit(1 if failures else 0)
 
