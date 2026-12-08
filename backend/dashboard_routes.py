"""The user's dashboard: one endpoint, GET /dashboard/me.

Everything is calculated by plain code from the user's own orders:
  * stat tiles   (orders, meals, money spent, day streak)
  * this week    (calories and protein per day, last 7 days)
  * meal mix     (breakfast / lunch / dinner ... as percentages)
  * top meals    (the meals the user orders most)
  * recent orders

No new table is needed: orders, order_items and products already hold
everything.
"""
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

import order_routes
from meal_routes import _calculate, _load_recipe
from models import Order, OrderItem, Product, User
from order_routes import _aware, _sync_status, get_current_user, get_db

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

# Jordan uses a fixed UTC+3 offset all year, so a "day" starts at 00:00 there
JORDAN_TZ = timezone(timedelta(hours=3))
WEEK_DAYS = 7
RECENT_ORDERS = 5
TOP_MEALS = 3


def _local_day(value: datetime) -> date:
    """The calendar day (in Jordan) a stored time belongs to."""
    return _aware(value).astimezone(JORDAN_TZ).date()


def _today() -> date:
    # order_routes._now is the one clock of the project (tests can fake it)
    return order_routes._now().astimezone(JORDAN_TZ).date()


def _item_nutrition(db: Session, item: OrderItem) -> dict | None:
    """Calories and macros of ONE unit of an order line (or None)."""
    if item.product_id is None:
        return None
    product = db.get(Product, item.product_id)
    if product is None:
        return None

    # A customized meal: calculate from the chosen ingredient portions
    if item.customization:
        try:
            _, rows = _load_recipe(db, product.id)
            chosen = {int(k): int(v) for k, v in item.customization.items()}
            totals = _calculate(product, rows, chosen)["totals"]
            return {
                "calories": float(totals["calories"]),
                "protein_g": float(totals["protein_g"]),
            }
        except Exception:
            pass  # fall back to the normal values below

    if product.calories is None:
        return None
    return {
        "calories": float(product.calories),
        "protein_g": float(product.protein_g or 0),
    }


def _streak(order_days: set[date], today: date) -> int:
    """How many days in a row the user ordered, counting back from today.

    If there is no order today yet, the streak still counts from yesterday
    (the day is not over, so the streak is not broken yet).
    """
    day = today if today in order_days else today - timedelta(days=1)
    count = 0
    while day in order_days:
        count += 1
        day -= timedelta(days=1)
    return count


@router.get("/me")
def my_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today = _today()
    week_days = [today - timedelta(days=i) for i in range(WEEK_DAYS - 1, -1, -1)]

    orders = db.scalars(
        select(Order)
        .where(Order.user_id == current_user.id)
        .order_by(Order.id.desc())
    ).all()

    # Keep the status of the newest orders up to date (same as /orders)
    for order in orders[:RECENT_ORDERS]:
        _sync_status(db, order)

    # Cancelled orders never count
    active = [o for o in orders if o.status != "cancelled"]

    per_day = {d: {"calories": 0.0, "protein_g": 0.0} for d in week_days}
    order_days: set[date] = set()
    meals_total = 0
    meals_this_week = 0
    meals_last_week = 0
    mix: dict[str, int] = defaultdict(int)
    favorites: dict[str, dict] = {}

    last_week_start = today - timedelta(days=2 * WEEK_DAYS - 1)
    this_week_start = week_days[0]

    for order in active:
        day = _local_day(order.created_at)
        order_days.add(day)

        items = db.scalars(
            select(OrderItem).where(OrderItem.order_id == order.id)
        ).all()

        for item in items:
            qty = item.quantity
            meals_total += qty

            if day >= this_week_start:
                meals_this_week += qty
            elif day >= last_week_start:
                meals_last_week += qty

            # Calories and protein for the weekly chart
            if day in per_day:
                nutrition = _item_nutrition(db, item)
                if nutrition:
                    per_day[day]["calories"] += nutrition["calories"] * qty
                    per_day[day]["protein_g"] += nutrition["protein_g"] * qty

            # Meal mix (by the product's meal_type)
            product = db.get(Product, item.product_id) if item.product_id else None
            kind = (product.meal_type if product else None) or "other"
            mix[kind] += qty

            # Favorite meals (by name, so deleted products still count)
            fav = favorites.setdefault(
                item.name,
                {"name": item.name, "image_url": item.image_url, "count": 0},
            )
            fav["count"] += qty

    # ---- build the answer -------------------------------------------
    mix_total = sum(mix.values())
    meal_mix = [
        {"type": kind, "count": count, "percent": round(count / mix_total * 100)}
        for kind, count in sorted(mix.items(), key=lambda kv: -kv[1])
    ]

    top_meals = sorted(favorites.values(), key=lambda f: -f["count"])[:TOP_MEALS]

    recent = []
    for order in orders[:RECENT_ORDERS]:
        items = db.scalars(
            select(OrderItem)
            .where(OrderItem.order_id == order.id)
            .order_by(OrderItem.id)
        ).all()
        recent.append(
            {
                "id": order.id,
                "status": order.status,
                "total": str(order.total),
                "created_at": _aware(order.created_at).isoformat(),
                "item_count": sum(i.quantity for i in items),
                "first_item": items[0].name if items else None,
                "first_image": items[0].image_url if items else None,
            }
        )

    week = [
        {
            "date": d.isoformat(),
            "calories": round(per_day[d]["calories"]),
            "protein_g": round(per_day[d]["protein_g"]),
        }
        for d in week_days
    ]

    return {
        "user": {"full_name": current_user.full_name},
        "totals": {
            "orders_count": len(active),
            "meals_count": meals_total,
            "total_spent": round(sum(float(o.total) for o in active), 2),
            "streak_days": _streak(order_days, today),
        },
        "this_week": {
            "meals": meals_this_week,
            "meals_last_week": meals_last_week,
            "calories": sum(d["calories"] for d in week),
            "protein_g": sum(d["protein_g"] for d in week),
        },
        "week": week,
        "meal_mix": meal_mix,
        "top_meals": top_meals,
        "recent_orders": recent,
    }