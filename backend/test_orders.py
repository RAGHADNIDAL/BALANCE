"""Tests for orders: creating, server-side prices, tracking, privacy.

Safe to run anywhere: in-memory SQLite and a fake clock, no PostgreSQL.

Run:  python test_orders.py
"""
import os
import sys
import types
from datetime import datetime, timedelta, timezone
from decimal import Decimal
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

# token "token-<id>" means user <id>
fake_security = types.ModuleType("security")
fake_security.hash_password = lambda v: v
fake_security.verify_password = lambda a, b: True
fake_security.create_access_token = lambda *a, **k: "token"
fake_security.decode_access_token = (
    lambda t: int(t.split("-")[1]) if t.startswith("token-") else None
)
sys.modules["security"] = fake_security

import main  # noqa: E402
import order_routes  # noqa: E402
import seed_meals  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from models import (  # noqa: E402
    Base, Category, Ingredient, Product, ProductIngredient, User,
)
from sqlalchemy import select  # noqa: E402

Base.metadata.create_all(engine)
seed_meals.main()  # tuna meals with ingredients

with SessionLocal() as db:
    for i in (1, 2):
        db.add(User(full_name=f"User {i}", email=f"u{i}@test.com",
                    password_hash="x"))
    cat = Category(name="Healthy Desserts", slug="healthy-desserts")
    db.add(cat)
    db.flush()
    db.add(Product(category_id=cat.id, name="Brownie", price=2.75,
                   calories=190, is_available=True))
    db.add(Product(category_id=cat.id, name="Old Cake", price=3.00,
                   calories=250, is_available=False))
    db.commit()
    brownie_id = db.scalar(select(Product.id).where(Product.name == "Brownie"))
    cake_id = db.scalar(select(Product.id).where(Product.name == "Old Cake"))
    tuna = db.scalar(select(Product).where(Product.name.like("%Tuna%")))
    tuna_id, tuna_price = tuna.id, Decimal(str(tuna.price))
    link, ing = db.execute(
        select(ProductIngredient, Ingredient)
        .join(Ingredient, ProductIngredient.ingredient_id == Ingredient.id)
        .where(ProductIngredient.product_id == tuna_id)
    ).first()
    ing_id, ing_max = ing.id, link.max_portions

client = TestClient(main.app)
U1 = {"Authorization": "Bearer token-1"}
U2 = {"Authorization": "Bearer token-2"}

# ---- fake clock ------------------------------------------------------
clock = {"now": datetime(2026, 11, 14, 12, 0, 0, tzinfo=timezone.utc)}
order_routes._now = lambda: clock["now"]


def body(**changes):
    data = {
        "items": [{"product_id": brownie_id, "quantity": 2}],
        "payment_method": "cash",
        "delivery_address": "Abdoun, Amman, Street 12",
        "phone": "+962 79 123 4567",
    }
    data.update(changes)
    return data


passed = 0


def check(name, condition):
    global passed
    assert condition, f"FAILED: {name}"
    passed += 1
    print(f"  ok  {name}")


# 1) the router is part of the real app
check("router registered in main",
      "/orders" in main.app.openapi()["paths"]
      and "/orders/{order_id}" in main.app.openapi()["paths"])

# 2) login is required
r = client.post("/orders", json=body())
check("no token is rejected", r.status_code in (401, 403))
r = client.get("/orders", headers={"Authorization": "Bearer bad"})
check("bad token is rejected", r.status_code == 401)

# 3) create an order: the SERVER works out the money
r = client.post("/orders", json=body(), headers=U1)
check("create order -> 201", r.status_code == 201)
o = r.json()
check("subtotal = 2 x 2.75", o["subtotal"] == "5.50")
check("delivery fee 1.00", o["delivery_fee"] == "1.00")
check("total 6.50", o["total"] == "6.50")
check("starts as confirmed", o["status"] == "confirmed" and o["stage_index"] == 0)
check("one event so far", len(o["events"]) == 1)
check("no driver yet", o["driver"] is None)
order_id = o["id"]

# 4) a price sent by the phone is ignored
tampered = body()
tampered["items"][0]["price"] = 0.01
tampered["total"] = 0.01
r = client.post("/orders", json=tampered, headers=U1)
check("phone price ignored", r.json()["total"] == "6.50")

# 5) customized meal: price comes from the ingredients table
r = client.post(
    "/orders",
    json=body(items=[{"product_id": tuna_id, "quantity": 1,
                      "portions": {ing_id: ing_max}}]),
    headers=U1,
)
check("customized order ok", r.status_code == 201)
expected = client.post(
    f"/meals/{tuna_id}/customize", json={"portions": {ing_id: ing_max}}
).json()["totals"]["price"]
check("customized price = server calculation",
      Decimal(r.json()["items"][0]["unit_price"]) == Decimal(str(expected)))
check("marked as customized", r.json()["items"][0]["customized"] is True)

r = client.post(
    "/orders",
    json=body(items=[{"product_id": tuna_id, "quantity": 1,
                      "portions": {ing_id: ing_max + 5}}]),
    headers=U1,
)
check("too many portions -> 422", r.status_code == 422)
r = client.post(
    "/orders",
    json=body(items=[{"product_id": tuna_id, "quantity": 1,
                      "portions": {999999: 1}}]),
    headers=U1,
)
check("unknown ingredient -> 422", r.status_code == 422)

# 6) bad input
check("unknown meal -> 404",
      client.post("/orders", json=body(items=[{"product_id": 999999, "quantity": 1}]),
                  headers=U1).status_code == 404)
check("unavailable meal -> 404",
      client.post("/orders", json=body(items=[{"product_id": cake_id, "quantity": 1}]),
                  headers=U1).status_code == 404)
check("empty cart -> 422",
      client.post("/orders", json=body(items=[]), headers=U1).status_code == 422)
check("quantity 0 -> 422",
      client.post("/orders", json=body(items=[{"product_id": brownie_id, "quantity": 0}]),
                  headers=U1).status_code == 422)
check("quantity 99 -> 422",
      client.post("/orders", json=body(items=[{"product_id": brownie_id, "quantity": 99}]),
                  headers=U1).status_code == 422)
check("bad phone -> 422",
      client.post("/orders", json=body(phone="abc"), headers=U1).status_code == 422)
check("blank address -> 422",
      client.post("/orders", json=body(delivery_address="      "),
                  headers=U1).status_code == 422)
check("bad payment method -> 422",
      client.post("/orders", json=body(payment_method="bitcoin"),
                  headers=U1).status_code == 422)
check("bad latitude -> 422",
      client.post("/orders", json=body(delivery_lat=123), headers=U1).status_code == 422)

# 7) privacy: other users cannot see or cancel my order
check("other user cannot read -> 404",
      client.get(f"/orders/{order_id}", headers=U2).status_code == 404)
check("other user cannot cancel -> 404",
      client.post(f"/orders/{order_id}/cancel", headers=U2).status_code == 404)
check("other user's list is empty", client.get("/orders", headers=U2).json() == [])
mine = client.get("/orders", headers=U1).json()
check("my list has my orders, newest first",
      len(mine) == 3 and mine[0]["id"] > mine[-1]["id"])

# 8) tracking follows the clock
start = clock["now"]


def at(seconds):
    clock["now"] = start + timedelta(seconds=seconds)
    return client.get(f"/orders/{order_id}", headers=U1).json()


check("t+5s still confirmed", at(5)["status"] == "confirmed")
check("t+20s preparing", at(20)["status"] == "preparing")
t = at(80)
check("t+80s picked_up", t["status"] == "picked_up")
check("driver assigned at pickup", t["driver"] is not None and t["driver"]["plate"])
driver = t["driver"]
check("t+100s on_the_way", at(100)["status"] == "on_the_way")
check("same driver all the way", at(100)["driver"] == driver)
t = at(300)
check("t+300s delivered", t["status"] == "delivered")
check("no minutes left when delivered", t["minutes_left"] == 0)
check("5 events, in order",
      [e["status"] for e in t["events"]]
      == ["confirmed", "preparing", "picked_up", "on_the_way", "delivered"])
check("event times are the stage times, not 'now'",
      t["events"][1]["at"].startswith("2026-11-14T12:00:15"))
check("asking again does not repeat events", len(at(400)["events"]) == 5)
check("minutes_left counts down",
      (lambda a, b: a >= b)(
          client.post("/orders", json=body(), headers=U1).json()["minutes_left"],
          1))

# 9) cancelling
clock["now"] = start + timedelta(seconds=1000)
new = client.post("/orders", json=body(), headers=U1).json()
nid = new["id"]
c = client.post(f"/orders/{nid}/cancel", headers=U1)
check("cancel while confirmed", c.status_code == 200 and c.json()["status"] == "cancelled")
check("cancelled order does not advance",
      (clock.update(now=clock["now"] + timedelta(seconds=500)) or True)
      and client.get(f"/orders/{nid}", headers=U1).json()["status"] == "cancelled")
check("cancel twice -> 409",
      client.post(f"/orders/{nid}/cancel", headers=U1).status_code == 409)

clock["now"] = start + timedelta(seconds=2000)
late = client.post("/orders", json=body(), headers=U1).json()["id"]
clock["now"] += timedelta(seconds=100)
check("cannot cancel after pickup -> 409",
      client.post(f"/orders/{late}/cancel", headers=U1).status_code == 409)

print(f"\nRESULT: ALL {passed} TESTS PASSED")