"""Orders: placing an order and following it until it is delivered.

Everything about money is calculated HERE, from the database. The phone
only says WHICH meals, HOW MANY, and (for customized meals) how many
portions of each ingredient. It never sends a price.

Endpoints (all need a logged-in user, and each user sees only their own):
  POST /orders              place an order from the cart
  GET  /orders              my orders (newest first)
  GET  /orders/{id}         one order with items, timeline and driver
  POST /orders/{id}/cancel  cancel (only before the driver picks it up)

Tracking for the demo: there is no real driver yet, so the server works
out the stage of the order from the time that has passed since it was
placed (see STAGES). The phone just asks again every few seconds.
"""
import math
import re
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from database import SessionLocal
from meal_routes import _calculate, _load_recipe, _min_portions
from models import (
    Driver,
    Order,
    OrderItem,
    OrderStatusEvent,
    Product,
    User,
)
from security import decode_access_token

router = APIRouter(prefix="/orders", tags=["orders"])

# ---- settings -------------------------------------------------------
DELIVERY_FEE = Decimal("1.00")
MAX_ITEMS = 30
MAX_QUANTITY = 20

# (stage, seconds after the order was placed). Short on purpose so the
# whole journey can be shown live. Make the numbers bigger for real use.
STAGES: list[tuple[str, int]] = [
    ("confirmed", 0),
    ("preparing", 15),
    ("picked_up", 75),
    ("on_the_way", 95),
    ("delivered", 210),
]
STAGE_NAMES = [name for name, _ in STAGES]
DELIVERED_AFTER = STAGES[-1][1]

DEMO_DRIVERS = [
    ("Omar Haddad", "+962 79 000 0101", "Honda Wave - Black", "12-34567"),
    ("Sara Nasser", "+962 78 000 0202", "Yamaha NMAX - Grey", "11-76543"),
    ("Yousef Aqel", "+962 77 000 0303", "Vespa Primavera - White", "15-24680"),
]

bearer_scheme = HTTPBearer()


# ---- small helpers --------------------------------------------------
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    user_id = decode_access_token(credentials.credentials)
    user = db.get(User, user_id) if user_id is not None else None
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def _now() -> datetime:
    # One place for "now", so tests can control the clock
    return datetime.now(timezone.utc)


def _aware(value: datetime) -> datetime:
    # Some databases return times without a time zone: treat them as UTC
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _money(value: Decimal | float) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"))


# ---- request bodies -------------------------------------------------
class OrderItemIn(BaseModel):
    product_id: int
    quantity: int = Field(ge=1, le=MAX_QUANTITY)
    # Only for customized meals: ingredient_id -> number of portions
    portions: dict[int, int] | None = None


class OrderCreate(BaseModel):
    items: list[OrderItemIn] = Field(min_length=1, max_length=MAX_ITEMS)
    payment_method: Literal["cash", "card"]
    delivery_address: str = Field(min_length=5, max_length=300)
    delivery_lat: float | None = Field(default=None, ge=-90, le=90)
    delivery_lng: float | None = Field(default=None, ge=-180, le=180)
    phone: str = Field(min_length=7, max_length=30)
    notes: str | None = Field(default=None, max_length=300)

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str) -> str:
        value = value.strip()
        if not re.fullmatch(r"\+?[0-9 ]{7,20}", value):
            raise ValueError("Phone number looks wrong.")
        return value

    @field_validator("delivery_address")
    @classmethod
    def check_address(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 5:
            raise ValueError("Delivery address is too short.")
        return value

    @field_validator("notes")
    @classmethod
    def strip_notes(cls, value: str | None) -> str | None:
        return value.strip() if isinstance(value, str) else value


# ---- tracking logic -------------------------------------------------
def _ensure_drivers(db: Session) -> list[Driver]:
    drivers = list(db.scalars(select(Driver).order_by(Driver.id)).all())
    if not drivers:
        for name, phone, vehicle, plate in DEMO_DRIVERS:
            db.add(
                Driver(name=name, phone=phone, vehicle=vehicle, plate=plate)
            )
        db.flush()
        drivers = list(db.scalars(select(Driver).order_by(Driver.id)).all())
    return drivers


def _sync_status(db: Session, order: Order) -> None:
    """Move the order forward to the stage its age says it is in."""
    if order.status in ("delivered", "cancelled"):
        return

    placed = _aware(order.created_at)
    elapsed = (_now() - placed).total_seconds()

    known = set(
        db.scalars(
            select(OrderStatusEvent.status).where(
                OrderStatusEvent.order_id == order.id
            )
        ).all()
    )

    changed = False
    for stage, offset in STAGES:
               # skip stages that are not reached yet, already recorded, or
        # behind the order (the admin may have moved it forward by hand)
        if (
            offset > elapsed
            or stage in known
            or STAGE_NAMES.index(stage) <= STAGE_NAMES.index(order.status)
        ):
            continue
        db.add(
            OrderStatusEvent(
                order_id=order.id,
                status=stage,
                # the time the stage really started, not "now"
                created_at=placed + timedelta(seconds=offset),
            )
        )
        order.status = stage
        changed = True
        if stage == "picked_up" and order.driver_id is None:
            drivers = _ensure_drivers(db)
            order.driver_id = drivers[order.id % len(drivers)].id

    if changed:
        db.commit()
        db.refresh(order)


def _order_to_dict(db: Session, order: Order) -> dict:
    items = db.scalars(
        select(OrderItem)
        .where(OrderItem.order_id == order.id)
        .order_by(OrderItem.id)
    ).all()
    events = db.scalars(
        select(OrderStatusEvent)
        .where(OrderStatusEvent.order_id == order.id)
        .order_by(OrderStatusEvent.created_at, OrderStatusEvent.id)
    ).all()
    driver = db.get(Driver, order.driver_id) if order.driver_id else None

    if order.status in ("delivered", "cancelled"):
        minutes_left = 0
    else:
        elapsed = (_now() - _aware(order.created_at)).total_seconds()
        minutes_left = max(
            1, math.ceil((DELIVERED_AFTER - elapsed) / 60)
        )

    return {
        "id": order.id,
        "status": order.status,
        "stage_index": (
            STAGE_NAMES.index(order.status)
            if order.status in STAGE_NAMES
            else -1
        ),
        "stages": STAGE_NAMES,
        "minutes_left": minutes_left,
        "payment_method": order.payment_method,
        "subtotal": str(order.subtotal),
        "delivery_fee": str(order.delivery_fee),
        "total": str(order.total),
        "delivery_address": order.delivery_address,
        "delivery_lat": order.delivery_lat,
        "delivery_lng": order.delivery_lng,
        "phone": order.phone,
        "notes": order.notes,
        "created_at": _aware(order.created_at).isoformat(),
        "items": [
            {
                "product_id": item.product_id,
                "name": item.name,
                "image_url": item.image_url,
                "unit_price": str(item.unit_price),
                "quantity": item.quantity,
                "customized": bool(item.customization),
            }
            for item in items
        ],
        "events": [
            {
                "status": event.status,
                "at": _aware(event.created_at).isoformat(),
            }
            for event in events
        ],
        "driver": (
            {
                "name": driver.name,
                "phone": driver.phone,
                "vehicle": driver.vehicle,
                "plate": driver.plate,
            }
            if driver
            else None
        ),
    }


def _get_own_order(db: Session, order_id: int, user: User) -> Order:
    order = db.get(Order, order_id)
    # Someone else's order looks exactly like an order that does not exist
    if order is None or order.user_id != user.id:
        raise HTTPException(status_code=404, detail="Order not found.")
    return order


# ---- endpoints ------------------------------------------------------
@router.post("", status_code=status.HTTP_201_CREATED)
def create_order(
    request: OrderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    lines: list[OrderItem] = []
    subtotal = Decimal("0.00")

    for line in request.items:
        product = db.get(Product, line.product_id)
        if product is None or not product.is_available:
            raise HTTPException(
                status_code=404,
                detail=f"Meal {line.product_id} is not available.",
            )

        unit_price = _money(product.price)
        customization = None

        if line.portions is not None:
            # Customized meal: the price comes from the ingredients table
            _, rows = _load_recipe(db, product.id)
            links = {ing.id: link for link, ing in rows}
            for ingredient_id, portions in line.portions.items():
                link = links.get(ingredient_id)
                if link is None:
                    raise HTTPException(
                        status_code=422,
                        detail=(
                            f"Ingredient {ingredient_id} is not in "
                            f"{product.name}."
                        ),
                    )
                if portions < _min_portions(link) or portions > link.max_portions:
                    raise HTTPException(
                        status_code=422,
                        detail=(
                            f"Ingredient {ingredient_id}: portions must be "
                            f"between {_min_portions(link)} and "
                            f"{link.max_portions}."
                        ),
                    )
            result = _calculate(product, rows, line.portions)
            unit_price = _money(result["totals"]["price"])
            customization = {
                str(ingredient_id): portions
                for ingredient_id, portions in line.portions.items()
            }

        subtotal += unit_price * line.quantity
        lines.append(
            OrderItem(
                product_id=product.id,
                name=product.name,
                image_url=product.image_url,
                unit_price=unit_price,
                quantity=line.quantity,
                customization=customization,
            )
        )

    placed = _now()
    order = Order(
        user_id=current_user.id,
        status="confirmed",
        payment_method=request.payment_method,
        subtotal=subtotal,
        delivery_fee=DELIVERY_FEE,
        total=subtotal + DELIVERY_FEE,
        delivery_address=request.delivery_address,
        delivery_lat=request.delivery_lat,
        delivery_lng=request.delivery_lng,
        phone=request.phone,
        notes=request.notes or None,
        created_at=placed,
    )
    db.add(order)
    db.flush()

    for line in lines:
        line.order_id = order.id
        db.add(line)
    db.add(
        OrderStatusEvent(
            order_id=order.id, status="confirmed", created_at=placed
        )
    )
    db.commit()
    db.refresh(order)

    return _order_to_dict(db, order)


@router.get("")
def list_orders(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    orders = db.scalars(
        select(Order)
        .where(Order.user_id == current_user.id)
        .order_by(Order.id.desc())
        .limit(50)
    ).all()

    result = []
    for order in orders:
        _sync_status(db, order)
        data = _order_to_dict(db, order)
        result.append(
            {
                "id": data["id"],
                "status": data["status"],
                "total": data["total"],
                "created_at": data["created_at"],
                "item_count": sum(i["quantity"] for i in data["items"]),
                "first_item": (
                    data["items"][0]["name"] if data["items"] else None
                ),
                "first_image": (
                    data["items"][0]["image_url"] if data["items"] else None
                ),
            }
        )
    return result


@router.get("/{order_id}")
def get_order(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    order = _get_own_order(db, order_id, current_user)
    _sync_status(db, order)
    return _order_to_dict(db, order)


@router.post("/{order_id}/cancel")
def cancel_order(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    order = _get_own_order(db, order_id, current_user)
    _sync_status(db, order)

    if order.status not in ("confirmed", "preparing"):
        raise HTTPException(
            status_code=409,
            detail="This order can no longer be cancelled.",
        )

    order.status = "cancelled"
    db.add(
        OrderStatusEvent(
            order_id=order.id, status="cancelled", created_at=_now()
        )
    )
    db.commit()
    db.refresh(order)
    return _order_to_dict(db, order)