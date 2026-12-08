# Create the BALANCE API application
from ai_service import (
    Intent,
    understand_food_request,
    select_matching_products,
    generate_chat_reply,
    generate_general_reply,
)
from chat_memory import (
    clear_messages,
    load_history_for_prompt,
    load_messages,
    save_exchange,
)
from chat_router import (
    browse_response,
    friendly_error_text,
    looks_like_browse_request,
)
from a2ui_builder import build_product_a2ui
from ui_composer import compose_a2ui, product_to_dict
from datetime import datetime, timezone
from pathlib import Path
from fastapi.staticfiles import StaticFiles
from fastapi import FastAPI, Depends
from fastapi import BackgroundTasks
from email_service import send_welcome_email
from sqlalchemy import select, or_, func
from pydantic import BaseModel
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from fastapi.middleware.cors import CORSMiddleware
from database import SessionLocal
from models import User, Product, Category, ProductIngredient, InBodyRecord
from schemas import UserRegister, UserResponse, UserLogin, TokenResponse,ProductResponse
from schemas import ChatMessageRequest
from voice_service import decode_audio, transcribe_audio
from inbody_service import decode_image, read_inbody_image
from inbody_report import build_report, validate_input
from inbody_progress import compare_scans, ai_coach_note
from nutrition_advice import recommend_products
from tts_service import audio_store, parse_range, synthesize_speech
from fastapi import Header, Response
from security import (
    hash_password,
    verify_password,
    create_access_token,
    decode_access_token,
)
from meal_routes import router as meal_router
from password_reset import router as password_reset_router
from google_auth import router as google_auth_router
from dashboard_routes import router as dashboard_router
from admin_reports import router as admin_reports_router
from admin_routes import router as admin_router
from order_routes import router as order_router
 
# Create the BALANCE API application
app = FastAPI(
    title="BALANCE API",
    description="Backend API for BALANCE nutrition application",
    version="1.0.0",
)
app.include_router(meal_router)
app.include_router(order_router)
app.include_router(password_reset_router)
app.include_router(google_auth_router)
app.include_router(dashboard_router)
app.include_router(admin_router)
app.include_router(admin_reports_router)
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
        # React/Vite web app (landing page + admin dashboard)
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    # also the web app opened from a phone on the same Wi-Fi
    # (development only: restrict this when the app goes live)
    allow_origin_regex=r"http://(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+):5173",
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH"],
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
 
# Like get_current_user, but a missing or invalid token means "guest"
optional_bearer = HTTPBearer(auto_error=False)
 
 
def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(
        optional_bearer
    ),
    db: Session = Depends(get_db),
):
    if credentials is None:
        return None
 
    user_id = decode_access_token(credentials.credentials)
    if user_id is None:
        return None
 
    return db.get(User, user_id)
 
 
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
    background_tasks: BackgroundTasks,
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

    # A welcome email, sent after the answer so signing up stays fast
    background_tasks.add_task(
        send_welcome_email, new_user.email, new_user.full_name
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
        select(Product, Category.name, Category.slug)
        .join(Category, Product.category_id == Category.id)
        .order_by(Product.id)
    ).all()

    # Meals that have ingredient rows can be customized
    customizable_ids = set(
        db.scalars(select(ProductIngredient.product_id)).all()
    )

    # Convert database results into JSON-compatible data
    return [
        {
            "id": product.id,
            "category_id": product.category_id,
            "category_name": category_name,
            "category_slug": category_slug,
            "meal_type": product.meal_type,
            "image_url": product.image_url,
            "customizable": product.id in customizable_ids,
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
        for product, category_name, category_slug in products
    ]


@app.post("/chat/message")
def chat_message(
    request: ChatMessageRequest,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    try:
        # Logged-in users: the memory comes from the database
        history_override = (
            load_history_for_prompt(db, user.id)
            if user is not None
            else None
        )
 
        response = run_chat(request, db, history_override)
 
        # Save only successful answers; memory must never break the chat
        if user is not None and request.message.strip():
            try:
                save_exchange(
                    db, user.id, request.message.strip(), response
                )
            except Exception as save_error:
                db.rollback()
                print("Could not save chat memory:", repr(save_error))
 
        return response
    except Exception as error:  # Gemini down, quota, network...
        print("Chat failed:", repr(error))
 
        # "Show everything" needs no AI, so it still works
        if looks_like_browse_request(request.message):
            try:
                return browse_response(db, request.message)
            except Exception as browse_error:
                print("Browse failed:", repr(browse_error))
 
        return {
            "text": friendly_error_text(request.message, error),
            "ui": [],
            "a2ui": [],
        }
 
 
class TranscribeRequest(BaseModel):
    audio_base64: str
    mime_type: str | None = None
 
 
@app.post("/chat/transcribe")
def chat_transcribe(request: TranscribeRequest):
    """Turn a short voice recording into text (the app then sends the
    text through the normal chat flow)."""
    try:
        audio = decode_audio(request.audio_base64)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid audio")
 
    try:
        text = transcribe_audio(audio, request.mime_type)
    except Exception as error:
        print("Transcription failed:", repr(error))
        raise HTTPException(
            status_code=503,
            detail="Could not understand the audio right now",
        )
 
    return {"text": text}
 
 
class InBodyReadRequest(BaseModel):
    image_base64: str
    mime_type: str | None = None
 
 
@app.post("/inbody/read")
def inbody_read(request: InBodyReadRequest):
    """Read the numbers from a photo of an InBody sheet. The app shows
    them in editable fields so the user can fix any mistake."""
    try:
        image = decode_image(request.image_base64)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid image")
 
    try:
        return read_inbody_image(image, request.mime_type)
    except Exception as error:
        print("InBody read failed:", repr(error))
        raise HTTPException(
            status_code=503,
            detail="Could not read the image right now",
        )
 
 
class InBodyReportRequest(BaseModel):
    values: dict
    sex: str
    goal: str
 
 
@app.post("/inbody/report")
def inbody_report(
    request: InBodyReportRequest,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    """Build the InBody report from confirmed numbers (plain code, no AI).
    A logged-in user also gets the scan saved and compared with the
    previous scan. A guest just gets the report."""
    try:
        report = build_report(request.values, request.sex, request.goal)
        clean = validate_input(request.values, request.sex, request.goal)
    except (ValueError, TypeError) as error:
        raise HTTPException(status_code=400, detail=str(error))

    report["saved"] = False
    report["progress"] = None

    if user is not None:
        try:
            previous = db.scalars(
                select(InBodyRecord)
                .where(InBodyRecord.user_id == user.id)
                .order_by(InBodyRecord.created_at.desc(), InBodyRecord.id.desc())
                .limit(1)
            ).first()

            if previous is not None:
                progress = compare_scans(
                    previous.values,
                    clean,
                    request.goal,
                    previous.created_at,
                    datetime.now(timezone.utc),
                )
                progress["coach_note"] = ai_coach_note(progress, request.goal)
                report["progress"] = progress

            record = InBodyRecord(
                user_id=user.id,
                sex=request.sex,
                goal=request.goal,
                weight_kg=clean["weight_kg"],
                fat_percent=clean["fat_percent"],
                values=clean,
                report=dict(report),
            )
            db.add(record)
            db.commit()
            report["saved"] = True
            report["record_id"] = record.id
        except Exception as error:
            db.rollback()
            print("InBody save failed:", repr(error))

    # Food advice from the store. If it fails, the report still works.
    try:
        report["recommendations"] = recommend_products(db, report)
    except Exception as error:
        print("Food advice failed:", repr(error))
        report["recommendations"] = None

    return report


@app.get("/inbody/history")
def inbody_history(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """The saved InBody scans of the logged-in user, newest first."""
    rows = db.scalars(
        select(InBodyRecord)
        .where(InBodyRecord.user_id == user.id)
        .order_by(InBodyRecord.created_at.desc(), InBodyRecord.id.desc())
        .limit(50)
    ).all()

    return {
        "records": [
            {
                "id": row.id,
                "created_at": row.created_at.isoformat(),
                "goal": row.goal,
                "weight_kg": row.weight_kg,
                "fat_percent": row.fat_percent,
                "muscle_kg": row.values.get("muscle_kg"),
                "overall": (row.report.get("progress") or {}).get("overall"),
            }
            for row in rows
        ]
    }


@app.get("/inbody/records/{record_id}")
def inbody_record(
    record_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """One saved scan with its full report (only the owner can open it)."""
    row = db.get(InBodyRecord, record_id)
    if row is None or row.user_id != user.id:
        raise HTTPException(status_code=404, detail="Scan not found")

    return {
        "id": row.id,
        "created_at": row.created_at.isoformat(),
        "values": row.values,
        "report": row.report,
    }
 
class SpeakRequest(BaseModel):
    text: str
 
 
@app.post("/chat/speak")
def chat_speak(request: SpeakRequest):
    """Read the assistant's reply aloud with Gemini TTS. Returns a short
    link; the app plays the audio from it."""
    try:
        audio = synthesize_speech(request.text)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))
    except Exception as error:
        print("Speech failed:", repr(error))
        raise HTTPException(
            status_code=503,
            detail="Could not create the voice right now",
        )
 
    return {"audio_url": f"/chat/audio/{audio_store.put(audio)}"}
 
 
@app.get("/chat/audio/{audio_id}")
def chat_audio(
    audio_id: str,
    range_header: str | None = Header(default=None, alias="range"),
):
    audio = audio_store.get(audio_id)
    if audio is None:
        raise HTTPException(status_code=404, detail="Audio expired")

    total = len(audio)
    headers = {"Accept-Ranges": "bytes", "Cache-Control": "no-store"}

    # iPhone players ask for the audio in pieces (206 Partial Content)
    try:
        byte_range = parse_range(range_header, total)
    except ValueError:
        return Response(
            status_code=416,
            headers={**headers, "Content-Range": f"bytes */{total}"},
        )

    if byte_range is None:
        return Response(content=audio, media_type="audio/wav", headers=headers)

    start, end = byte_range
    return Response(
        content=audio[start : end + 1],
        status_code=206,
        media_type="audio/wav",
        headers={**headers, "Content-Range": f"bytes {start}-{end}/{total}"},
    )


@app.get("/chat/history")
def chat_history(
    limit: int = 40,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """The logged-in user's saved conversation (oldest first)."""
    return {"messages": load_messages(db, current_user.id, limit)}
 
 
@app.post("/chat/clear")
def chat_clear(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Start a new conversation: delete this user's saved messages."""
    return {"deleted": clear_messages(db, current_user.id)}
 
 
def run_chat(
    request: ChatMessageRequest,
    db: Session,
    history_override: list[dict] | None = None,
) -> dict:
    user_message = request.message.strip()
    if history_override is not None:
        history = history_override
    else:
        history = [item.model_dump() for item in request.history][-8:]
    if not user_message:
        return {
            "text": "Please tell me what you're looking for.",
            "ui": [],
            "a2ui": [],
        }
 
    # Step 1: Understand the customer's request using Gemini
    food_request = understand_food_request(user_message, history)
 
    # Intent routing: only product searches go through the full pipeline
    if food_request.intent == Intent.browse_catalog:
        # The whole store from the database, fixed template, no AI
        return browse_response(db, user_message)
 
    if food_request.intent in (
        Intent.general_question,
        Intent.chitchat,
    ):
        return {
            "text": generate_general_reply(
                user_message,
                history,
                food_request.intent.value,
            ),
            "ui": [],
            "a2ui": [],
        }
    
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
    history,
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
            "text": generate_chat_reply(user_message, False,history),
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
            # Which of these meals can be customized? (they have ingredient rows)
    customizable_ids = set(
        db.scalars(
            select(ProductIngredient.product_id).where(
                ProductIngredient.product_id.in_(
                    [product.id for product in products]
                )
            )
        ).all()
    )
    for card in product_cards:
        card["customizable"] = card["productId"] in customizable_ids
 
    product_dicts = [
        {
            **product_to_dict(product),
            "customizable": product.id in customizable_ids,
        }
        for product in products
    ]
 
    # Step 11: Let Gemini design the layout (data always comes from the DB).
    # If it fails for any reason, fall back to the fixed template.
    a2ui_messages = None
    try:
        a2ui_messages, problems = compose_a2ui(
            user_message,
            product_dicts,
        )
        if a2ui_messages is None:
            print("A2UI composer rejected:", problems[:3])
    except Exception as error:
        print("A2UI composer crashed:", error)
 
    if a2ui_messages is None:
        a2ui_messages = []
        for product_dict in product_dicts:
            a2ui_messages.extend(build_product_a2ui(product_dict))
    # Step 12: Return the response (existing ui + a2ui)
    return {
                "text": generate_chat_reply(
            user_message, True, history, product_cards
        ),
        "ui": ui,
        "a2ui": a2ui_messages,
    }
 
 
    
