"""Test GET /products returns what the meals page needs.

Safe to run anywhere: in-memory SQLite, no PostgreSQL, no Gemini.
Run:  python test_products.py
"""
import os
import sys
import types
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
os.environ.setdefault("GEMINI_API_KEY", "test-key")

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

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
fake_security.decode_access_token = lambda t: None
sys.modules["security"] = fake_security

import main
import seed_meals
from fastapi.testclient import TestClient
from models import Base, Category, Product

Base.metadata.create_all(engine)
seed_meals.main()

with SessionLocal() as s:
    cat = Category(name="Healthy Desserts", slug="healthy-desserts")
    s.add(cat)
    s.flush()
    s.add(Product(category_id=cat.id, name="Brownie", price=2.75,
                  calories=190, is_available=True,
                  image_url="/product-images/brownie.png"))
    s.commit()

rows = TestClient(main.app).get("/products").json()
assert rows, "no products returned"
for r in rows:
    for key in ("category_slug", "meal_type", "image_url", "customizable"):
        assert key in r, f"missing {key}"

brownie = next(r for r in rows if r["name"] == "Brownie")
assert brownie["category_slug"] == "healthy-desserts"
assert brownie["image_url"] == "/product-images/brownie.png"
assert brownie["customizable"] is False

tuna = [r for r in rows if "Tuna" in r["name"]]
assert tuna and all(r["customizable"] for r in tuna)
assert all(r["meal_type"] for r in tuna)
print("OK: /products has slug, meal_type, image_url, customizable")
