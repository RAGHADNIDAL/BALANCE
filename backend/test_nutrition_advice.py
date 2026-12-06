"""Tests for the food advice in the InBody report.

Safe to run anywhere: in-memory SQLite, no PostgreSQL, no AI.

Run:  python test_nutrition_advice.py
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
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
fake_database = types.ModuleType("database")
fake_database.engine = engine
fake_database.SessionLocal = SessionLocal
sys.modules["database"] = fake_database

fake_security = types.ModuleType("security")
fake_security.hash_password = lambda v: v
fake_security.verify_password = lambda a, b: True
fake_security.create_access_token = lambda *a, **k: "token"
fake_security.decode_access_token = lambda t: 1
sys.modules["security"] = fake_security

import main  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from inbody_report import build_report  # noqa: E402
from models import Base, Category, Product  # noqa: E402
from nutrition_advice import choose_focus, recommend_products  # noqa: E402

Base.metadata.create_all(engine)

passed = 0


def check(name, condition):
    global passed
    assert condition, f"FAILED: {name}"
    passed += 1
    print(f"  ok  {name}")


def values(**changes):
    data = {
        "weight_kg": 82, "muscle_kg": 34, "fat_percent": 27,
        "right_arm": 100, "left_arm": 100, "trunk": 100,
        "right_leg": 100, "left_leg": 100,
    }
    data.update(changes)
    return data


# ---- 1) what the person needs ----------------------------------------
check("build muscle -> protein",
      choose_focus(build_report(values(), "male", "build_muscle")) == "protein")
check("lose fat -> protein",
      choose_focus(build_report(values(), "male", "lose_fat")) == "protein")
check("maintain, balanced body -> balance",
      choose_focus(build_report(values(fat_percent=15), "male", "maintain")) == "balance")
check("maintain, weak arm -> protein",
      choose_focus(build_report(values(fat_percent=15, left_arm=80), "male", "maintain")) == "protein")
check("very low body fat -> energy",
      choose_focus(build_report(values(fat_percent=5), "male", "maintain")) == "energy")

# ---- 2) the store -----------------------------------------------------
with SessionLocal() as db:
    cat = Category(name="Meals", slug="meals")
    db.add(cat)
    db.flush()

    def add(name, calories, protein, available=True, with_macros=True):
        db.add(Product(
            category_id=cat.id, name=name, price=4.5,
            calories=calories if with_macros else None,
            protein_g=protein if with_macros else None,
            is_available=available,
        ))

    add("Chicken Rice Bowl", 480, 42)
    add("Greek Yogurt Bowl", 250, 17)
    add("Tuna Sandwich", 420, 30)
    add("Brownie", 190, 3)
    add("Mass Plate", 900, 50)
    add("Green Salad", 200, 8)
    add("Old Steak", 400, 60, available=False)
    add("Mystery Meal", 0, 0, with_macros=False)
    db.commit()

with SessionLocal() as db:
    lose = recommend_products(db, build_report(values(), "male", "lose_fat"))
    names = [p["name"] for p in lose["products"]]

    check("headline says protein", lose["headline"] == "Your body needs more protein.")
    check("reason gives the daily protein target",
          f"{lose['daily']['protein_g']} g of protein" in lose["reason"])
    check("daily targets come from the report",
          lose["daily"]["calories"] > 0 and lose["per_meal"]["protein_g"] > 0)
    check("low-protein food is left out", "Brownie" not in names and "Green Salad" not in names)
    check("unavailable product is left out", "Old Steak" not in names)
    check("product without nutrition is left out", "Mystery Meal" not in names)
    check("cutting fat: huge meal is left out", "Mass Plate" not in names)
    check("every pick has at least 15 g protein",
          all(p["protein_g"] >= 15 for p in lose["products"]))
    density = [p["protein_g"] / p["calories"] for p in lose["products"]]
    check("cutting fat: leanest protein first", density == sorted(density, reverse=True))
    check("highlight text", lose["products"][0]["highlight"].startswith("+"))
    check("protein share is a percent of the day",
          0 < lose["products"][0]["protein_share_percent"] <= 100)

    build = recommend_products(db, build_report(values(), "male", "build_muscle"))
    check("building muscle: most protein first",
          build["products"][0]["name"] == "Mass Plate"
          or build["products"][0]["protein_g"] == max(p["protein_g"] for p in build["products"]))
    check("building muscle: at most 6 picks", len(build["products"]) <= 6)

    energy = recommend_products(db, build_report(values(fat_percent=5), "male", "maintain"))
    check("energy: headline", energy["headline"] == "Your body needs more energy.")
    check("energy: highlight shows calories", "kcal" in energy["products"][0]["highlight"])

    balance = recommend_products(db, build_report(values(fat_percent=15), "male", "maintain"))
    check("balance: headline", balance["headline"] == "Your nutrition looks balanced.")

    weak = recommend_products(db, build_report(values(fat_percent=15, left_arm=80), "male", "maintain"))
    check("reason names the weak part", "left arm" in weak["reason"])

    again = recommend_products(db, build_report(values(), "male", "lose_fat"))
    check("same input gives the same advice", again == lose)

# nothing fits the strict rules: still shows the best protein sources
with SessionLocal() as db:
    db.query(Product).delete()
    db.add(Product(category_id=1, name="Only Brownie", price=2, calories=190,
                   protein_g=3, is_available=True))
    db.commit()
    r = recommend_products(db, build_report(values(), "male", "lose_fat"))
    check("falls back to what exists", [p["name"] for p in r["products"]] == ["Only Brownie"])
    db.query(Product).delete()
    db.commit()
    r = recommend_products(db, build_report(values(), "male", "lose_fat"))
    check("empty store gives an empty list", r["products"] == [])

# ---- 3) the real endpoint ---------------------------------------------
with SessionLocal() as db:
    db.add(Product(category_id=1, name="Chicken Rice Bowl", price=4.5,
                   calories=480, protein_g=42, is_available=True))
    db.commit()

client = TestClient(main.app)
r = client.post("/inbody/report", json={"values": values(), "sex": "male", "goal": "lose_fat"})
check("endpoint answers 200", r.status_code == 200)
body = r.json()
check("old report fields are still there",
      "segments" in body and "nutrition" in body and "exercises" in body)
check("report now carries recommendations",
      body["recommendations"]["products"][0]["name"] == "Chicken Rice Bowl")
r = client.post("/inbody/report", json={"values": values(), "sex": "robot", "goal": "lose_fat"})
check("bad input is still 400", r.status_code == 400)

print(f"\nRESULT: ALL {passed} TESTS PASSED")