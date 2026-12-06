"""Admin reports: sales numbers for any period.

  GET /admin/reports?start=YYYY-MM-DD&end=YYYY-MM-DD
  GET /admin/reports/orders.csv?start=YYYY-MM-DD&end=YYYY-MM-DD

Only admins can open them. Dates are days in Jordan time, and both the
first and the last day are included. Without dates the report shows the
last 7 days. Cancelled orders never count as sales.

Everything is plain code over the orders tables (SQL SUM / COUNT /
GROUP BY), so the same data always gives the same report.
"""
import csv
import io
from collections import defaultdict
from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from admin_routes import JORDAN_TZ, _aware, _money, _today, get_current_admin
from models import Category, Order, OrderItem, Product, User
from order_routes import get_db

router = APIRouter(prefix="/admin/reports", tags=["admin-reports"])

MAX_DAYS = 366      # the longest period a report can cover
TOP_MEALS = 10
LOWEST_MEALS = 5
CSV_MAX_ROWS = 20000


def _range(start: date | None, end: date | None) -> tuple[date, date]:
    """The period to report on (default: the last 7 days)."""
    end = end or _today()
    start = start or end - timedelta(days=6)
    if start > end:
        raise HTTPException(status_code=422, detail="Start is after end.")
    if (end - start).days + 1 > MAX_DAYS:
        raise HTTPException(
            status_code=422, detail=f"Choose at most {MAX_DAYS} days."
        )
    return start, end


def _bounds(start: date, end: date) -> tuple[datetime, datetime]:
    """First moment of the first day, first moment after the last day."""
    since = datetime.combine(start, time.min, JORDAN_TZ)
    until = datetime.combine(end + timedelta(days=1), time.min, JORDAN_TZ)
    return since, until


def _period_numbers(db: Session, since: datetime, until: datetime) -> dict:
    in_period = (Order.created_at >= since, Order.created_at < until)

    sales, orders = db.execute(
        select(func.coalesce(func.sum(Order.total), 0), func.count(Order.id))
        .where(*in_period, Order.status != "cancelled")
    ).one()
    cancelled = db.scalar(
        select(func.count(Order.id)).where(*in_period, Order.status == "cancelled")
    ) or 0

    orders = int(orders or 0)
    sales = _money(sales)
    everything = orders + cancelled
    return {
        "sales": sales,
        "orders": orders,
        "average": round(sales / orders, 2) if orders else 0.0,
        "cancelled": int(cancelled),
        "cancel_rate": round(cancelled / everything * 100, 1) if everything else 0.0,
    }


@router.get("")
def report(
    start: date | None = None,
    end: date | None = None,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    start, end = _range(start, end)
    days = (end - start).days + 1
    since, until = _bounds(start, end)

    # the period just before this one, with the same length
    prev_end = start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=days - 1)
    prev_since, prev_until = _bounds(prev_start, prev_end)

    # ---- sales for every day (grouped by Jordan day, so late orders
    #      are not counted on the wrong day)
    per_day = {
        start + timedelta(days=i): {"orders": 0, "revenue": 0.0}
        for i in range(days)
    }
    for created_at, total in db.execute(
        select(Order.created_at, Order.total).where(
            Order.created_at >= since,
            Order.created_at < until,
            Order.status != "cancelled",
        )
    ).all():
        day = _aware(created_at).astimezone(JORDAN_TZ).date()
        if day in per_day:
            per_day[day]["orders"] += 1
            per_day[day]["revenue"] += float(total)

    series = [
        {
            "date": d.isoformat(),
            "label": d.strftime("%d %b"),
            "orders": v["orders"],
            "revenue": _money(v["revenue"]),
        }
        for d, v in per_day.items()
    ]

    sold = (
        Order.created_at >= since,
        Order.created_at < until,
        Order.status != "cancelled",
    )
    line_revenue = func.sum(OrderItem.quantity * OrderItem.unit_price)

    # ---- meals: best sellers and the ones that sell least
    meal_rows = db.execute(
        select(OrderItem.name, func.sum(OrderItem.quantity), line_revenue)
        .join(Order, OrderItem.order_id == Order.id)
        .where(*sold)
        .group_by(OrderItem.name)
        .order_by(func.sum(OrderItem.quantity).desc(), OrderItem.name)
    ).all()
    meals = [
        {"name": n, "quantity": int(q or 0), "revenue": _money(r)}
        for n, q, r in meal_rows
    ]
    top_meals = meals[:TOP_MEALS]
    # only useful when there are more meals than the top list shows
    lowest_meals = (
        list(reversed(meals[-LOWEST_MEALS:])) if len(meals) > TOP_MEALS else []
    )

    # ---- sales by category (a deleted meal has no category: "Other")
    category_name = func.coalesce(Category.name, "Other")
    category_rows = db.execute(
        select(category_name, func.sum(OrderItem.quantity), line_revenue)
        .select_from(OrderItem)
        .join(Order, OrderItem.order_id == Order.id)
        .outerjoin(Product, OrderItem.product_id == Product.id)
        .outerjoin(Category, Product.category_id == Category.id)
        .where(*sold)
        .group_by(category_name)
        .order_by(line_revenue.desc(), category_name)
    ).all()
    category_total = sum(float(r or 0) for _, _, r in category_rows)
    by_category = [
        {
            "name": n,
            "quantity": int(q or 0),
            "revenue": _money(r),
            "percent": (
                round(float(r or 0) / category_total * 100)
                if category_total
                else 0
            ),
        }
        for n, q, r in category_rows
    ]

    # ---- how customers paid
    payment_rows = db.execute(
        select(
            Order.payment_method,
            func.count(Order.id),
            func.coalesce(func.sum(Order.total), 0),
        )
        .where(*sold)
        .group_by(Order.payment_method)
        .order_by(func.count(Order.id).desc())
    ).all()
    payment = [
        {"method": m, "orders": int(c), "revenue": _money(r)}
        for m, c, r in payment_rows
    ]

    return {
        "range": {"start": start.isoformat(), "end": end.isoformat(), "days": days},
        "kpis": _period_numbers(db, since, until),
        "previous": {
            "start": prev_start.isoformat(),
            "end": prev_end.isoformat(),
            **_period_numbers(db, prev_since, prev_until),
        },
        "series": series,
        "top_meals": top_meals,
        "lowest_meals": lowest_meals,
        "by_category": by_category,
        "payment": payment,
    }


def _safe_cell(value) -> str:
    """Stop spreadsheet formulas: a text that starts with = + - or @ would
    run as a formula when the file is opened in Excel."""
    text = "" if value is None else str(value)
    if text[:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + text
    return text


@router.get("/orders.csv")
def orders_csv(
    start: date | None = None,
    end: date | None = None,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    start, end = _range(start, end)
    since, until = _bounds(start, end)

    rows = db.execute(
        select(Order, User.full_name, User.email)
        .join(User, Order.user_id == User.id)
        .where(Order.created_at >= since, Order.created_at < until)
        .order_by(Order.created_at, Order.id)
        .limit(CSV_MAX_ROWS)
    ).all()

    # the meals of these orders, in one query
    lines: dict[int, list[str]] = defaultdict(list)
    ids = [order.id for order, _, _ in rows]
    if ids:
        for item in db.scalars(
            select(OrderItem)
            .where(OrderItem.order_id.in_(ids))
            .order_by(OrderItem.id)
        ).all():
            lines[item.order_id].append(f"{item.quantity} x {item.name}")

    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(
        ["Order", "Date", "Customer", "Email", "Meals", "Total (JOD)",
         "Payment", "Status"]
    )
    for order, name, email in rows:
        local = _aware(order.created_at).astimezone(JORDAN_TZ)
        writer.writerow(
            [
                order.id,
                local.strftime("%Y-%m-%d %H:%M"),
                _safe_cell(name),
                _safe_cell(email),
                _safe_cell("; ".join(lines.get(order.id, []))),
                f"{_money(order.total):.2f}",
                order.payment_method,
                order.status,
            ]
        )

    # the BOM lets Excel show Arabic names correctly
    body = "\ufeff" + out.getvalue()
    filename = f"balance-orders-{start.isoformat()}-to-{end.isoformat()}.csv"
    return Response(
        content=body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )