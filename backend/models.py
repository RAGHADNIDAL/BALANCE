from datetime import datetime
from decimal import Decimal
from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
    Float,
)
from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    mapped_column,
)
 
 
# Base class for all database tables
class Base(DeclarativeBase):
    pass
 
 
# Database table for BALANCE users
class User(Base):
    __tablename__ = "users"
 
    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )
 
    full_name: Mapped[str] = mapped_column(
        String(150),
        nullable=False,
    )
 
    email: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        nullable=False,
        index=True,
    )
 
    password_hash: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )
 
    auth_provider: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="email",
    )
    # The id Google gives to this person (stable, unlike the email)
    google_sub: Mapped[str | None] = mapped_column(
        String(64),
        unique=True,
        nullable=True,
        index=True,
    )
    # "user" (customer) or "admin" (restaurant staff)
    role: Mapped[str] = mapped_column(
        String(10),
        nullable=False,
        default="user",
        server_default="user",
    )
 
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    
class Category(Base):
    __tablename__ = "categories"
 
    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )
 
    name: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )
 
    slug: Mapped[str] = mapped_column(
        String(100),
        unique=True,
        nullable=False,
        index=True,
    )
    
class Product(Base):
    __tablename__ = "products"
 
    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )
 
    category_id: Mapped[int] = mapped_column(
        ForeignKey("categories.id"),
        nullable=False,
        index=True,
    )
 
    name: Mapped[str] = mapped_column(
        String(150),
        nullable=False,
    )
 
    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )
    image_url: Mapped[str | None] = mapped_column(
    String(500),
    nullable=True
)
 
    price: Mapped[float] = mapped_column(
        Numeric(10, 2),
        nullable=False,
    )
 
    calories: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )
    serving_size_g: Mapped[int | None] = mapped_column(
    Integer,
    nullable=True
)
 
    protein_g: Mapped[float | None] = mapped_column(
        Numeric(8, 2),
        nullable=True,
    )
 
    carbs_g: Mapped[float | None] = mapped_column(
        Numeric(8, 2),
        nullable=True,
    )
 
    fat_g: Mapped[float | None] = mapped_column(
        Numeric(8, 2),
        nullable=True,
    )
    ingredients: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )
    meal_type: Mapped[str | None] = mapped_column(
        String(20),
        nullable=True,
        index=True,
    )
 
    is_available: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
    )
 
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    # A single ingredient with its nutrition per 100 g
class Ingredient(Base):
    __tablename__ = "ingredients"
 
    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )
 
    name: Mapped[str] = mapped_column(
        String(100), unique=True, nullable=False
    )
 
    # Weight of ONE portion of this ingredient in grams
    portion_g: Mapped[int] = mapped_column(Integer, nullable=False)
 
    calories_per_100g: Mapped[float] = mapped_column(
        Numeric(7, 2), nullable=False
    )
    protein_per_100g: Mapped[float] = mapped_column(
        Numeric(7, 2), nullable=False
    )
    carbs_per_100g: Mapped[float] = mapped_column(
        Numeric(7, 2), nullable=False
    )
    fat_per_100g: Mapped[float] = mapped_column(
        Numeric(7, 2), nullable=False
    )
 
    # Price (JOD) of ONE portion when adding or removing it
    price_per_portion: Mapped[float] = mapped_column(
        Numeric(6, 2), nullable=False, default=0
    )
 
 
# Links a meal to its ingredients and allowed customization
class ProductIngredient(Base):
    __tablename__ = "product_ingredients"
    __table_args__ = (
        UniqueConstraint(
            "product_id", "ingredient_id",
            name="uq_product_ingredient",
        ),
    )
 
    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )
 
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id"), nullable=False, index=True
    )
 
    ingredient_id: Mapped[int] = mapped_column(
        ForeignKey("ingredients.id"), nullable=False, index=True
    )
 
    # Portions included by default (1 = normal amount)
    default_portions: Mapped[int] = mapped_column(
        Integer, nullable=False, default=1
    )
 
    # Maximum portions the customer may choose
    max_portions: Mapped[int] = mapped_column(
        Integer, nullable=False, default=2
    )
 
    # Can the customer remove it completely?
    is_removable: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
 
 
# One message of a user's conversation with the BALANCE assistant
class ChatMessage(Base):
    __tablename__ = "chat_messages"
 
    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )
 
    # Every message belongs to one user (deleted with the user)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
 
    # "user" or "assistant"
    role: Mapped[str] = mapped_column(String(10), nullable=False)
 
    text: Mapped[str] = mapped_column(Text, nullable=False)
 
    # Names of the products shown with an assistant message
    shown_products: Mapped[list | None] = mapped_column(
        JSON, nullable=True
    )
 
    # The cards of an assistant message, so they can be restored
    ui: Mapped[list | None] = mapped_column(JSON, nullable=True)
    a2ui: Mapped[list | None] = mapped_column(JSON, nullable=True)
 
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    # A delivery driver (demo drivers for now)
class Driver(Base):
    __tablename__ = "drivers"

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    phone: Mapped[str] = mapped_column(String(30), nullable=False)
    vehicle: Mapped[str] = mapped_column(String(60), nullable=False)
    plate: Mapped[str] = mapped_column(String(30), nullable=False)


# One order placed by a user
class Order(Base):
    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )

    # Every order belongs to one user (deleted with the user)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # confirmed / preparing / picked_up / on_the_way / delivered / cancelled
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="confirmed", index=True
    )

    # "cash" or "card"
    payment_method: Mapped[str] = mapped_column(String(10), nullable=False)

    # All money is calculated by the server, never by the phone
    subtotal: Mapped[Decimal] = mapped_column(
        Numeric(8, 2), nullable=False
    )
    delivery_fee: Mapped[Decimal] = mapped_column(
        Numeric(8, 2), nullable=False
    )
    total: Mapped[Decimal] = mapped_column(Numeric(8, 2), nullable=False)

    delivery_address: Mapped[str] = mapped_column(
        String(300), nullable=False
    )
    delivery_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    delivery_lng: Mapped[float | None] = mapped_column(Float, nullable=True)
    phone: Mapped[str] = mapped_column(String(30), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    driver_id: Mapped[int | None] = mapped_column(
        ForeignKey("drivers.id", ondelete="SET NULL"),
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True,
    )


# One line of an order. Name and price are copied from the product at the
# time of the order, so an old order never changes if a price changes.
class OrderItem(Base):
    __tablename__ = "order_items"

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )
    order_id: Mapped[int] = mapped_column(
        ForeignKey("orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_id: Mapped[int | None] = mapped_column(
        ForeignKey("products.id", ondelete="SET NULL"),
        nullable=True,
    )
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    image_url: Mapped[str | None] = mapped_column(
        String(500), nullable=True
    )
    unit_price: Mapped[Decimal] = mapped_column(
        Numeric(8, 2), nullable=False
    )
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)

    # The chosen portions of a customized meal: {"ingredient_id": portions}
    customization: Mapped[dict | None] = mapped_column(JSON, nullable=True)


# Every status change of an order, with its time (the order timeline)
class OrderStatusEvent(Base):
    __tablename__ = "order_status_events"

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )
    order_id: Mapped[int] = mapped_column(
        ForeignKey("orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
 

# A one-time code sent by email so a user can reset a forgotten password.
# Only a hash of the code is stored, never the code itself.
class PasswordResetCode(Base):
    __tablename__ = "password_reset_codes"

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )

    # Every code belongs to one user (deleted with the user)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    code_hash: Mapped[str] = mapped_column(String(64), nullable=False)

    # The code stops working after this time
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )

    # Wrong guesses so far (the code is locked after a few)
    attempts: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )

    # A code works only once
    used: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    # One saved InBody report of a user (the numbers and the full report)
class InBodyRecord(Base):
    __tablename__ = "inbody_reports"

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, autoincrement=True
    )

    # Every report belongs to one user (deleted with the user)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # "male" / "female" and "lose_fat" / "build_muscle" / "maintain"
    sex: Mapped[str] = mapped_column(String(10), nullable=False)
    goal: Mapped[str] = mapped_column(String(20), nullable=False)

    # Normal columns, so the admin pages can filter and show trends
    weight_kg: Mapped[float | None] = mapped_column(Float, nullable=True)
    fat_percent: Mapped[float | None] = mapped_column(Float, nullable=True)

    # The confirmed numbers and the report built from them
    values: Mapped[dict] = mapped_column(JSON, nullable=False)
    report: Mapped[dict] = mapped_column(JSON, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
