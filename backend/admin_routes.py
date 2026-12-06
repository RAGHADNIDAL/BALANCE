"""The admin dashboard: GET /admin/overview.

Only a user whose role is "admin" can open it (everyone else gets 403).
Everything is calculated by plain code from the orders tables:
  * kpis            today's orders, today's revenue, orders in progress,
                    customers
  * sales_week      orders and revenue for each of the last 7 days
  * status_breakdown  how many orders are delivered / in progress / cancelled
  * top_meals       best sellers of the last 30 days
  * recent_orders   the latest orders from every customer

Cancelled orders never count as sales.
"""
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session
from collections import defaultdict
import order_routes
from models import (
    Category,
    InBodyRecord,
    Order,
    OrderItem,
    OrderStatusEvent,
    Product,
    User,
)
from order_routes import (
    STAGE_NAMES,
    _aware,
    _ensure_drivers,
    _now,
    _order_to_dict,
    _sync_status,
    get_current_user,
    get_db,
)

router = APIRouter(prefix="/admin", tags=["admin"])

# Jordan uses a fixed UTC+3 offset all year
JORDAN_TZ = timezone(timedelta(hours=3))
WEEK_DAYS = 7
TOP_MEALS = 5
TOP_MEALS_DAYS = 30
RECENT_ORDERS = 8
FINISHED = ("delivered", "cancelled")
ORDERS_PER_PAGE = 20
CUSTOMERS_PER_PAGE = 20
ORDER_STATUSES = (
    "confirmed",
    "preparing",
    "picked_up",
    "on_the_way",
    "delivered",
    "cancelled",
)

def get_current_admin(user: User = Depends(get_current_user)) -> User:
    """Same as get_current_user, but only for admins."""
    if user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access only.",
        )
    return user


def _local_day(value: datetime) -> date:
    return _aware(value).astimezone(JORDAN_TZ).date()


def _today() -> date:
    # order_routes._now is the one clock of the project (tests can fake it)
    return order_routes._now().astimezone(JORDAN_TZ).date()


def _money(value) -> float:
    return round(float(value or 0), 2)


@router.get("/overview")
def overview(
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    today = _today()
    days = [today - timedelta(days=i) for i in range(WEEK_DAYS - 1, -1, -1)]
    since = datetime.combine(days[0], datetime.min.time(), JORDAN_TZ)

    # Orders still on their way move forward with time: update them first
    for order in db.scalars(
        select(Order).where(Order.status.notin_(FINISHED))
    ).all():
        _sync_status(db, order)

    # ---- last 7 days: orders + revenue per day (cancelled ignored)
    per_day = {d: {"orders": 0, "revenue": 0.0} for d in days}
    week_orders = db.scalars(
        select(Order).where(
            Order.created_at >= since, Order.status != "cancelled"
        )
    ).all()
    for order in week_orders:
        day = _local_day(order.created_at)
        if day in per_day:
            per_day[day]["orders"] += 1
            per_day[day]["revenue"] += float(order.total)

    sales_week = [
        {
            "date": d.isoformat(),
            "label": d.strftime("%a"),
            "orders": per_day[d]["orders"],
            "revenue": _money(per_day[d]["revenue"]),
        }
        for d in days
    ]

    # ---- how many orders are in each state (all time)
    counts = dict(
        db.execute(
            select(Order.status, func.count(Order.id)).group_by(Order.status)
        ).all()
    )
    delivered = counts.get("delivered", 0)
    cancelled = counts.get("cancelled", 0)
    in_progress = sum(
        n for s, n in counts.items() if s not in FINISHED
    )

    # ---- customers
    customers = db.scalar(
        select(func.count(User.id)).where(User.role == "user")
    ) or 0
    new_customers = db.scalar(
        select(func.count(User.id)).where(
            User.role == "user", User.created_at >= since
        )
    ) or 0

    # ---- best sellers of the last 30 days
    top_since = datetime.combine(
        today - timedelta(days=TOP_MEALS_DAYS - 1),
        datetime.min.time(),
        JORDAN_TZ,
    )
    top_rows = db.execute(
        select(
            OrderItem.name,
            func.sum(OrderItem.quantity),
            func.sum(OrderItem.quantity * OrderItem.unit_price),
        )
        .join(Order, OrderItem.order_id == Order.id)
        .where(Order.created_at >= top_since, Order.status != "cancelled")
        .group_by(OrderItem.name)
        .order_by(func.sum(OrderItem.quantity).desc(), OrderItem.name)
        .limit(TOP_MEALS)
    ).all()
    top_meals = [
        {"name": n, "quantity": int(q or 0), "revenue": _money(r)}
        for n, q, r in top_rows
    ]

    # ---- latest orders from every customer
    recent_rows = db.execute(
        select(Order, User.full_name)
        .join(User, Order.user_id == User.id)
        .order_by(Order.created_at.desc(), Order.id.desc())
        .limit(RECENT_ORDERS)
    ).all()
    item_counts = {}
    if recent_rows:
        item_counts = dict(
            db.execute(
                select(OrderItem.order_id, func.sum(OrderItem.quantity))
                .where(OrderItem.order_id.in_([o.id for o, _ in recent_rows]))
                .group_by(OrderItem.order_id)
            ).all()
        )
    recent_orders = [
        {
            "id": o.id,
            "customer": name,
            "status": o.status,
            "total": _money(o.total),
            "payment_method": o.payment_method,
            "items_count": int(item_counts.get(o.id, 0) or 0),
            "created_at": _aware(o.created_at).isoformat(),
        }
        for o, name in recent_rows
    ]

    today_stats = per_day[today]
    yesterday_stats = per_day[today - timedelta(days=1)]

    return {
        "admin": {"id": admin.id, "full_name": admin.full_name},
        "kpis": {
            "today_orders": today_stats["orders"],
            "yesterday_orders": yesterday_stats["orders"],
            "today_revenue": _money(today_stats["revenue"]),
            "yesterday_revenue": _money(yesterday_stats["revenue"]),
            "in_progress": in_progress,
            "customers": customers,
            "new_customers_week": new_customers,
        },
        "sales_week": sales_week,
        "status_breakdown": {
            "delivered": delivered,
            "in_progress": in_progress,
            "cancelled": cancelled,
            "total": delivered + in_progress + cancelled,
        },
        "top_meals": top_meals,
        "recent_orders": recent_orders,
    }
# ---- orders (read only) ----------------------------------------------
@router.get("/orders")
def list_all_orders(
    status_filter: str | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None, max_length=100),
    page: int = Query(default=1, ge=1),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if status_filter is not None and status_filter not in ORDER_STATUSES:
        raise HTTPException(status_code=422, detail="Unknown status.")

    # bring the active orders up to date before we read them
    active = db.scalars(
        select(Order).where(Order.status.not_in(FINISHED))
    ).all()
    for order in active:
        _sync_status(db, order)

    query = select(Order, User).join(User, Order.user_id == User.id)
    if status_filter:
        query = query.where(Order.status == status_filter)

    term = (q or "").strip()
    if term:
        like = f"%{term}%"
        conditions = [
            User.full_name.ilike(like),
            User.email.ilike(like),
            Order.phone.ilike(like),
        ]
        number = term.lstrip("#")
        if number.isdigit():
            conditions.append(Order.id == int(number))
        query = query.where(or_(*conditions))

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.execute(
        query.order_by(Order.id.desc())
        .limit(ORDERS_PER_PAGE)
        .offset((page - 1) * ORDERS_PER_PAGE)
    ).all()

    # the items of these orders, in one query
    items_by_order: dict[int, list[OrderItem]] = defaultdict(list)
    ids = [order.id for order, _ in rows]
    if ids:
        for item in db.scalars(
            select(OrderItem)
            .where(OrderItem.order_id.in_(ids))
            .order_by(OrderItem.id)
        ).all():
            items_by_order[item.order_id].append(item)

    # how many orders in each status (for the filter tabs)
    counts = {name: 0 for name in ORDER_STATUSES}
    for name, count in db.execute(
        select(Order.status, func.count(Order.id)).group_by(Order.status)
    ).all():
        counts[name] = count

    orders = []
    for order, customer in rows:
        items = items_by_order.get(order.id, [])
        orders.append(
            {
                "id": order.id,
                "status": order.status,
                "total": _money(order.total),
                "payment_method": order.payment_method,
                "created_at": _aware(order.created_at).isoformat(),
                "customer": {
                    "name": customer.full_name,
                    "email": customer.email,
                },
                "phone": order.phone,
                "item_count": sum(i.quantity for i in items),
                "first_item": items[0].name if items else None,
                "first_image": items[0].image_url if items else None,
            }
        )

    return {
        "page": page,
        "per_page": ORDERS_PER_PAGE,
        "total": total,
        "pages": max(1, -(-total // ORDERS_PER_PAGE)),
        "counts": {**counts, "all": sum(counts.values())},
        "orders": orders,
    }


@router.get("/orders/{order_id}")
def get_any_order(
    order_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found.")
    _sync_status(db, order)

    customer = db.get(User, order.user_id)
    data = _order_to_dict(db, order)
    data["customer"] = {
        "name": customer.full_name if customer else "",
        "email": customer.email if customer else "",
    }
    return data
# ---- change the status of an order -----------------------------------
class StatusChange(BaseModel):
    status: Literal[
        "preparing", "picked_up", "on_the_way", "delivered", "cancelled"
    ]


@router.patch("/orders/{order_id}/status")
def change_order_status(
    order_id: int,
    change: StatusChange,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found.")

    # catch up with the delivery simulation first
    _sync_status(db, order)

    if order.status in FINISHED:
        raise HTTPException(
            status_code=409,
            detail=f"This order is already {order.status}.",
        )

    new = change.status
    # an order only moves forward (or is cancelled), never backwards
    if new != "cancelled" and (
        STAGE_NAMES.index(new) <= STAGE_NAMES.index(order.status)
    ):
        raise HTTPException(
            status_code=409,
            detail=f"The order is already at '{order.status}'.",
        )

    order.status = new
    db.add(OrderStatusEvent(order_id=order.id, status=new, created_at=_now()))

    # a driver is needed from the moment the order is picked up
    needs_driver = new != "cancelled" and (
        STAGE_NAMES.index(new) >= STAGE_NAMES.index("picked_up")
    )
    if needs_driver and order.driver_id is None:
        drivers = _ensure_drivers(db)
        order.driver_id = drivers[order.id % len(drivers)].id

    db.commit()
    db.refresh(order)

    customer = db.get(User, order.user_id)
    data = _order_to_dict(db, order)
    data["customer"] = {
        "name": customer.full_name if customer else "",
        "email": customer.email if customer else "",
    }
    return data
# ---- customers (read only) -------------------------------------------
@router.get("/customers")
def list_customers(
    q: str | None = Query(default=None, max_length=100),
    page: int = Query(default=1, ge=1),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    # per customer: how many orders, how much spent (cancelled orders
    # do not count) and when the last order was placed
    stats = (
        select(
            Order.user_id.label("user_id"),
            func.sum(
                case((Order.status != "cancelled", 1), else_=0)
            ).label("orders"),
            func.sum(
                case((Order.status != "cancelled", Order.total), else_=0)
            ).label("spent"),
            func.max(Order.created_at).label("last_order"),
        )
        .group_by(Order.user_id)
        .subquery()
    )
    

    filters = [User.role == "user"]
    term = (q or "").strip()
    if term:
        like = f"%{term}%"
        filters.append(
            or_(User.full_name.ilike(like), User.email.ilike(like))
        )

    total = db.scalar(select(func.count(User.id)).where(*filters)) or 0
    rows = db.execute(
        select(User, stats.c.orders, stats.c.spent, stats.c.last_order)
        .outerjoin(stats, stats.c.user_id == User.id)
        .where(*filters)
        .order_by(User.id.desc())
        .limit(CUSTOMERS_PER_PAGE)
        .offset((page - 1) * CUSTOMERS_PER_PAGE)
    ).all()

    # the numbers at the top of the page (all customers, no search)
    everyone = select(User.id).where(User.role == "user")
    week_ago = order_routes._now() - timedelta(days=WEEK_DAYS)
    summary = {
        "total": db.scalar(
            select(func.count(User.id)).where(User.role == "user")
        ) or 0,
        "with_orders": db.scalar(
            select(func.count(func.distinct(Order.user_id))).where(
                Order.status != "cancelled",
                Order.user_id.in_(everyone),
            )
        ) or 0,
        "new_week": db.scalar(
            select(func.count(User.id)).where(
                User.role == "user", User.created_at >= week_ago
            )
        ) or 0,
    }
    

    customers = []
    for user, orders, spent, last_order in rows:
        customers.append(
            {
                "id": user.id,
                "name": user.full_name,
                "email": user.email,
                "auth_provider": user.auth_provider,
                "joined": _aware(user.created_at).isoformat(),
                "orders": int(orders or 0),
                "spent": _money(spent),
                "last_order": (
                    _aware(last_order).isoformat() if last_order else None
                ),
            }
        )
        

    return {
        "page": page,
        "per_page": CUSTOMERS_PER_PAGE,
        "total": total,
        "pages": max(1, -(-total // CUSTOMERS_PER_PAGE)),
        "summary": summary,
        "customers": customers,
    }
# ---- one customer (orders summary + InBody progress) ----------------------
@router.get("/customers/{customer_id}")
def customer_detail(
    customer_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    user = db.get(User, customer_id)
    if user is None or user.role != "user":
        raise HTTPException(status_code=404, detail="Customer not found")

    # orders: cancelled orders do not count as spending
    count, spent, last_order = db.execute(
        select(
            func.count(Order.id),
            func.coalesce(func.sum(Order.total), 0),
            func.max(Order.created_at),
        ).where(Order.user_id == user.id, Order.status != "cancelled")
    ).one()
    count = int(count or 0)
    spent_value = _money(spent)

    recent = db.scalars(
        select(Order)
        .where(Order.user_id == user.id)
        .order_by(Order.created_at.desc(), Order.id.desc())
        .limit(5)
    ).all()

    # InBody: the scans this customer saved, newest first
    scans = db.scalars(
        select(InBodyRecord)
        .where(InBodyRecord.user_id == user.id)
        .order_by(InBodyRecord.created_at.desc(), InBodyRecord.id.desc())
        .limit(20)
    ).all()

    latest = None
    if scans:
        top = scans[0]
        fat = (top.report or {}).get("fat") or {}
        latest = {
            "id": top.id,
            "created_at": _aware(top.created_at).isoformat(),
            "goal": top.goal,
            "sex": top.sex,
            "values": top.values,
            "fat_category": fat.get("category"),
            "progress": (top.report or {}).get("progress"),
        }
        

    return {
        "customer": {
            "id": user.id,
            "name": user.full_name,
            "email": user.email,
            "auth_provider": user.auth_provider,
            "joined": _aware(user.created_at).isoformat(),
        },
        "orders": {
            "count": count,
            "spent": spent_value,
            "average": round(spent_value / count, 2) if count else 0.0,
            "last_order": _aware(last_order).isoformat() if last_order else None,
            "recent": [
                {
                    "id": order.id,
                    "status": order.status,
                    "total": _money(order.total),
                    "created_at": _aware(order.created_at).isoformat(),
                }
                for order in recent
            ],
        },
        "inbody": {
            "count": len(scans),
            "latest": latest,
            "scans": [
                {
                    "id": row.id,
                    "created_at": _aware(row.created_at).isoformat(),
                    "goal": row.goal,
                    "weight_kg": row.weight_kg,
                    "fat_percent": row.fat_percent,
                    "muscle_kg": (row.values or {}).get("muscle_kg"),
                    "overall": ((row.report or {}).get("progress") or {}).get(
                        "overall"
                    ),
                }
                for row in scans
            ],
        },
    }


# ---- meals: show / hide a meal and change its price ------------------------
MEALS_PER_PAGE = 20


def _meal_to_dict(product: Product, category_name: str) -> dict:
    return {
        "id": product.id,
        "name": product.name,
        "category": category_name,
        "meal_type": product.meal_type,
        "price": _money(product.price),
        "calories": product.calories,
        "protein_g": (
            _money(product.protein_g) if product.protein_g is not None else None
        ),
        "image_url": product.image_url,
        "is_available": bool(product.is_available),
    }


@router.get("/meals")
def list_meals(
    q: str | None = Query(default=None, max_length=100),
    visibility: Literal["all", "available", "hidden"] = "all",
    page: int = Query(default=1, ge=1),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    query = select(Product, Category.name).join(
        Category, Product.category_id == Category.id
    )

    term = (q or "").strip()
    if term:
        query = query.where(Product.name.ilike(f"%{term}%"))
    if visibility == "available":
        query = query.where(Product.is_available.is_(True))
    elif visibility == "hidden":
        query = query.where(Product.is_available.is_(False))

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = db.execute(
        query.order_by(Product.id)
        .limit(MEALS_PER_PAGE)
        .offset((page - 1) * MEALS_PER_PAGE)
    ).all()

    # the numbers for the filter tabs (not affected by the search)
    available = db.scalar(
        select(func.count(Product.id)).where(Product.is_available.is_(True))
    ) or 0
    everything = db.scalar(select(func.count(Product.id))) or 0

    return {
        "page": page,
        "per_page": MEALS_PER_PAGE,
        "total": total,
        "pages": max(1, -(-total // MEALS_PER_PAGE)),
        "counts": {
            "all": everything,
            "available": available,
            "hidden": everything - available,
        },
        "meals": [_meal_to_dict(p, c) for p, c in rows],
    }


class MealUpdate(BaseModel):
    # both are optional, but at least one must be sent
    price: float | None = Field(default=None, gt=0, le=500)
    is_available: bool | None = None


@router.patch("/meals/{meal_id}")
def update_meal(
    meal_id: int,
    change: MealUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if change.price is None and change.is_available is None:
        raise HTTPException(status_code=422, detail="Nothing to change.")

    product = db.get(Product, meal_id)
    if product is None:
        raise HTTPException(status_code=404, detail="Meal not found.")

    # A new price only affects new orders: old orders keep the price they
    # were bought at (order_items stores its own copy of the price).
    if change.price is not None:
        product.price = Decimal(str(round(change.price, 2)))
    if change.is_available is not None:
        product.is_available = change.is_available

    db.commit()
    db.refresh(product)

    category = db.get(Category, product.category_id)
    return _meal_to_dict(product, category.name if category else "")
