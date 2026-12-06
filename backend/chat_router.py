"""Helpers for the chat endpoint: intent routing, browsing, errors.
 
Intent routing: the first Gemini call also tells us WHAT the customer
wants (product_search, browse_catalog, general_question, chitchat).
This file holds everything that does not need the AI:
  - the full-catalog answer (database + fixed template),
  - a keyword fallback for "show everything" when Gemini is down,
  - friendly error messages instead of an HTTP 500.
"""
import re
 
from sqlalchemy import select
from sqlalchemy.orm import Session
 
from a2ui_builder import has_arabic
from catalog_builder import build_catalog_a2ui
from models import Category, Product, ProductIngredient
 
# Safety limit so one answer never becomes huge
MAX_BROWSE_PRODUCTS = 100
 
# Used ONLY when Gemini cannot be reached (for example a spending cap).
# Normal routing is done by Gemini, so "all meals with protein" is a
# product search and not a full-store listing.
_BROWSE_PATTERNS = [
    re.compile(
        r"(كل|جميع|كافة|كافه)\s*(ال)?"
        r"(منتجات|وجبات|اصناف|أصناف|اكل|أكل|اشي|أشي)"
        r"\s*(الي|اللي|التي)?\s*(عندكم|في\s*المتجر|بالمتجر|في\s*الستور)?\s*$"
    ),
    re.compile(r"(المنيو|المينيو|قائمة\s*الطعام|القائمة\s*كاملة)"),
    re.compile(r"(شو|ايش|إيش|وش)\s*(في\s*)?(عندكم|بتبيعو|بتبيعوا)"),
    re.compile(
        r"^\s*(show|list|display)?\s*(me\s*)?"
        r"(all|every)\s*(the\s*)?(store\s*)?(products?|items?|meals?|menu)"
        r"\s*$",
        re.IGNORECASE,
    ),
    re.compile(r"^\s*(the\s*)?(full\s*)?menu\s*$", re.IGNORECASE),
    re.compile(
        r"what\s*(do|can)\s*you\s*(have|sell|offer)", re.IGNORECASE
    ),
]
 
 
def looks_like_browse_request(message: str) -> bool:
    text = message.strip()
    return any(pattern.search(text) for pattern in _BROWSE_PATTERNS)
 
 
def friendly_error_text(message: str, error: Exception) -> str:
    """A short, honest message when the AI service fails."""
    arabic = has_arabic(message)
    busy = "429" in str(error) or "RESOURCE_EXHAUSTED" in str(error)
 
    if arabic:
        if busy:
            return (
                "الخدمة مشغولة حالياً، يرجى المحاولة بعد قليل. "
                "ويمكنك كتابة «اعرض كل المنتجات» لتصفح المتجر."
            )
        return "حدث خطأ مؤقت. يرجى المحاولة مرة أخرى بعد قليل."
 
    if busy:
        return (
            "The assistant is busy right now. Please try again in a "
            "moment. You can also type “show all products”."
        )
    return "Something went wrong on my side. Please try again."
 
 
def browse_text(total: int, arabic: bool) -> str:
    if arabic:
        return f"هذه كل منتجات المتجر ({total} منتجاً)، مرتبة حسب التصنيف."
    return f"Here is everything in the store ({total} products), by category."
 
 
def load_catalog_groups(db: Session) -> tuple[list[dict], int]:
    """Every available product, grouped by category (database only)."""
    rows = db.execute(
        select(Product, Category.name)
        .join(Category, Product.category_id == Category.id)
        .where(Product.is_available.is_(True))
        .order_by(Category.id, Product.id)
        .limit(MAX_BROWSE_PRODUCTS)
    ).all()
 
    customizable_ids = set(
        db.scalars(
            select(ProductIngredient.product_id).where(
                ProductIngredient.product_id.in_(
                    [product.id for product, _name in rows]
                )
            )
        ).all()
    )
 
    groups: list[dict] = []
    by_category: dict[str, dict] = {}
 
    for product, category_name in rows:
        group = by_category.get(category_name)
        if group is None:
            group = {"category": category_name, "products": []}
            by_category[category_name] = group
            groups.append(group)
 
        group["products"].append(
            {
                "id": product.id,
                "name": product.name,
                "price": float(product.price),
                "image_url": product.image_url,
                "calories": product.calories,
                "customizable": product.id in customizable_ids,
            }
        )
 
    return groups, len(rows)
 
 
def browse_response(db: Session, message: str) -> dict:
    """The full store as one card. No Gemini call is needed."""
    arabic = has_arabic(message)
    groups, total = load_catalog_groups(db)
 
    if total == 0:
        text = (
            "لا توجد منتجات متاحة حالياً."
            if arabic
            else "There are no products available right now."
        )
        return {"text": text, "ui": [], "a2ui": []}
 
    return {
        "text": browse_text(total, arabic),
        "ui": [],
        "a2ui": build_catalog_a2ui(groups, arabic),
    }
 
