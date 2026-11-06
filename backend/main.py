# Create the BALANCE API application
from ai_service import (
    understand_food_request,
    select_matching_products,
    generate_chat_reply,
)
from a2ui_builder import build_product_a2ui
from pathlib import Path
from fastapi.staticfiles import StaticFiles
from fastapi import FastAPI, Depends
from sqlalchemy import select, or_, func
from pydantic import BaseModel
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from fastapi.middleware.cors import CORSMiddleware
from database import SessionLocal
from models import User, Product,Category
from schemas import UserRegister, UserResponse, UserLogin, TokenResponse,ProductResponse
from schemas import ChatMessageRequest
from security import (
    hash_password,
    verify_password,
    create_access_token,
    decode_access_token,
)


# Create the BALANCE API application
app = FastAPI(
    title="BALANCE API",
    description="Backend API for BALANCE nutrition application",
    version="1.0.0",
)
PRODUCT_IMAGES_DIR = Path(__file__).resolve().parent / "product_images"

app.mount(
    "/product-images",
    StaticFiles(directory=PRODUCT_IMAGES_DIR),
    name="product-images",
)



app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:8081",
        "http://127.0.0.1:8081",
        "http://localhost:19006",
        "http://127.0.0.1:19006",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization"],
)

# Provide a database session for each request
def get_db():
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()
        
# Read Bearer tokens from Authorization headers
bearer_scheme = HTTPBearer()


# Get the authenticated user from a valid access token
def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    user_id = decode_access_token(credentials.credentials)

    if user_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.get(User, user_id)

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User no longer exists.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return user

# Home endpoint
@app.get("/")
def home():
    return {
        "message": "Welcome to BALANCE API",
        "status": "running",
    }


# Health check endpoint
@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "BALANCE Backend",
    }


# Register a new BALANCE user
@app.post(
    "/auth/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_user(
    user_data: UserRegister,
    db: Session = Depends(get_db),
):
    # Normalize user information
    full_name = user_data.full_name.strip()
    email = str(user_data.email).strip().lower()

    if len(full_name) < 2:
        raise HTTPException(
            status_code=422,
            detail="Full name must contain at least 2 characters.",
        )

    # Prepare the user with a hashed password
    new_user = User(
        full_name=full_name,
        email=email,
        password_hash=hash_password(user_data.password),
        auth_provider="email",
    )

    db.add(new_user)

    try:
        db.commit()
        db.refresh(new_user)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists.",
        )

    return new_user


# Authenticate a BALANCE user
@app.post("/auth/login", response_model=TokenResponse)
def login_user(
    login_data: UserLogin,
    db: Session = Depends(get_db),
):
    # Normalize the email address
    email = str(login_data.email).strip().lower()

    # Find the user in PostgreSQL
    statement = select(User).where(User.email == email)
    user = db.scalar(statement)

    # Reject invalid credentials
    if (
        user is None
        or user.password_hash is None
        or not verify_password(
            login_data.password,
            user.password_hash,
        )
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    # Generate an access token for the authenticated user
    access_token = create_access_token(user.id)

    # Return the token and public user information
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user,
    }

# Return the authenticated user's profile
@app.get("/users/me", response_model=UserResponse)
def read_current_user(
    current_user: User = Depends(get_current_user),
):
    return current_user


@app.get("/products", response_model=list[ProductResponse])
def get_products(db: Session = Depends(get_db)):
    # Read products with their category names
    products = db.execute(
        select(Product, Category.name)
        .join(Category, Product.category_id == Category.id)
        .order_by(Product.id)
    ).all()

    # Convert database results into JSON-compatible data
    return [
        {
            "id": product.id,
            "category_id": product.category_id,
            "category_name": category_name,
            "name": product.name,
            "description": product.description,
            "price": str(product.price),
            "calories": product.calories,
            "protein_g": (
                str(product.protein_g)
                if product.protein_g is not None
                else None
            ),
            "carbs_g": (
                str(product.carbs_g)
                if product.carbs_g is not None
                else None
            ),
            "fat_g": (
                str(product.fat_g)
                if product.fat_g is not None
                else None
            ),
            "is_available": product.is_available,
        }
        for product, category_name in products
    ]


@app.post("/chat/message")
def chat_message(
    request: ChatMessageRequest,
    db: Session = Depends(get_db),
):
    user_message = request.message.strip()

    if not user_message:
        return {
            "text": "Please tell me what you're looking for.",
            "ui": [],
            "a2ui": [],
        }

    # Step 1: Understand the customer's request using Gemini
    food_request = understand_food_request(user_message)

    
    # Step 2: Get available products from PostgreSQL
    query = select(Product).where(
        Product.is_available.is_(True)
    )

    # Step 3: Apply the customer's budget
    if food_request.max_price_jod is not None:
        query = query.where(
            Product.price <= food_request.max_price_jod
        )

    # Step 4: Apply the calorie limit
    if food_request.max_calories is not None:
        query = query.where(
            Product.calories <= food_request.max_calories
        )

    # Step 5: Apply the minimum protein requirement
    if food_request.min_protein_g is not None:
        query = query.where(
            Product.protein_g >= food_request.min_protein_g
        )

    # Step 6: Retrieve candidate products
    candidate_products = db.scalars(
        query.order_by(Product.id).limit(50)
    ).all()

    if not candidate_products:
        return {
            "text": generate_chat_reply(user_message, False),
            "ui": [],
            "a2ui": [],
        }

    # Step 7: Prepare real product data for Gemini
    catalog = [
        {
            "id": product.id,
            "name": product.name,
            "description": product.description or "",
            "price": float(product.price),
            "calories": product.calories,
            "protein_g": (
                float(product.protein_g)
                if product.protein_g is not None
                else None
            ),
            "carbs_g": (
                float(product.carbs_g)
                if product.carbs_g is not None
                else None
            ),
            "fat_g": (
                float(product.fat_g)
                if product.fat_g is not None
                else None
            ),
        }
        for product in candidate_products
    ]

    # Step 8: Ask Gemini to select matching product IDs
    selected_ids = select_matching_products(
        user_message,
        catalog,
    )

    # Use the original database products, not AI-generated data
    selected_id_set = set(selected_ids)

    products = [
        product
        for product in candidate_products
        if product.id in selected_id_set
    ][:5]

    if not products:
        return {
            "text": generate_chat_reply(user_message, False),
            "ui": [],
            "a2ui": [],
        }

    # Step 9: Convert database products into UI data
    product_cards = [
        {
            "productId": product.id,
            "name": product.name,
            "description": product.description or "",
            "image_url": product.image_url,
            "price": float(product.price),
            "calories": product.calories,
            "protein": (
                float(product.protein_g)
                if product.protein_g is not None
                else None
            ),
            "carbs": (
                float(product.carbs_g)
                if product.carbs_g is not None
                else None
            ),
            "fat": (
                float(product.fat_g)
                if product.fat_g is not None
                else None
            ),
        }
        for product in products
    ]

    # Step 10: Choose the UI block type
    if len(product_cards) == 1:
        ui = [
            {
                "type": "product_card",
                "product": product_cards[0],
            }
        ]
    else:
        ui = [
            {
                "type": "product_list",
                "products": product_cards,
            }
        ]

        # Step 11: Build A2UI messages from real database products
    a2ui_messages = []

    for product in products:
        a2ui_messages.extend(
            build_product_a2ui(
                {
                    "id": product.id,
                    "name": product.name,
                    "price": float(product.price),
                }
            )
        )

    # Step 12: Return the response (existing ui + new a2ui)
    return {
        "text": generate_chat_reply(user_message, True),
        "ui": ui,
        "a2ui": a2ui_messages,
    }



    